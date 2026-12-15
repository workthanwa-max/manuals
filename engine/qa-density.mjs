import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_SPARSE_PAGE_THRESHOLD = 0.25;

/**
 * Parses a binary Netpbm PGM (`P5`) buffer and returns the vertical content span
 * ratio inside the printable A4 area (excluding top/bottom running header/footer bands).
 */
export function computePgmContentRatio(buffer, options = {}) {
  const {
    topMarginRatio = 0.08,
    bottomMarginRatio = 0.08,
    sideMarginRatio = 0.03,
    whiteThreshold = 250,
    minInkedPixelsPerRow = 2,
  } = options;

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

  if (tokens.length < 4 || tokens[0] !== 'P5') {
    throw new Error(`Unsupported PGM format: "${tokens[0] || 'unknown'}"`);
  }
  const width = Number(tokens[1]);
  const height = Number(tokens[2]);
  const pixelStart = offset + 1;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 0;
  }

  const startRow = Math.floor(height * topMarginRatio);
  const endRow = Math.ceil(height * (1 - bottomMarginRatio));
  const startCol = Math.floor(width * sideMarginRatio);
  const endCol = Math.ceil(width * (1 - sideMarginRatio));
  const printableRows = Math.max(1, endRow - startRow);

  let firstRow = -1;
  let lastRow = -1;
  for (let row = startRow; row < endRow; row++) {
    const rowBase = pixelStart + row * width;
    if (rowBase + endCol > buffer.length) break;
    let inked = 0;
    for (let col = startCol; col < endCol; col++) {
      if (buffer[rowBase + col] >= whiteThreshold) continue;
      inked++;
      if (inked >= minInkedPixelsPerRow) break;
    }
    if (inked < minInkedPixelsPerRow) continue;
    if (firstRow === -1) firstRow = row;
    lastRow = row;
  }

  if (firstRow === -1) return 0;
  return Number(((lastRow - firstRow + 1) / printableRows).toFixed(4));
}

/**
 * Renders a PDF to low-DPI grayscale PGM bitmaps via `pdftoppm` and computes
 * each page's vertical content height ratio (excluding running header/footer).
 */
export function measurePageContentRatios(pdfPath, options = {}) {
  const dpi = options.dpi ?? 36;
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'manual-qa-sparse-'));
  try {
    execFileSync('pdftoppm', ['-gray', '-r', String(dpi), pdfPath, path.join(tmpDir, 'p')]);
    const pgmFiles = readdirSync(tmpDir)
      .filter((f) => f.endsWith('.pgm'))
      .sort((a, b) => {
        const na = Number((a.match(/(\d+)\.pgm$/) || [])[1] || 0);
        const nb = Number((b.match(/(\d+)\.pgm$/) || [])[1] || 0);
        return na - nb;
      });
    return pgmFiles.map((f) => computePgmContentRatio(readFileSync(path.join(tmpDir, f)), options));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Generates a Markdown PDF QA Gate report covering all built manuals.
 */
export function generatePdfQaReport(manualResults = []) {
  const allIssues = manualResults.flatMap((r) =>
    (r.qa?.issues || []).map((iss) => ({ manual: r.name, ...iss }))
  );
  const p0Count = allIssues.filter((i) => i.severity === 'P0').length;
  const p1Count = allIssues.filter((i) => i.severity === 'P1').length;
  const overallStatus = p0Count === 0 ? 'PASS' : 'FAIL (HARD STOP)';

  const lines = [
    '# PDF Quality Assurance Gate Report (Hard-Stop Verification)',
    '',
    `- **Generated At:** ${new Date().toISOString()}`,
    `- **Overall Gate Status:** **${overallStatus}**`,
    `- **P0 Blocking Violations:** ${p0Count}`,
    `- **P1 Warnings:** ${p1Count}`,
    '',
    '---',
    '',
    '## 1. Per-Manual Gate Summary',
    '',
    '| Manual | Pages | Screens | P0 Violations | P1 Warnings | Status |',
    '| :--- | :---: | :---: | :---: | :---: | :---: |',
  ];

  for (const r of manualResults) {
    const issues = r.qa?.issues || [];
    const mp0 = issues.filter((i) => i.severity === 'P0').length;
    const mp1 = issues.filter((i) => i.severity === 'P1').length;
    lines.push(
      `| \`${r.name}\` | ${r.qa?.stats?.totalPages ?? '-'} | ${r.qa?.stats?.screenCount ?? '-'} | ${mp0} | ${mp1} | ${mp0 === 0 ? 'PASS' : 'FAIL'} |`
    );
  }

  lines.push('', '## 2. Gate Findings', '');
  if (allIssues.length === 0) {
    lines.push('All automated DOM, layout, pagination, hygiene, and TOC integrity checks passed with 0 violations.', '');
  } else {
    for (const iss of allIssues) {
      lines.push(`- **[${iss.severity} · ${iss.code}]** \`${iss.manual}\`: ${iss.detail}`);
    }
    lines.push('');
  }

  lines.push(
    '---',
    '',
    '## 3. Mandatory Visual & Human Sign-Off Gate (Required Before Delivery)',
    '',
    '- [ ] Every rendered `preview-pages/<manual>/page-*.png` visually inspected by AI (Cover, TOC, every Chapter start, every Screen card).',
    '- [ ] Zero orphaned headings, zero split screen blocks, zero overlapping red callout badges.',
    '- [ ] Zero PII / real faces / test garbage data visible inside screenshots.',
    '- [ ] Human reviewer confirmed business workflow accuracy and approved final PDF.',
    ''
  );

  return lines.join('\n');
}

export async function writePdfQaReport(manualResults, outPath) {
  const md = generatePdfQaReport(manualResults);
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, md, 'utf8');
  return outPath;
}
