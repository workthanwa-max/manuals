import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  buildBackCoverHtml,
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
import { getPageDimensions, loadStyleProfileFile, resolveStyleProfile } from './style-profile.mjs';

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

function buildHeaderTemplate(fonts, title, rightText, theme, profile, options = {}) {
  if (profile.chrome.headerStyle === 'none') {
    return '<span></span>';
  }
  const fontFamily = options.fontFamily || 'TH Sarabun New';
  const m = profile.page.margins;
  return `<style>${fontFaceCss(fonts, fontFamily)}</style>
  <div style="width:100%; padding: 0 ${m.right} 0 ${m.left}; font-family:'${fontFamily}', sans-serif; font-size:13pt; color:#64748B; display:flex; justify-content:space-between; align-items:center; border-bottom:0.5px solid #CBD5E1; padding-bottom:3px;">
    <span style="font-weight:700; color:${theme.primary};">${escapeHtml(title)}</span>
    <span>${escapeHtml(rightText || '')}</span>
  </div>`;
}

function buildFooterTemplate(fonts, leftText, rightBrandText, pageLabel, theme, profile, options = {}) {
  const fontFamily = options.fontFamily || 'TH Sarabun New';
  const m = profile.page.margins;

  if (profile.chrome.footerStyle === 'brand-band') {
    const bandHeightMm = profile.chrome.footerHeightMm || 15;
    const isCompact = profile.page.format === 'A5';
    const fontSize = isCompact ? '11pt' : '12.5pt';
    const brandSize = isCompact ? '12.5pt' : '14pt';
    return `<style>
      ${fontFaceCss(fonts, fontFamily)}
      html, body { margin: 0 !important; padding: 0 !important; width: 100%; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      #footer { padding: 0 !important; margin: 0 !important; }
    </style>
    <div style="width:100%; height:${bandHeightMm}mm; margin:0; padding:0 ${m.right} 0 ${m.left}; background:${theme.primary}; color:#FFFFFF; font-family:'${fontFamily}', sans-serif; display:flex; justify-content:space-between; align-items:center; box-sizing:border-box; -webkit-print-color-adjust:exact; print-color-adjust:exact;">
      <div style="display:flex; flex-direction:column; justify-content:center; line-height:1.15;">
        <span style="font-size:${brandSize}; font-weight:700; color:#FFFFFF;">${escapeHtml(leftText)}</span>
        <span style="font-size:${fontSize}; color:rgba(255,255,255,0.88);">${escapeHtml(pageLabel)} <span class="pageNumber"></span> / <span class="totalPages"></span></span>
      </div>
      <div style="font-size:${brandSize}; font-weight:700; color:rgba(255,255,255,0.95); text-align:right;">
        ${escapeHtml(rightBrandText)}
      </div>
    </div>`;
  }

  return `<style>${fontFaceCss(fonts, fontFamily)}</style>
  <div style="width:100%; padding: 0 ${m.right} 0 ${m.left}; font-family:'${fontFamily}', sans-serif; font-size:13pt; color:#64748B; display:flex; justify-content:space-between; align-items:center; border-top:0.5px solid #CBD5E1; padding-top:3px;">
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
 * Generates a single two-pass PDF manual with separate full-bleed cover, body,
 * and optional full-bleed back cover.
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
    styleProfile = null,
    contactLines = [],
    qaOptions = {},
  }
) {
  await mkdir(outDir, { recursive: true });
  const tempDir = await mkdtemp(path.join(os.tmpdir(), `manual-forge-${name}-`));
  const coverPdf = path.join(tempDir, 'cover.pdf');
  const pass1Pdf = path.join(tempDir, 'pass1.pdf');
  const finalBodyPdf = path.join(tempDir, 'body.pdf');
  const backCoverPdf = path.join(tempDir, 'back-cover.pdf');
  const outPdf = path.join(outDir, outputFilename);

  const resolvedProfile = resolveStyleProfile(styleProfile, { defaultPreset: 'classic-formal' });
  const pageDims = getPageDimensions(resolvedProfile.page.format);
  const hasBackCover = Boolean(resolvedProfile.backCover.enabled);

  const renderOptions = {
    capturesRoot,
    viewport,
    layout,
    fontFamily,
    lang,
    labels,
    styleProfile: resolvedProfile,
    contactLines,
  };

  try {
    // 1. Cover PDF
    const coverPage = await browser.newPage();
    await coverPage.setContent(buildCoverHtml(assets.fonts, assets, meta, theme, brand, renderOptions), {
      waitUntil: 'load',
    });
    await coverPage.evaluate(() => document.fonts.ready);
    const coverIssues = await auditCoverDom(coverPage, qaOptions);
    await coverPage.pdf({
      path: coverPdf,
      format: pageDims.format,
      printBackground: true,
      displayHeaderFooter: false,
    });
    await coverPage.close();

    const headerTitle = meta.headerTitle || (meta.roleBadge ? `${meta.coverTitle} — ${meta.roleBadge}` : meta.coverTitle);
    const verSuffix = meta.versionCode || meta.version || 'v1.0';
    const footerLeft =
      resolvedProfile.chrome.footerStyle === 'brand-band'
        ? (brand.name || meta.coverTitle)
        : (meta.footerText ||
            (lang === 'en' ? `${meta.coverTitle} (${verSuffix})` : `เอกสาร${meta.coverTitle} (${verSuffix})`));
    const footerRightBrand = meta.roleBadge || meta.coverSubtitle || meta.coverTitle;
    const pageLabel = labels.pageLabel || (lang === 'en' ? 'Page' : 'หน้า');

    const headerTemplate = buildHeaderTemplate(
      assets.fonts,
      headerTitle,
      brand.productionUrl || meta.productionUrl || '',
      theme,
      resolvedProfile,
      renderOptions
    );
    const footerTemplate = buildFooterTemplate(
      assets.fonts,
      footerLeft,
      footerRightBrand,
      pageLabel,
      theme,
      resolvedProfile,
      renderOptions
    );
    const bodyPdfOpts = {
      format: pageDims.format,
      printBackground: true,
      displayHeaderFooter: true,
      tagged: true,
      outline: true,
      headerTemplate,
      footerTemplate,
      margin: resolvedProfile.page.margins,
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
        styleProfile: resolvedProfile,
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
        styleProfile: resolvedProfile,
      }),
      assets.fonts,
      theme,
      meta.coverTitle,
      renderOptions
    );
    await p2.setContent(htmlPass2, { waitUntil: 'load' });
    await p2.evaluate(() => document.fonts.ready);
    const bodyAudit = await auditBodyDom(p2, tocTemplate, {
      ...qaOptions,
      styleProfile: resolvedProfile,
    });
    await p2.pdf({ path: finalBodyPdf, ...bodyPdfOpts });
    await p2.close();

    // 4. Optional Back Cover PDF
    const mergeInputs = [coverPdf, finalBodyPdf];
    if (hasBackCover) {
      const backPage = await browser.newPage();
      await backPage.setContent(buildBackCoverHtml(assets.fonts, assets, meta, theme, brand, renderOptions), {
        waitUntil: 'load',
      });
      await backPage.evaluate(() => document.fonts.ready);
      await backPage.pdf({
        path: backCoverPdf,
        format: pageDims.format,
        printBackground: true,
        displayHeaderFooter: false,
      });
      await backPage.close();
      mergeInputs.push(backCoverPdf);
    }

    // 5. Merge Cover + Body (+ Back Cover) cleanly with Ghostscript
    // Document properties (Title/Author/Subject) via pdfmark; invisible in print.
    const psStr = (v) => `<FEFF${Buffer.from(String(v ?? ''), 'utf16le').swap16().toString('hex').toUpperCase()}>`;
    const infoPs = path.join(tempDir, 'docinfo.ps');
    await writeFile(
      infoPs,
      `[ /Title ${psStr(`${meta.coverTitle}${meta.roleBadge ? ` - ${meta.roleBadge}` : ''}`)}\n` +
        `  /Author ${psStr(meta.owner || brand.name || '')}\n` +
        `  /Subject ${psStr(meta.docCode ? `${meta.docCode} ${verSuffix}` : verSuffix)}\n` +
        `  /Creator ${psStr('visual-user-manual')}\n  /DOCINFO pdfmark\n`
    );
    execFileSync('gs', [
      '-dBATCH',
      '-dNOPAUSE',
      '-q',
      '-sDEVICE=pdfwrite',
      '-dPrinted=false',
      `-sOutputFile=${outPdf}`,
      ...mergeInputs,
      infoPs,
    ]);

    const pdfAudit = auditFinalPdf(outPdf, tocWithPages, {
      ...qaOptions,
      hasBackCover,
      styleProfile: resolvedProfile,
    });
    const qaIssues = [...coverIssues, ...bodyAudit.issues, ...pdfAudit.issues];
    const qaStats = { ...bodyAudit.stats, ...pdfAudit.stats, stylePreset: resolvedProfile.preset };
    const p0Count = qaIssues.filter((i) => i.severity === 'P0').length;
    console.log(`Generated PDF: ${outPdf} (pages: ${qaStats.totalPages}, style: ${resolvedProfile.preset}, P0 QA issues: ${p0Count})`);
    return { name, outPdf, tocWithPages, styleProfile: resolvedProfile, qa: { issues: qaIssues, stats: qaStats } };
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
  for (const [, val] of Object.entries(manifestRaw)) {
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

  // Resolve project-level styleProfile:
  // Priority: CLI override > existing style-profile.json > spec.styleProfile > legacy fallback
  let baseStyleProfile = options.styleProfile || null;
  if (!baseStyleProfile && options.styleProfilePath) {
    baseStyleProfile = await loadStyleProfileFile(options.styleProfilePath);
  }
  if (!baseStyleProfile) {
    const profileFileCandidate =
      spec.styleProfilePath ||
      (spec.specPath ? path.join(path.dirname(spec.specPath), 'style-profile.json') : null);
    if (profileFileCandidate) {
      baseStyleProfile = await loadStyleProfileFile(profileFileCandidate);
    }
  }
  if (!baseStyleProfile && spec.styleProfile) {
    baseStyleProfile = spec.styleProfile;
  }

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
      const manualStyleProfile = m.styleProfile || baseStyleProfile || null;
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
        styleProfile: manualStyleProfile,
        contactLines: m.contactLines || spec.contactLines || [],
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
