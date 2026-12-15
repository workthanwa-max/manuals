import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildCoverHtml,
  buildDocumentCss,
  escapeHtml,
  fontFaceCss,
  loadEmbeddedAssets,
} from './layout-styles.mjs';
import {
  QA_EXIT_CODE,
  auditBodyDom,
  auditCoverDom,
  auditFinalPdf,
  writePdfQaReport,
} from './qa-gate.mjs';
import { loadPlaywright } from './playwright-loader.mjs';

function wrapBodyHtml(bodyInner, fonts, theme, title, options = {}) {
  const lang = options.lang || 'th';
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>${buildDocumentCss(fonts, theme, options)}</style>
</head>
<body>
  ${bodyInner}
</body>
</html>`;
}

function buildHeaderTemplate(fonts, title, rightText, theme, options = {}) {
  const fontFamily = options.fontFamily || 'TH Sarabun New';
  return `<style>${fontFaceCss(fonts, fontFamily)}</style>
  <div style="width:100%; padding: 0 18mm 0 22mm; font-family:'${fontFamily}', sans-serif; font-size:13pt; color:#64748B; display:flex; justify-content:space-between; align-items:center; border-bottom:0.5px solid #CBD5E1; padding-bottom:3px;">
    <span style="font-weight:700; color:${theme.primary};">${escapeHtml(title)}</span>
    <span>${escapeHtml(rightText || '')}</span>
  </div>`;
}

function buildFooterTemplate(fonts, leftText, pageLabel, options = {}) {
  const fontFamily = options.fontFamily || 'TH Sarabun New';
  return `<style>${fontFaceCss(fonts, fontFamily)}</style>
  <div style="width:100%; padding: 0 18mm 0 22mm; font-family:'${fontFamily}', sans-serif; font-size:13pt; color:#64748B; display:flex; justify-content:space-between; align-items:center; border-top:0.5px solid #CBD5E1; padding-top:3px;">
    <span>${escapeHtml(leftText)}</span>
    <span>${escapeHtml(pageLabel)} <span class="pageNumber"></span> / <span class="totalPages"></span></span>
  </div>`;
}

/**
 * Resolves real 1-based page numbers from raw `pdftotext` output using embedded
 * `@@TOC:<id>@@` markers (whitespace-normalized) with text fallback.
 */
export function resolveTocPagesFromText(pdfText, tocTemplate, sourceLabel = 'PDF') {
  const pages = String(pdfText || '').split('\f');
  const compactPages = pages.map((p) => p.replace(/\s+/g, ''));

  // Determine TOC page index so fallback label searches skip the TOC table itself
  let tocPageIdx = -1;
  for (let i = 0; i < compactPages.length; i++) {
    if (compactPages[i].includes('@@TOC:toc@@')) {
      tocPageIdx = i;
      break;
    }
  }

  return tocTemplate.map((entry) => {
    const compactMarker = `@@TOC:${entry.id}@@`.replace(/\s+/g, '');
    let foundPage = null;

    for (let i = 0; i < compactPages.length; i++) {
      if (compactPages[i].includes(compactMarker)) {
        foundPage = i + 1;
        break;
      }
    }

    if (foundPage === null) {
      const searchKey = (entry.searchKey || entry.label).replace(/\s+/g, ' ');
      const startIdx = entry.allowInTocPage ? 0 : Math.max(0, tocPageIdx + 1);
      for (let i = startIdx; i < pages.length; i++) {
        const normPage = pages[i].replace(/\s+/g, ' ');
        if (normPage.includes(searchKey)) {
          foundPage = i + 1;
          break;
        }
      }
    }

    if (foundPage === null) {
      throw new Error(`TOC entry "${entry.id}" (${entry.label}) not found in ${sourceLabel}`);
    }
    return { ...entry, page: foundPage };
  });
}

/**
 * Resolves real page numbers from a Pass-1 PDF using embedded `@@TOC:<id>@@`
 * markers (primary) with text fallback (`entry.searchKey || entry.label`).
 */
export function resolveTocPages(pdfPath, tocTemplate) {
  const txt = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
  return resolveTocPagesFromText(txt, tocTemplate, pdfPath);
}

/**
 * Renders PDF pages to PNG images via `pdftoppm` for visual QA.
 */
export async function renderPreviewPages(pdfPath, outDir, dpi = 150) {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  execFileSync('pdftoppm', ['-png', '-r', String(dpi), pdfPath, path.join(outDir, 'page')]);
  return outDir;
}

/**
 * Generates a single two-pass PDF manual with separate full-bleed cover and body.
 */
export async function generateManualPdf(
  browser,
  {
    name,
    meta,
    theme,
    brand = {},
    tocTemplate,
    buildBodyFn,
    outputFilename,
    outDir,
    capturesRoot,
    viewport,
    assets,
    manifestMap,
    labels = {},
    fontFamily = 'TH Sarabun New',
    lang = 'th',
    layout = 'auto',
    qaOptions = {},
  }
) {
  await mkdir(outDir, { recursive: true });
  const tempDir = await mkdtemp(path.join(os.tmpdir(), `manual-forge-${name}-`));
  const coverPdf = path.join(tempDir, 'cover.pdf');
  const pass1Pdf = path.join(tempDir, 'pass1.pdf');
  const finalBodyPdf = path.join(tempDir, 'body.pdf');
  const outPdf = path.join(outDir, outputFilename);

  const renderOptions = {
    capturesRoot,
    viewport,
    layout,
    fontFamily,
    lang,
    labels,
  };

  try {
    // 1. Cover PDF
    const coverPage = await browser.newPage();
    await coverPage.setContent(buildCoverHtml(assets.fonts, assets, meta, theme, brand, renderOptions), {
      waitUntil: 'load',
    });
    await coverPage.evaluate(() => document.fonts.ready);
    const coverIssues = await auditCoverDom(coverPage, qaOptions);
    await coverPage.pdf({ path: coverPdf, format: 'A4', printBackground: true, displayHeaderFooter: false });
    await coverPage.close();

    const headerTitle = meta.headerTitle || (meta.roleBadge ? `${meta.coverTitle} — ${meta.roleBadge}` : meta.coverTitle);
    const verSuffix = meta.versionCode || meta.version || 'v1.0';
    const footerLeft =
      meta.footerText ||
      (lang === 'en' ? `${meta.coverTitle} (${verSuffix})` : `เอกสาร${meta.coverTitle} (${verSuffix})`);
    const pageLabel = labels.pageLabel || (lang === 'en' ? 'Page' : 'หน้า');

    const headerTemplate = buildHeaderTemplate(
      assets.fonts,
      headerTitle,
      brand.productionUrl || meta.productionUrl || '',
      theme,
      renderOptions
    );
    const footerTemplate = buildFooterTemplate(assets.fonts, footerLeft, pageLabel, renderOptions);
    const bodyPdfOpts = {
      format: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate,
      footerTemplate,
      margin: { top: '22mm', right: '18mm', bottom: '21mm', left: '22mm' },
    };

    // 2. Pass 1 (inject invisible zero-height TOC markers, measure real page numbers)
    const p1 = await browser.newPage();
    const htmlPass1 = wrapBodyHtml(
      buildBodyFn({
        manifestMap,
        tocWithPages: tocTemplate,
        capturesRoot,
        viewport,
        layout,
        lang,
        brand,
        theme,
        meta,
        fontFamily,
        labels,
      }),
      assets.fonts,
      theme,
      meta.coverTitle,
      renderOptions
    );
    await p1.setContent(htmlPass1, { waitUntil: 'load' });
    await p1.evaluate((ids) => {
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (window.getComputedStyle(el).position === 'static') {
          el.style.position = 'relative';
        }
        const marker = document.createElement('span');
        marker.setAttribute('data-toc-marker', 'true');
        marker.style.cssText =
          "position:absolute;top:0;left:0;font-family:'DejaVu Sans Mono',monospace;font-size:7px;line-height:7px;letter-spacing:0;color:rgba(255,255,255,0.01);pointer-events:none;white-space:nowrap;";
        marker.textContent = `@@TOC:${id}@@`;
        el.prepend(marker);
      }
    }, tocTemplate.map((e) => e.id));
    await p1.evaluate(() => document.fonts.ready);
    await p1.pdf({ path: pass1Pdf, ...bodyPdfOpts });
    await p1.close();

    const tocWithPages = resolveTocPages(pass1Pdf, tocTemplate);
    console.log(`[${name}] TOC resolved:`, tocWithPages.map((e) => `${e.id}:${e.page}`).join(', '));

    // 3. Pass 2 (clean final body with real TOC page numbers and zero markers)
    const p2 = await browser.newPage();
    const htmlPass2 = wrapBodyHtml(
      buildBodyFn({
        manifestMap,
        tocWithPages,
        capturesRoot,
        viewport,
        layout,
        lang,
        brand,
        theme,
        meta,
        fontFamily,
        labels,
      }),
      assets.fonts,
      theme,
      meta.coverTitle,
      renderOptions
    );
    await p2.setContent(htmlPass2, { waitUntil: 'load' });
    await p2.evaluate(() => document.fonts.ready);
    const bodyAudit = await auditBodyDom(p2, tocTemplate, qaOptions);
    await p2.pdf({ path: finalBodyPdf, ...bodyPdfOpts });
    await p2.close();

    // 4. Merge Cover + Body cleanly with Ghostscript
    execFileSync('gs', [
      '-dBATCH',
      '-dNOPAUSE',
      '-q',
      '-sDEVICE=pdfwrite',
      `-sOutputFile=${outPdf}`,
      coverPdf,
      finalBodyPdf,
    ]);

    const pdfAudit = auditFinalPdf(outPdf, tocWithPages, qaOptions);
    const qaIssues = [...coverIssues, ...bodyAudit.issues, ...pdfAudit.issues];
    const qaStats = { ...bodyAudit.stats, ...pdfAudit.stats };
    const p0Count = qaIssues.filter((i) => i.severity === 'P0').length;
    console.log(`Generated PDF: ${outPdf} (pages: ${qaStats.totalPages}, P0 QA issues: ${p0Count})`);
    return { name, outPdf, tocWithPages, qa: { issues: qaIssues, stats: qaStats } };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

/**
 * Builds all manuals (or filtered by `--only`) defined in `spec.manuals`.
 */
export async function buildManuals(spec, options = {}) {
  const manuals = spec.manuals || [];
  if (manuals.length === 0) {
    throw new Error('spec.manuals must contain at least one manual definition.');
  }

  const onlyNames = options.only
    ? (Array.isArray(options.only) ? options.only : [options.only])
    : null;
  const selectedManuals = onlyNames ? manuals.filter((m) => onlyNames.includes(m.name)) : manuals;
  if (selectedManuals.length === 0) {
    throw new Error(`No manuals matched --only=${onlyNames?.join(',')}`);
  }

  const outDir = options.outDir || spec.outDir || spec.rootDir || process.cwd();
  const capturesRoot = options.capturesRoot || spec.capturesRoot || spec.outDir || spec.rootDir || process.cwd();
  const manifestPath = options.manifestPath || spec.manifestPath || path.join(outDir, 'annotations-manifest.json');

  const manifestRaw = JSON.parse(await readFile(manifestPath, 'utf8'));
  const manifestMap = new Map();
  for (const [key, val] of Object.entries(manifestRaw)) {
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item && item.file) manifestMap.set(item.file, item);
      }
    }
  }

  const assets = loadEmbeddedAssets(spec.assets || {});
  const { chromium } = loadPlaywright({
    playwrightPath: options.playwrightPath || spec.playwrightPath,
    specPath: options.specPath || spec.specPath,
  });

  const strictQa = options.strict !== false && spec.strictQa !== false;
  const qaOptions = {
    allowLocalhost: Boolean(options.allowLocalhost ?? spec.qa?.allowLocalhost),
    allowEmoji: Boolean(options.allowEmoji ?? spec.qa?.allowEmoji),
    forbidExampleDomain: Boolean(options.forbidExampleDomain ?? spec.qa?.forbidExampleDomain),
    requireFormalStructure: (options.requireFormalStructure ?? spec.qa?.requireFormalStructure) !== false,
    maxBoxes: options.maxBoxes ?? spec.qa?.maxBoxes ?? 4,
    requireStepBoxParity: (options.requireStepBoxParity ?? spec.qa?.requireStepBoxParity) !== false,
    checkSparsePages: (options.checkSparsePages ?? spec.qa?.checkSparsePages) !== false,
    sparsePageThreshold: options.sparsePageThreshold ?? spec.qa?.sparsePageThreshold ?? 0.25,
  };

  const results = [];
  const browser = await chromium.launch({ headless: true });
  try {
    for (const m of selectedManuals) {
      const manualFontFamily = m.fontFamily || spec.fontFamily || 'TH Sarabun New';
      const res = await generateManualPdf(browser, {
        name: m.name,
        meta: m.meta,
        theme: m.theme,
        brand: spec.brand || {},
        tocTemplate: m.tocTemplate,
        buildBodyFn: m.buildBodyFn,
        outputFilename: m.outputFilename,
        outDir,
        capturesRoot,
        viewport: m.viewport || manifestRaw.viewport || spec.capture?.viewport,
        assets,
        manifestMap,
        labels: m.labels || spec.labels || {},
        fontFamily: manualFontFamily,
        lang: m.lang || spec.lang || 'th',
        layout: m.layout || spec.layout || 'auto',
        qaOptions: { ...qaOptions, fontFamily: manualFontFamily, ...(m.qa || {}) },
      });

      if (options.preview) {
        const previewBase = options.previewDir || path.join(outDir, 'preview-pages');
        const manualPreviewDir = path.join(previewBase, m.name);
        await renderPreviewPages(res.outPdf, manualPreviewDir, options.dpi ?? 150);
        res.previewDir = manualPreviewDir;
        console.log(`Rendered preview pages: ${manualPreviewDir}`);
      }
      results.push(res);
    }
  } finally {
    await browser.close();
  }

  if (options.writeQaReport !== false) {
    const qaReportPath =
      options.qaReportPath || path.join(outDir, 'reports', 'pdf-qa-report.md');
    await writePdfQaReport(results, qaReportPath);
    console.log(`PDF QA gate report saved: ${qaReportPath}`);
  }

  const p0Issues = results.flatMap((r) =>
    (r.qa?.issues || [])
      .filter((i) => i.severity === 'P0')
      .map((i) => ({ manual: r.name, ...i }))
  );

  if (strictQa && p0Issues.length > 0) {
    const summary = p0Issues.map((i) => `  - [${i.code}] (${i.manual}): ${i.detail}`).join('\n');
    const err = new Error(
      `PDF Hard-Stop QA Gate FAILED with ${p0Issues.length} P0 violation(s):\n${summary}`
    );
    err.exitCode = QA_EXIT_CODE;
    err.qaIssues = p0Issues;
    throw err;
  }

  return results;
}
