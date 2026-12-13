import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const QA_EXIT_CODE = 2;

const LOCALHOST_RE = /\b(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?\b/i;
const EMOJI_RE = /\p{Extended_Pictographic}/u;
const DEMO_PLACEHOLDER_RE = /\b(?:demo\.example\.com|example\.com|MAN-DEMO-\d+)\b/i;
const PLACEHOLDER_PATTERNS = [
  { name: 'TOC_MARKER_LEAK', re: /@@TOC:[^@]+@@/ },
  { name: 'TODO_PLACEHOLDER', re: /\b(?:TODO|TBD|FIXME|XXX)\b/ },
  { name: 'LOREM_IPSUM', re: /\bLorem\s+ipsum\b/i },
  { name: 'JS_UNDEFINED_LEAK', re: /\b(?:undefined|NaN)\b/ },
];

/**
 * Runs DOM-level hard-stop checks inside Playwright before printing Cover PDF.
 */
export async function auditCoverDom(page, options = {}) {
  const allowLocalhost = Boolean(options.allowLocalhost);
  const allowEmoji = Boolean(options.allowEmoji);
  const expectedFont = options.fontFamily || 'TH Sarabun New';
  const findings = await page.evaluate((fontName) => {
    const issues = [];
    const cover = document.querySelector('.cover-wrap');
    if (!cover) {
      issues.push({ severity: 'P0', code: 'COVER_MISSING_WRAP', detail: 'Missing `.cover-wrap` container on cover page.' });
    } else {
      const style = window.getComputedStyle(cover);
      const bl = parseFloat(style.borderLeftWidth) || 0;
      const br = parseFloat(style.borderRightWidth) || 0;
      const bt = parseFloat(style.borderTopWidth) || 0;
      const bb = parseFloat(style.borderBottomWidth) || 0;
      if (bl >= 4 && br === 0 && bt === 0 && bb === 0) {
        issues.push({
          severity: 'P0',
          code: 'COVER_LEFT_ACCENT_BORDER',
          detail: `Cover has a disallowed single-side left accent border (${bl}px). Use clean formal cover styling without left stripe.`,
        });
      }
      if (cover.scrollHeight > cover.clientHeight + 4) {
        issues.push({
          severity: 'P0',
          code: 'COVER_OVERFLOW_Y',
          detail: `Cover content overflows A4 height (${cover.scrollHeight}px > ${cover.clientHeight}px).`,
        });
      }
    }

    const rolePill = document.querySelector('.role-pill');
    if (rolePill) {
      const rStyle = window.getComputedStyle(rolePill);
      const radius = parseFloat(rStyle.borderTopLeftRadius) || 0;
      if (radius >= 20) {
        issues.push({
          severity: 'P0',
          code: 'COVER_PILL_BADGE_DISALLOWED',
          detail: `Cover role badge uses informal pill border-radius (${radius}px). Use formal sharp corners (<= 6px).`,
        });
      }
    }

    const loadedFonts = Array.from(document.fonts || []).filter((f) => f.status === 'loaded');
    const hasFormalFont = loadedFonts.some(
      (f) => f.family.replace(/['"]/g, '').toLowerCase() === fontName.toLowerCase()
    );
    if (document.fonts && document.fonts.size > 0 && !hasFormalFont) {
      issues.push({
        severity: 'P0',
        code: 'COVER_FORMAL_FONT_NOT_LOADED',
        detail: `Configured formal font "${fontName}" failed to load on cover page.`,
      });
    }

    for (const img of document.querySelectorAll('img')) {
      if (!img.complete || img.naturalWidth === 0) {
        issues.push({
          severity: 'P0',
          code: 'COVER_BROKEN_IMAGE',
          detail: `Broken image on cover: alt="${img.alt || ''}"`,
        });
      }
    }

    const text = (document.body?.innerText || '').trim();
    return { issues, text };
  }, expectedFont);

  const issues = [...findings.issues];
  if (!allowEmoji && EMOJI_RE.test(findings.text)) {
    const m = findings.text.match(EMOJI_RE);
    issues.push({
      severity: 'P0',
      code: 'COVER_EMOJI_DISALLOWED',
      detail: `Informal emoji "${m?.[0]}" found on cover page (formal documents prohibit emojis).`,
    });
  }
  if (!allowLocalhost && LOCALHOST_RE.test(findings.text)) {
    const m = findings.text.match(LOCALHOST_RE);
    issues.push({
      severity: 'P0',
      code: 'COVER_LOCALHOST_LEAK',
      detail: `Localhost URL leaked on cover page: "${m?.[0]}"`,
    });
  }
  for (const pat of PLACEHOLDER_PATTERNS) {
    const m = findings.text.match(pat.re);
    if (m) {
      issues.push({
        severity: 'P0',
        code: `COVER_${pat.name}`,
        detail: `Disallowed placeholder/token on cover page: "${m[0]}"`,
      });
    }
  }
  return issues;
}

/**
 * Runs DOM-level hard-stop checks inside Playwright before printing Pass-2 Body PDF.
 */
export async function auditBodyDom(page, tocTemplate = [], options = {}) {
  const allowLocalhost = Boolean(options.allowLocalhost);
  const allowEmoji = Boolean(options.allowEmoji);
  const forbidExampleDomain = Boolean(options.forbidExampleDomain);
  const requireFormalStructure = options.requireFormalStructure !== false;
  const expectedFont = options.fontFamily || 'TH Sarabun New';
  const maxBoxes = options.maxBoxes ?? 4;
  const requireStepBoxParity = options.requireStepBoxParity !== false;

  const evalRes = await page.evaluate(
    ({ tocIds, maxBoxesLimit, checkParity, checkFormal, fontName }) => {
      const issues = [];

      // 0. Formal document structure & embedded font verification
      if (checkFormal) {
        for (const requiredId of ['doc-control', 'toc']) {
          if (!document.getElementById(requiredId)) {
            issues.push({
              severity: 'P0',
              code: 'FORMAL_MISSING_FRONT_MATTER',
              detail: `Formal manual must include required front-matter section id="${requiredId}".`,
            });
          }
        }
      }
      const loadedFonts = Array.from(document.fonts || []).filter((f) => f.status === 'loaded');
      const hasFormalFont = loadedFonts.some(
        (f) => f.family.replace(/['"]/g, '').toLowerCase() === fontName.toLowerCase()
      );
      if (document.fonts && document.fonts.size > 0 && !hasFormalFont) {
        issues.push({
          severity: 'P0',
          code: 'BODY_FORMAL_FONT_NOT_LOADED',
          detail: `Configured formal font "${fontName}" failed to load in document body.`,
        });
      }

      // 1. Every TOC ID must exist in DOM
      for (const id of tocIds) {
        if (!document.getElementById(id)) {
          issues.push({
            severity: 'P0',
            code: 'TOC_MISSING_ANCHOR',
            detail: `TOC entry id="${id}" does not exist in rendered body HTML.`,
          });
        }
      }

      // 2. Broken images
      for (const img of document.querySelectorAll('img')) {
        if (!img.complete || img.naturalWidth === 0) {
          issues.push({
            severity: 'P0',
            code: 'BODY_BROKEN_IMAGE',
            detail: `Broken image in body: alt="${img.alt || ''}"`,
          });
        }
      }

      // 3. Chapter banner style & break-before / spacing guard
      const banners = Array.from(document.querySelectorAll('.chapter-banner'));
      banners.forEach((banner, idx) => {
        const bStyle = window.getComputedStyle(banner);
        const bl = parseFloat(bStyle.borderLeftWidth) || 0;
        const br = parseFloat(bStyle.borderRightWidth) || 0;
        const bt = parseFloat(bStyle.borderTopWidth) || 0;
        const bb = parseFloat(bStyle.borderBottomWidth) || 0;
        if (bl >= 4 && br === 0 && bt === 0 && bb === 0) {
          issues.push({
            severity: 'P0',
            code: 'BANNER_LEFT_ACCENT_BORDER',
            detail: `Chapter banner #${idx + 1} uses disallowed single-side left border (${bl}px).`,
          });
        }

        if (idx > 0) {
          const host = banner.parentElement && banner.parentElement !== document.body ? banner.parentElement : banner;
          const isOptOut = host.classList.contains('no-page-break') || banner.classList.contains('no-page-break');
          if (!isOptOut) {
            const hStyle = window.getComputedStyle(host);
            const breaksBefore =
              hStyle.breakBefore === 'page' ||
              hStyle.pageBreakBefore === 'always' ||
              bStyle.breakBefore === 'page' ||
              bStyle.pageBreakBefore === 'always';
            if (!breaksBefore) {
              const titleText = banner.textContent?.trim().replace(/\s+/g, ' ').slice(0, 60) || `#${idx + 1}`;
              issues.push({
                severity: 'P0',
                code: 'CHAPTER_MISSING_PAGE_BREAK',
                detail: `Chapter banner "${titleText}" does not enforce break-before: page (risk of colliding with previous chapter).`,
              });
            }
          }
        }
      });

      // 4. Screen blocks: max 4 boxes & 1-to-1 parity between red boxes and numbered steps
      const screenBlocks = Array.from(document.querySelectorAll('.screen-block'));
      for (const block of screenBlocks) {
        const id = block.id || block.querySelector('.screen-title')?.textContent?.trim() || '(unnamed screen)';
        const boxCount = block.querySelectorAll('.shot-wrap svg rect').length;
        const stepCount = block.querySelectorAll('ol.steps-list > li.step-item').length;
        if (boxCount > maxBoxesLimit) {
          issues.push({
            severity: 'P0',
            code: 'SCREEN_TOO_MANY_BOXES',
            detail: `Screen "${id}" has ${boxCount} annotation boxes (hard limit: ${maxBoxesLimit}).`,
          });
        }
        if (checkParity && boxCount > 0 && stepCount !== boxCount) {
          issues.push({
            severity: 'P0',
            code: 'SCREEN_BOX_STEP_MISMATCH',
            detail: `Screen "${id}" has ${boxCount} red annotation box(es) but ${stepCount} step item(s) (must match 1-to-1).`,
          });
        }
      }

      const text = (document.body?.innerText || '').trim();
      return { issues, text, screenCount: screenBlocks.length, bannerCount: banners.length };
    },
    {
      tocIds: tocTemplate.map((e) => e.id),
      maxBoxesLimit: maxBoxes,
      checkParity: requireStepBoxParity,
      checkFormal: requireFormalStructure,
      fontName: expectedFont,
    }
  );

  const issues = [...evalRes.issues];
  if (!allowEmoji && EMOJI_RE.test(evalRes.text)) {
    const m = evalRes.text.match(EMOJI_RE);
    issues.push({
      severity: 'P0',
      code: 'BODY_EMOJI_DISALLOWED',
      detail: `Informal emoji "${m?.[0]}" found in document body (formal documents prohibit emojis).`,
    });
  }
  if (DEMO_PLACEHOLDER_RE.test(evalRes.text)) {
    const m = evalRes.text.match(DEMO_PLACEHOLDER_RE);
    issues.push({
      severity: forbidExampleDomain ? 'P0' : 'P1',
      code: 'DEMO_PLACEHOLDER_LEAK',
      detail: `Starter/demo placeholder "${m?.[0]}" detected in document text; replace with real production domain/doc code before distribution.`,
    });
  }
  if (!allowLocalhost && LOCALHOST_RE.test(evalRes.text)) {
    const m = evalRes.text.match(LOCALHOST_RE);
    issues.push({
      severity: 'P0',
      code: 'BODY_LOCALHOST_LEAK',
      detail: `Localhost URL leaked in manual body text: "${m?.[0]}"`,
    });
  }
  for (const pat of PLACEHOLDER_PATTERNS) {
    const m = evalRes.text.match(pat.re);
    if (m) {
      issues.push({
        severity: 'P0',
        code: `BODY_${pat.name}`,
        detail: `Disallowed placeholder/token in body text: "${m[0]}"`,
      });
    }
  }

  return {
    issues,
    stats: {
      screenCount: evalRes.screenCount,
      bannerCount: evalRes.bannerCount,
    },
  };
}

/**
 * Runs post-merge final PDF hard-stop checks using `pdftotext`.
 * Checks:
 * - Zero leaked @@TOC:@@ markers
 * - Zero blank pages
 * - Zero chapter-to-chapter page collisions (every level-1 TOC entry on its own start page)
 * - Exact TOC page-number stability between Pass 1 and Final PDF
 * - Zero localhost URLs in final PDF text
 */
export function auditFinalPdf(pdfPath, tocWithPages = [], options = {}) {
  const allowLocalhost = Boolean(options.allowLocalhost);
  const txt = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
  const rawPages = txt.split('\f');
  // pdftotext appends a trailing empty segment after the last form-feed
  const pages = rawPages.length > 1 && rawPages[rawPages.length - 1].trim() === ''
    ? rawPages.slice(0, -1)
    : rawPages;

  const issues = [];

  if (pages.length < 2) {
    issues.push({
      severity: 'P0',
      code: 'PDF_TOO_FEW_PAGES',
      detail: `Final PDF has only ${pages.length} page(s); expected cover + body.`,
    });
  }

  pages.forEach((content, idx) => {
    const pageNum = idx + 1;
    const trimmed = content.trim();
    if (trimmed.length === 0) {
      issues.push({
        severity: 'P0',
        code: 'PDF_BLANK_PAGE',
        detail: `Final PDF page ${pageNum} is completely blank.`,
      });
    }
    if (/@@TOC:[^@]+@@/.test(content)) {
      issues.push({
        severity: 'P0',
        code: 'PDF_TOC_MARKER_LEAK',
        detail: `Internal TOC marker leaked onto final PDF page ${pageNum}.`,
      });
    }
    if (!allowLocalhost && LOCALHOST_RE.test(content)) {
      const m = content.match(LOCALHOST_RE);
      issues.push({
        severity: 'P0',
        code: 'PDF_LOCALHOST_LEAK',
        detail: `Localhost URL "${m?.[0]}" leaked onto final PDF page ${pageNum}.`,
      });
    }
  });

  // Check level-1 chapters never share the same starting page (prevents chapter collision bug)
  const level1PageMap = new Map();
  for (const entry of tocWithPages) {
    if (entry.level === 1 && typeof entry.page === 'number') {
      const existing = level1PageMap.get(entry.page);
      if (existing) {
        issues.push({
          severity: 'P0',
          code: 'CHAPTER_PAGE_COLLISION',
          detail: `Level-1 chapters "${existing.id}" and "${entry.id}" both start on body page ${entry.page} (missing page break).`,
        });
      } else {
        level1PageMap.set(entry.page, entry);
      }
    }
  }

  // Verify TOC page numbers against final PDF body pages (body page N = final PDF page N + 1 due to cover)
  const bodyPages = pages.slice(1);
  for (const entry of tocWithPages) {
    if (typeof entry.page !== 'number') continue;
    const bodyPageText = (bodyPages[entry.page - 1] || '').replace(/\s+/g, ' ');
    if (!bodyPageText) {
      issues.push({
        severity: 'P0',
        code: 'TOC_OUT_OF_RANGE',
        detail: `TOC entry "${entry.id}" points to body page ${entry.page}, but final PDF only has ${bodyPages.length} body page(s).`,
      });
      continue;
    }
    if (entry.searchKey) {
      const normKey = entry.searchKey.replace(/\s+/g, ' ');
      if (!bodyPageText.includes(normKey)) {
        issues.push({
          severity: 'P0',
          code: 'TOC_PAGE_DRIFT',
          detail: `TOC entry "${entry.id}" expected "${normKey}" on body page ${entry.page}, but it was not found on that page in the final PDF.`,
        });
      }
    }
  }

  return {
    issues,
    stats: {
      totalPages: pages.length,
      bodyPages: bodyPages.length,
    },
  };
}

/**
 * Evaluates capture manifest against strict P0 capture rules.
 */
export function auditCaptureManifest(manifest, overlapViolations = []) {
  const issues = [];
  const runtimeErrors = manifest.runtimeErrors || [];

  for (const err of runtimeErrors) {
    issues.push({
      severity: 'P0',
      code: 'CAPTURE_RUNTIME_ERROR',
      detail: `Runtime error in flow "${err.flow || err.role || 'unknown'}" (${err.type}): ${err.msg}`,
    });
  }
  for (const v of overlapViolations) {
    issues.push({
      severity: 'P0',
      code: 'CAPTURE_OVERLAP_VIOLATION',
      detail: `Safe-area overlap on "${v.file}" step ${v.box?.step} ("${v.box?.label}"): y=${v.box?.y}, h=${v.box?.height}`,
    });
  }

  for (const [key, val] of Object.entries(manifest)) {
    if (!Array.isArray(val) || key === 'runtimeErrors') continue;
    for (const item of val) {
      if (!item || !item.audit) continue;
      if (item.audit.overflowX) {
        issues.push({
          severity: 'P0',
          code: 'CAPTURE_OVERFLOW_X',
          detail: `Horizontal overflow on "${item.audit.screenKey}" (${item.path}): scrollWidth=${item.audit.scrollWidth} > innerWidth=${item.audit.innerWidth}`,
        });
      }
      if ((item.audit.brokenImages || []).length > 0) {
        issues.push({
          severity: 'P0',
          code: 'CAPTURE_BROKEN_IMAGE',
          detail: `Broken image(s) on "${item.audit.screenKey}": ${JSON.stringify(item.audit.brokenImages)}`,
        });
      }
      if ((item.audit.clippedElements || []).length > 0) {
        issues.push({
          severity: 'P1',
          code: 'CAPTURE_CLIPPED_ELEMENT',
          detail: `Clipped element(s) on "${item.audit.screenKey}": ${JSON.stringify(item.audit.clippedElements)}`,
        });
      }
      if ((item.audit.bottomNavWrapped || []).length > 0) {
        issues.push({
          severity: 'P1',
          code: 'CAPTURE_BOTTOM_NAV_WRAPPED',
          detail: `Bottom nav wrapped on "${item.audit.screenKey}": ${JSON.stringify(item.audit.bottomNavWrapped)}`,
        });
      }
    }
  }

  return issues;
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
