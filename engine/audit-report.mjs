import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Generates a Markdown UI & PDPA Audit Report from a capture manifest.
 */
export function generateAuditReport(manifest, options = {}) {
  const overlapViolations = options.overlapViolations || [];
  const runtimeErrors = manifest.runtimeErrors || [];

  const screens = [];
  for (const [key, val] of Object.entries(manifest)) {
    if (Array.isArray(val) && key !== 'runtimeErrors') {
      for (const item of val) {
        if (item && item.audit) {
          screens.push({ flow: key, ...item });
        }
      }
    }
  }

  const totalScreens = screens.length;
  const overflowScreens = screens.filter((s) => s.audit.overflowX);
  const brokenImageScreens = screens.filter((s) => (s.audit.brokenImages || []).length > 0);
  const clippedScreens = screens.filter((s) => (s.audit.clippedElements || []).length > 0);
  const wrappedNavScreens = screens.filter((s) => (s.audit.bottomNavWrapped || []).length > 0);
  const totalBoxes = screens.reduce((acc, s) => acc + (s.boxes || []).length, 0);

  const viewportStr = manifest.viewport
    ? `${manifest.viewport.width}×${manifest.viewport.height}`
    : 'N/A';

  const lines = [
    '# UI & PDPA Audit Report (Automated Capture QA)',
    '',
    `- **Captured At:** ${manifest.capturedAt || new Date().toISOString()}`,
    `- **Default Viewport:** \`${viewportStr}\``,
    `- **Total Screens Audited:** ${totalScreens}`,
    `- **Total Annotation Boxes Resolved:** ${totalBoxes}`,
    '',
    '---',
    '',
    '## 1. Executive QA Summary',
    '',
    '| Check | Result | Status |',
    '| :--- | :--- | :--- |',
    `| **Horizontal Overflow (\`scrollWidth > innerWidth\`)** | ${overflowScreens.length} / ${totalScreens} screens | ${overflowScreens.length === 0 ? 'PASS' : 'FAIL'} |`,
    `| **Broken Images (\`naturalWidth === 0\`)** | ${brokenImageScreens.length} / ${totalScreens} screens | ${brokenImageScreens.length === 0 ? 'PASS' : 'FAIL'} |`,
    `| **Clipped Elements** | ${clippedScreens.length} / ${totalScreens} screens | ${clippedScreens.length === 0 ? 'PASS' : 'WARN'} |`,
    `| **Bottom Navigation Label Wrap** | ${wrappedNavScreens.length} / ${totalScreens} screens | ${wrappedNavScreens.length === 0 ? 'PASS' : 'WARN'} |`,
    `| **Runtime / Console Errors** | ${runtimeErrors.length} error(s) | ${runtimeErrors.length === 0 ? 'PASS' : 'FAIL'} |`,
    `| **Annotation Safe-Area Overlap Violations** | ${overlapViolations.length} violation(s) | ${overlapViolations.length === 0 ? 'PASS' : 'FAIL'} |`,
    '',
  ];

  const hasAutomatedIssues =
    overflowScreens.length > 0 ||
    brokenImageScreens.length > 0 ||
    clippedScreens.length > 0 ||
    wrappedNavScreens.length > 0 ||
    runtimeErrors.length > 0 ||
    overlapViolations.length > 0;

  lines.push('## 2. Automated Findings', '');
  if (!hasAutomatedIssues) {
    lines.push('No automated UI layout, broken image, runtime error, or overlap issues were detected.', '');
  } else {
    for (const s of overflowScreens) {
      lines.push(
        `- **[Overflow-X]** \`${s.audit.screenKey}\` (\`${s.path}\`): \`scrollWidth=${s.audit.scrollWidth}\` > \`innerWidth=${s.audit.innerWidth}\``
      );
    }
    for (const s of brokenImageScreens) {
      lines.push(
        `- **[Broken Images]** \`${s.audit.screenKey}\`: ${JSON.stringify(s.audit.brokenImages)}`
      );
    }
    for (const s of clippedScreens) {
      lines.push(
        `- **[Clipped Elements]** \`${s.audit.screenKey}\`: ${JSON.stringify(s.audit.clippedElements)}`
      );
    }
    for (const s of wrappedNavScreens) {
      lines.push(
        `- **[Bottom Nav Wrapped]** \`${s.audit.screenKey}\`: ${JSON.stringify(s.audit.bottomNavWrapped)}`
      );
    }
    for (const err of runtimeErrors) {
      lines.push(`- **[Runtime Error]** \`${err.flow || err.role || 'unknown'}\` (${err.type}): ${err.msg}`);
    }
    for (const v of overlapViolations) {
      const sa = v.safeArea ? ` (safeArea=[${v.safeArea.top}..${v.safeArea.bottom}] ${v.safeArea.mode || ''})` : '';
      lines.push(
        `- **[Overlap Violation]** \`${v.file}\` step ${v.box?.step} ("${v.box?.label}"): y=${v.box?.y}, h=${v.box?.height}${sa}`
      );
    }
    lines.push('');
  }

  lines.push(
    '## 3. Screen-by-Screen Coverage',
    '',
    '| Flow | Screen Key | Route | Overflow-X | Boxes | File |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |'
  );
  for (const s of screens) {
    lines.push(
      `| ${s.flow} | \`${s.audit.screenKey}\` | \`${s.path}\` | ${s.audit.overflowX ? 'YES' : 'no'} | ${(s.boxes || []).length} | \`${s.file}\` |`
    );
  }

  lines.push(
    '',
    '---',
    '',
    '## 4. Dual-Verification Checklist (AI + Human Review Gate)',
    '',
    '### AI Agent Verification',
    '- [ ] All automated layout checks above passed (0 overflow-X, 0 broken images, 0 overlap violations).',
    '- [ ] Every captured PNG inspected visually: no `localhost` / `127.0.0.1` URLs visible.',
    '- [ ] PDPA/PII check completed: no real personal phone numbers, real emails, test garbage strings, or identifiable human faces remain.',
    '- [ ] Rendered `preview-pages/*.png` inspected: cover, TOC page numbers, 1-to-1 annotation alignment, and zero split cards/orphan headings.',
    '',
    '### Human Reviewer Sign-Off',
    '- [ ] Screenshots reflect real production workflows and accurate role permissions.',
    '- [ ] Language, terminology, tips, and warnings are clear for non-technical end users.',
    '- [ ] Reported UI bugs reviewed (fixed or logged as follow-up).',
    '- [ ] Final PDF approved for distribution.',
    ''
  );

  return lines.join('\n');
}

/**
 * Writes the generated audit report Markdown file to disk.
 */
export async function writeAuditReport(manifest, outPath, options = {}) {
  const md = generateAuditReport(manifest, options);
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, md, 'utf8');
  return outPath;
}
