import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { resolveStyleProfile } from './style-profile.mjs';

const PDF_EXTS = new Set(['.pdf']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const DOC_EXTS = new Set(['.md', '.txt']);
const IGNORED_FILENAMES = new Set(['readme.md', '.gitkeep', '.ds_store', 'thumbs.db']);

function toSlug(name) {
  return String(name || 'ref')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'ref';
}

function rgbToHex(r, g, b) {
  const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Parses a binary Netpbm PPM (`P6`) buffer into `{ width, height, data }`.
 */
export function parsePpmP6(buffer) {
  let offset = 0;
  const tokens = [];
  while (tokens.length < 4 && offset < buffer.length) {
    while (offset < buffer.length && buffer[offset] <= 32) offset++;
    if (buffer[offset] === 35) {
      while (offset < buffer.length && buffer[offset] !== 10) offset++;
      continue;
    }
    const start = offset;
    while (offset < buffer.length && buffer[offset] > 32 && buffer[offset] !== 35) offset++;
    if (offset > start) {
      tokens.push(buffer.subarray(start, offset).toString('ascii'));
    }
  }
  if (tokens.length < 4 || tokens[0] !== 'P6') {
    throw new Error(`Unsupported PPM format: "${tokens[0] || 'unknown'}"`);
  }
  const width = Number(tokens[1]);
  const height = Number(tokens[2]);
  const pixelStart = offset + 1;
  return { width, height, data: buffer.subarray(pixelStart) };
}

/**
 * Analyzes a region of a P6 PPM image to detect whether a saturated solid brand color dominates.
 */
export function sampleDominantBrandColor(ppm, region = { x0: 0, y0: 0, x1: 1, y1: 1 }) {
  const { width, height, data } = ppm;
  const colStart = Math.max(0, Math.floor(width * region.x0));
  const colEnd = Math.min(width, Math.ceil(width * region.x1));
  const rowStart = Math.max(0, Math.floor(height * region.y0));
  const rowEnd = Math.min(height, Math.ceil(height * region.y1));

  const buckets = new Map();
  let totalPixels = 0;
  let saturatedPixels = 0;

  for (let row = rowStart; row < rowEnd; row++) {
    for (let col = colStart; col < colEnd; col++) {
      const idx = (row * width + col) * 3;
      if (idx + 2 >= data.length) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      totalPixels++;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const spread = max - min;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Ignore near-white, near-black, and neutral gray pixels
      if (spread < 28 || lum > 242 || lum < 18) continue;

      saturatedPixels++;
      const qr = Math.round(r / 16) * 16;
      const qg = Math.round(g / 16) * 16;
      const qb = Math.round(b / 16) * 16;
      const key = `${qr},${qg},${qb}`;
      const entry = buckets.get(key) || { count: 0, sumR: 0, sumG: 0, sumB: 0 };
      entry.count++;
      entry.sumR += r;
      entry.sumG += g;
      entry.sumB += b;
      buckets.set(key, entry);
    }
  }

  if (totalPixels === 0 || buckets.size === 0) {
    return { color: null, coverage: 0, saturatedCoverage: 0 };
  }

  let best = null;
  for (const entry of buckets.values()) {
    if (!best || entry.count > best.count) best = entry;
  }

  return {
    color: rgbToHex(best.sumR / best.count, best.sumG / best.count, best.sumB / best.count),
    coverage: Number((best.count / totalPixels).toFixed(3)),
    saturatedCoverage: Number((saturatedPixels / totalPixels).toFixed(3)),
  };
}

/**
 * Parses `pdfinfo` output into normalized geometry and metadata.
 */
export function parsePdfInfoOutput(rawText) {
  const lines = String(rawText || '').split(/\r?\n/);
  const map = {};
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    map[key] = val;
  }

  const pages = Number(map.pages) || 0;
  let widthPts = 595.28;
  let heightPts = 841.89;
  const sizeMatch = String(map['page size'] || '').match(/([\d.]+)\s*x\s*([\d.]+)\s*pts/i);
  if (sizeMatch) {
    widthPts = Number(sizeMatch[1]);
    heightPts = Number(sizeMatch[2]);
  }
  const widthMm = Number((widthPts * 0.352778).toFixed(1));
  const heightMm = Number((heightPts * 0.352778).toFixed(1));
  const inferredFormat = widthMm <= 165 && heightMm <= 230 ? 'A5' : 'A4';

  return {
    pages,
    widthPts,
    heightPts,
    widthMm,
    heightMm,
    inferredFormat,
    creator: map.creator || '',
    producer: map.producer || '',
  };
}

/**
 * Parses `pdffonts` output into a unique list of clean font names.
 */
export function parsePdfFontsOutput(rawText) {
  const lines = String(rawText || '').split(/\r?\n/).slice(2);
  const fonts = new Set();
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const firstToken = trimmed.split(/\s+/)[0];
    if (!firstToken || firstToken.startsWith('-')) continue;
    const cleaned = firstToken.replace(/^[A-Z]{6}\+/, '');
    fonts.add(cleaned);
  }
  return Array.from(fonts);
}

/**
 * Picks up to `maxSamples` strategic page numbers from a PDF for visual inspection.
 */
export function selectSamplePages(totalPages, tocPage = null, maxSamples = 8) {
  if (totalPages <= 0) return [];
  if (totalPages <= maxSamples) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const picks = new Set([1]);
  if (tocPage && tocPage >= 1 && tocPage <= totalPages) {
    picks.add(tocPage);
  } else {
    picks.add(Math.min(3, totalPages));
  }
  const firstBody = tocPage ? Math.min(totalPages, tocPage + 1) : Math.min(totalPages, 4);
  picks.add(firstBody);
  for (const ratio of [0.16, 0.32, 0.55, 0.8]) {
    const p = Math.max(2, Math.min(totalPages - 1, Math.round(totalPages * ratio)));
    picks.add(p);
  }
  picks.add(totalPages);

  return Array.from(picks)
    .sort((a, b) => a - b)
    .slice(0, maxSamples);
}

function renderSinglePagePpm(pdfPath, pageNum, dpi = 36) {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'manual-ref-ppm-'));
  try {
    execFileSync('pdftoppm', ['-r', String(dpi), '-f', String(pageNum), '-l', String(pageNum), pdfPath, path.join(tmpDir, 'p')]);
    const file = readdirSync(tmpDir).find((f) => f.endsWith('.ppm'));
    if (!file) return null;
    return parsePpmP6(readFileSync(path.join(tmpDir, file)));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

function detectTocPage(pdfPath, maxScanPages = 12) {
  const scanEnd = Math.max(1, maxScanPages);
  for (let p = 1; p <= scanEnd; p++) {
    try {
      const txt = execFileSync('pdftotext', ['-f', String(p), '-l', String(p), pdfPath, '-'], {
        encoding: 'utf8',
      });
      const norm = txt.replace(/\s+/g, ' ');
      if (/สารบัญ|table of contents|\bcontents\b/i.test(norm)) {
        return { page: p, excerpt: txt.trim().slice(0, 600) };
      }
    } catch {
      // Ignore individual page extraction failure
    }
  }
  return { page: null, excerpt: '' };
}

/**
 * Analyzes a single reference PDF: metadata, fonts, TOC page, visual color signals,
 * and rendered PNG sample pages for AI visual inspection.
 */
export async function inspectReferencePdf(pdfPath, outDir, options = {}) {
  const resolvedPdf = path.resolve(pdfPath);
  const dpi = options.dpi ?? 110;
  const maxSamplePages = options.maxSamplePages ?? 8;
  const slug = toSlug(path.basename(resolvedPdf));
  const pdfOutDir = path.join(outDir, slug);
  await mkdir(pdfOutDir, { recursive: true });

  const infoRaw = execFileSync('pdfinfo', [resolvedPdf], { encoding: 'utf8' });
  const info = parsePdfInfoOutput(infoRaw);

  let fonts = [];
  try {
    const fontsRaw = execFileSync('pdffonts', [resolvedPdf], { encoding: 'utf8' });
    fonts = parsePdfFontsOutput(fontsRaw);
  } catch {
    fonts = [];
  }

  const tocInfo = detectTocPage(resolvedPdf, Math.min(info.pages, 12));
  const samplePages = selectSamplePages(info.pages, tocInfo.page, maxSamplePages);

  const renderedSamples = [];
  for (const p of samplePages) {
    const prefix = path.join(pdfOutDir, `sample-p${String(p).padStart(3, '0')}`);
    execFileSync('pdftoppm', ['-png', '-r', String(dpi), '-f', String(p), '-l', String(p), resolvedPdf, prefix]);
    const expectedFiles = (await readdir(pdfOutDir))
      .filter((f) => f.startsWith(`sample-p${String(p).padStart(3, '0')}`) && f.endsWith('.png'))
      .sort();
    if (expectedFiles[0]) {
      renderedSamples.push({
        page: p,
        file: path.join(pdfOutDir, expectedFiles[0]),
      });
    }
  }

  // Deterministic visual signal detection on Cover (page 1), interior page, and Back Cover (last page)
  const visualSignals = {
    coverLeftBand: false,
    coverPrimaryColor: null,
    interiorFooterBand: false,
    interiorFooterColor: null,
    backCoverColored: false,
  };

  try {
    const coverPpm = renderSinglePagePpm(resolvedPdf, 1, 36);
    if (coverPpm) {
      const leftBand = sampleDominantBrandColor(coverPpm, { x0: 0, y0: 0, x1: 0.34, y1: 1 });
      const rightArea = sampleDominantBrandColor(coverPpm, { x0: 0.45, y0: 0.05, x1: 0.95, y1: 0.45 });
      if (leftBand.color && leftBand.coverage >= 0.45 && rightArea.coverage < 0.35) {
        visualSignals.coverLeftBand = true;
        visualSignals.coverPrimaryColor = leftBand.color;
      } else if (leftBand.color && leftBand.coverage >= 0.25) {
        visualSignals.coverPrimaryColor = leftBand.color;
      }
    }

    const interiorPage = tocInfo.page || Math.min(info.pages, 4);
    if (interiorPage >= 2) {
      const interiorPpm = renderSinglePagePpm(resolvedPdf, interiorPage, 36);
      if (interiorPpm) {
        const footerSample = sampleDominantBrandColor(interiorPpm, { x0: 0, y0: 0.91, x1: 1, y1: 1 });
        if (footerSample.color && footerSample.coverage >= 0.55) {
          visualSignals.interiorFooterBand = true;
          visualSignals.interiorFooterColor = footerSample.color;
        }
      }
    }

    if (info.pages >= 3) {
      const backPpm = renderSinglePagePpm(resolvedPdf, info.pages, 36);
      if (backPpm) {
        const topBand = sampleDominantBrandColor(backPpm, { x0: 0, y0: 0, x1: 1, y1: 0.25 });
        const bottomBand = sampleDominantBrandColor(backPpm, { x0: 0, y0: 0.72, x1: 1, y1: 1 });
        if (topBand.coverage >= 0.5 || bottomBand.coverage >= 0.5) {
          visualSignals.backCoverColored = true;
        }
      }
    }
  } catch {
    // Visual signal extraction is best-effort
  }

  const isEditorial = visualSignals.coverLeftBand || visualSignals.interiorFooterBand || visualSignals.backCoverColored;
  const suggestedStyleProfile = resolveStyleProfile({
    preset: isEditorial ? 'editorial-guidebook' : 'classic-formal',
    colorMode: 'brand',
    page: {
      // Default to A4 for readability; record detected format in referenceMeta so user/AI can switch to A5 if desired
      format: 'A4',
    },
    cover: {
      variant: visualSignals.coverLeftBand ? 'editorial-split' : isEditorial ? 'minimal-band' : 'classic-formal',
    },
    chrome: {
      headerStyle: visualSignals.interiorFooterBand ? 'none' : 'classic-rule',
      footerStyle: visualSignals.interiorFooterBand ? 'brand-band' : 'classic-rule',
    },
    toc: {
      style: isEditorial ? 'editorial-ruled' : 'classic-dotted',
    },
    chapter: {
      openerStyle: isEditorial ? 'editorial-lead' : 'classic-banner',
      enablePartDividers: info.pages >= 20,
    },
    screen: {
      cardStyle: isEditorial ? 'editorial-clean' : 'classic-boxed',
    },
    frontMatter: {
      mode: isEditorial ? 'compact-colophon' : 'full-iso',
    },
    backCover: {
      enabled: visualSignals.backCoverColored || isEditorial,
      variant: 'brand-bands',
    },
    referenceMeta: {
      sourceFile: path.basename(resolvedPdf),
      detectedPageFormat: info.inferredFormat,
      detectedPageSizeMm: `${info.widthMm}x${info.heightMm}`,
      detectedPages: info.pages,
      detectedFonts: fonts.slice(0, 12),
      detectedPrimaryColor: visualSignals.interiorFooterColor || visualSignals.coverPrimaryColor,
      tocPage: tocInfo.page,
    },
  });

  return {
    file: resolvedPdf,
    filename: path.basename(resolvedPdf),
    info,
    fonts,
    tocPage: tocInfo.page,
    tocExcerpt: tocInfo.excerpt,
    visualSignals,
    samplePages: renderedSamples,
    suggestedStyleProfile,
  };
}

/**
 * Scans a `reference-manuals/` folder and generates a structured JSON + Markdown analysis
 * plus rendered sample PNGs so AI and humans can synthesize a project `style-profile.json`.
 */
export async function inspectReferenceDirectory({
  referenceDir = 'reference-manuals',
  outDir = '.tmp-ref-inspect',
  dpi = 110,
  maxSamplePages = 8,
} = {}) {
  const resolvedRefDir = path.resolve(referenceDir);
  const resolvedOutDir = path.resolve(outDir);

  if (!existsSync(resolvedRefDir)) {
    return {
      found: false,
      referenceDir: resolvedRefDir,
      outDir: resolvedOutDir,
      pdfs: [],
      images: [],
      docs: [],
      suggestedStyleProfile: resolveStyleProfile('editorial-guidebook'),
    };
  }

  const entries = await readdir(resolvedRefDir, { withFileTypes: true });
  const pdfPaths = [];
  const imagePaths = [];
  const docPaths = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const lower = entry.name.toLowerCase();
    if (lower.startsWith('.') || IGNORED_FILENAMES.has(lower)) continue;
    const ext = path.extname(lower);
    const fullPath = path.join(resolvedRefDir, entry.name);
    if (PDF_EXTS.has(ext)) pdfPaths.push(fullPath);
    else if (IMAGE_EXTS.has(ext)) imagePaths.push(fullPath);
    else if (DOC_EXTS.has(ext)) docPaths.push(fullPath);
  }

  const totalFound = pdfPaths.length + imagePaths.length + docPaths.length;
  if (totalFound === 0) {
    return {
      found: false,
      referenceDir: resolvedRefDir,
      outDir: resolvedOutDir,
      pdfs: [],
      images: [],
      docs: [],
      suggestedStyleProfile: resolveStyleProfile('editorial-guidebook'),
    };
  }

  await mkdir(resolvedOutDir, { recursive: true });

  const pdfReports = [];
  for (const pdfPath of pdfPaths) {
    pdfReports.push(await inspectReferencePdf(pdfPath, resolvedOutDir, { dpi, maxSamplePages }));
  }

  const docPreviews = [];
  for (const docPath of docPaths) {
    const raw = await readFile(docPath, 'utf8');
    docPreviews.push({
      file: docPath,
      filename: path.basename(docPath),
      excerpt: raw.slice(0, 1200),
    });
  }

  const suggestedStyleProfile =
    pdfReports[0]?.suggestedStyleProfile || resolveStyleProfile('editorial-guidebook');

  const analysis = {
    found: true,
    generatedAt: new Date().toISOString(),
    referenceDir: resolvedRefDir,
    outDir: resolvedOutDir,
    pdfs: pdfReports,
    images: imagePaths.map((f) => ({ file: f, filename: path.basename(f) })),
    docs: docPreviews,
    suggestedStyleProfile,
  };

  const jsonPath = path.join(resolvedOutDir, 'reference-analysis.json');
  const summaryPath = path.join(resolvedOutDir, 'reference-summary.md');
  await writeFile(jsonPath, `${JSON.stringify(analysis, null, 2)}\n`, 'utf8');
  await writeFile(summaryPath, buildReferenceSummaryMarkdown(analysis), 'utf8');

  return {
    ...analysis,
    jsonPath,
    summaryPath,
  };
}

export function buildReferenceSummaryMarkdown(analysis) {
  const lines = [
    '# Reference Manual Style Inspection Summary',
    '',
    `- **Reference Directory:** \`${analysis.referenceDir}\``,
    `- **PDFs Found:** ${analysis.pdfs.length}`,
    `- **Reference Images Found:** ${analysis.images.length}`,
    `- **Text/Markdown Docs Found:** ${analysis.docs.length}`,
    '',
  ];

  for (const pdf of analysis.pdfs) {
    lines.push(
      `## PDF: \`${pdf.filename}\``,
      '',
      `- **Pages:** ${pdf.info.pages}`,
      `- **Page Size:** ${pdf.info.widthMm} × ${pdf.info.heightMm} mm (detected format: \`${pdf.info.inferredFormat}\`)`,
      `- **Detected TOC Page:** ${pdf.tocPage ?? 'Not auto-detected'}`,
      `- **Visual Signals:** coverLeftBand=\`${pdf.visualSignals.coverLeftBand}\`, interiorFooterBand=\`${pdf.visualSignals.interiorFooterBand}\`, backCoverColored=\`${pdf.visualSignals.backCoverColored}\``,
      `- **Detected Accent/Brand Color:** \`${pdf.visualSignals.interiorFooterColor || pdf.visualSignals.coverPrimaryColor || 'none'}\``,
      `- **Fonts (${pdf.fonts.length}):** ${pdf.fonts.slice(0, 10).map((f) => `\`${f}\``).join(', ') || 'none'}`,
      '',
      '### Rendered Sample Pages (Open these PNGs for Visual Style Analysis)',
      ...pdf.samplePages.map((s) => `- Page ${s.page}: \`${s.file}\``),
      ''
    );
  }

  if (analysis.images.length > 0) {
    lines.push('## Reference Images', ...analysis.images.map((i) => `- \`${i.file}\``), '');
  }

  lines.push(
    '## Suggested Starting `style-profile.json`',
    '',
    '```json',
    JSON.stringify(analysis.suggestedStyleProfile, null, 2),
    '```',
    '',
    '> **Zero-Trust Rule:** Transfer layout grammar, spacing, and visual hierarchy ONLY. Never copy third-party logos, copyrighted photos, product names, or text from reference files.',
    ''
  );

  return lines.join('\n');
}
