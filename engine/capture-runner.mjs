import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { writeAuditReport } from './audit-report.mjs';
import { loadPlaywright } from './playwright-loader.mjs';
import { QA_EXIT_CODE, auditCaptureManifest } from './qa-gate.mjs';

export const DEFAULT_VIEWPORT = { width: 390, height: 844 };
export const DEFAULT_SAFE_AREA = { top: 64, bottom: 766 };

/**
 * Builds automatic DOM text replacement pairs to map local capture URLs
 * (e.g., localhost / 127.0.0.1) to the target production URL and host.
 */
export function buildAutoUrlReplacements(captureBaseUrl, productionUrl) {
  if (!captureBaseUrl || !productionUrl) return [];
  const cap = String(captureBaseUrl).replace(/\/$/, '');
  const prod = String(productionUrl).replace(/\/$/, '');
  if (!cap || !prod || cap === prod) return [];

  const pairs = [];
  const seen = new Set();
  const addPair = (from, to) => {
    if (!from || !to || from === to || seen.has(from)) return;
    seen.add(from);
    pairs.push([from, to]);
  };

  try {
    const capUrl = new URL(cap);
    const prodUrl = new URL(prod);
    addPair(cap, prod);

    if (capUrl.hostname === 'localhost') {
      const sibling = `${capUrl.protocol}//127.0.0.1${capUrl.port ? `:${capUrl.port}` : ''}`;
      addPair(sibling, prod);
      addPair(capUrl.host, prodUrl.host);
      addPair(`127.0.0.1${capUrl.port ? `:${capUrl.port}` : ''}`, prodUrl.host);
    } else if (capUrl.hostname === '127.0.0.1') {
      const sibling = `${capUrl.protocol}//localhost${capUrl.port ? `:${capUrl.port}` : ''}`;
      addPair(sibling, prod);
      addPair(capUrl.host, prodUrl.host);
      addPair(`localhost${capUrl.port ? `:${capUrl.port}` : ''}`, prodUrl.host);
    } else {
      addPair(capUrl.host, prodUrl.host);
    }
  } catch {
    addPair(cap, prod);
  }

  return pairs;
}

/**
 * Scrubs sensitive or local-only strings from rendered DOM text and form inputs
 * immediately before capturing a screenshot.
 */
export async function applyDomHygiene(page, replacements = [], customHygieneFn) {
  if (Array.isArray(replacements) && replacements.length > 0) {
    await page.evaluate((pairs) => {
      const scrub = (str) => {
        let out = str;
        for (const [from, to] of pairs) {
          if (from && out.includes(from)) out = out.split(from).join(to);
        }
        return out;
      };
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const nodes = [];
      let n;
      while ((n = walker.nextNode())) nodes.push(n);
      for (const node of nodes) {
        const next = scrub(node.nodeValue || '');
        if (next !== node.nodeValue) node.nodeValue = next;
      }
      for (const el of document.querySelectorAll('input, textarea')) {
        if (el.value) {
          const next = scrub(el.value);
          if (next !== el.value) el.value = next;
        }
      }
    }, replacements);
  }

  if (typeof customHygieneFn === 'function') {
    await customHygieneFn(page);
  }
}

/**
 * Audits the currently loaded page for horizontal overflow, broken images,
 * clipped interactive/heading elements, and wrapped bottom-navigation labels.
 */
export async function auditPageUi(page, screenKey, auditConfig = {}) {
  const config = {
    bottomNavSelector: auditConfig.bottomNavSelector || 'nav[data-bottom-nav]',
    maxBottomNavLabelHeight: auditConfig.maxBottomNavLabelHeight ?? 24,
    clippedSelectors: auditConfig.clippedSelectors || 'button, a, input, select, h1, h2, h3',
  };

  return page.evaluate(
    ({ key, cfg }) => {
      const vw = window.innerWidth;
      const overflowX = document.documentElement.scrollWidth > vw + 1;

      const brokenImages = [];
      for (const img of document.querySelectorAll('img')) {
        const r = img.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && (!img.complete || img.naturalWidth === 0)) {
          brokenImages.push({ src: img.getAttribute('src'), alt: img.getAttribute('alt') });
        }
      }

      const clippedElements = [];
      for (const el of document.querySelectorAll(cfg.clippedSelectors)) {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
        if (el.closest('.sr-only') || el.classList.contains('sr-only')) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > vw + 2 || r.left < -2) {
          clippedElements.push({
            tag: el.tagName,
            text: (el.textContent || '').trim().slice(0, 40),
            left: Math.round(r.left),
            right: Math.round(r.right),
          });
        }
      }

      const bottomNavWrapped = [];
      const bottomNav = cfg.bottomNavSelector ? document.querySelector(cfg.bottomNavSelector) : null;
      if (bottomNav) {
        for (const link of bottomNav.querySelectorAll('a')) {
          const span = link.querySelector('span');
          if (span) {
            const sr = span.getBoundingClientRect();
            if (sr.height > cfg.maxBottomNavLabelHeight) {
              bottomNavWrapped.push({ text: span.textContent?.trim(), height: Math.round(sr.height) });
            }
          }
        }
      }

      return {
        screenKey: key,
        path: window.location.pathname,
        overflowX,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: vw,
        brokenImages,
        clippedElements: clippedElements.slice(0, 5),
        bottomNavWrapped,
      };
    },
    { key: screenKey, cfg: config }
  );
}

/**
 * Resolves the first visible bounding box matching `locator` clipped to safe bounds.
 */
export async function resolveBox(locator, viewport = DEFAULT_VIEWPORT, safeArea = DEFAULT_SAFE_AREA, options = {}) {
  const { allowBottomNav = false, allowTopHeader = false } = options;
  try {
    const cnt = await locator.count();
    if (cnt === 0) return null;
    const minY = allowTopHeader ? 2 : safeArea.top;
    const maxY = allowBottomNav ? viewport.height - 2 : safeArea.bottom;

    for (let idx = 0; idx < Math.min(cnt, 25); idx++) {
      const candidate = locator.nth(idx);
      if (!(await candidate.isVisible().catch(() => false))) continue;
      const box = await candidate.boundingBox();
      if (!box || box.width < 16 || box.height < 16) continue;
      if (box.x < -2 || box.x >= viewport.width) continue;

      const top = Math.max(minY, Math.round(box.y));
      const rawBottom = Math.round(box.y + box.height);
      const bottom = Math.min(maxY, rawBottom);

      if (top >= maxY - 14 || bottom - top < 14) continue;

      return {
        x: Math.max(2, Math.round(box.x)),
        y: top,
        width: Math.min(viewport.width - 4, Math.round(box.width)),
        height: bottom - top,
        allowBottomNav: Boolean(allowBottomNav),
        allowTopHeader: Boolean(allowTopHeader),
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Creates a screen capture helper bound to a flow and Playwright page.
 */
export function createScreenCapturer({
  page,
  flowKey,
  baseUrl,
  outDir,
  capturesDir,
  viewport,
  safeArea,
  hygieneReplacements,
  hygieneFn,
  auditConfig,
  manifest,
}) {
  return async function capture(filename, urlPath, targets = [], options = {}) {
    const {
      waitForText,
      beforeCapture,
      scrollY = 0,
      fullPage = false,
      waitUntil = 'networkidle',
      settleMs = 450,
      afterBeforeCaptureMs = 350,
    } = options;

    if (urlPath) {
      const targetUrl = urlPath.startsWith('http://') || urlPath.startsWith('https://')
        ? urlPath
        : `${baseUrl}${urlPath}`;
      await page.goto(targetUrl, { waitUntil });
    }
    await page.waitForTimeout(settleMs);

    if (waitForText) {
      await page.getByText(waitForText).first().waitFor({ timeout: 10000 }).catch(() => {});
    }
    if (beforeCapture) {
      await beforeCapture(page);
      await page.waitForTimeout(afterBeforeCaptureMs);
    }

    if (scrollY > 0) {
      await page.evaluate((y) => window.scrollTo(0, y), scrollY);
      await page.waitForTimeout(250);
    } else {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(150);
    }

    await applyDomHygiene(
      page,
      options.hygieneReplacements ?? hygieneReplacements,
      options.hygieneFn ?? hygieneFn
    );
    await page.waitForTimeout(100);

    const audit = await auditPageUi(page, `${flowKey}/${filename}`, auditConfig);
    const boxes = [];
    for (const t of targets) {
      const loc = typeof t.locate === 'function' ? t.locate(page) : page.locator(t.selector);
      const box = await resolveBox(loc, viewport, safeArea, {
        allowBottomNav: Boolean(t.allowBottomNav),
        allowTopHeader: Boolean(t.allowTopHeader),
      });
      if (box) {
        boxes.push({ step: boxes.length + 1, label: t.label, ...box });
      } else {
        console.warn(`  [WARN] Box skipped/not-in-safe-area for ${flowKey}/${filename} step "${t.label}"`);
      }
    }

    const flowCaptureDir = path.join(capturesDir, flowKey);
    await mkdir(flowCaptureDir, { recursive: true });
    const outPath = path.join(flowCaptureDir, `${filename}.png`);
    await page.screenshot({ path: outPath, fullPage });

    const relFile = path.relative(outDir, outPath).replace(/\\/g, '/');
    console.log(`Captured ${flowKey}/${filename}.png -> overflowX=${audit.overflowX}, boxes=${boxes.length}/${targets.length}`);

    const entry = {
      file: relFile,
      path: page.url().startsWith(baseUrl) ? page.url().slice(baseUrl.length) || '/' : page.url(),
      audit,
      boxes,
    };
    manifest[flowKey].push(entry);
    return entry;
  };
}

/**
 * Executes all capture flows defined in `spec.capture.flows` and writes
 * the annotation/audit manifest JSON plus an automated UI audit report.
 */
export async function runCapture(spec, options = {}) {
  const captureSpec = spec.capture || {};
  const flows = captureSpec.flows || [];
  if (flows.length === 0) {
    throw new Error('spec.capture.flows must contain at least one capture flow.');
  }

  const onlyKeys = options.only
    ? (Array.isArray(options.only) ? options.only : [options.only])
    : null;
  const selectedFlows = onlyKeys ? flows.filter((f) => onlyKeys.includes(f.key)) : flows;
  if (selectedFlows.length === 0) {
    throw new Error(`No capture flows matched --only=${onlyKeys?.join(',')}`);
  }

  const outDir = options.outDir || spec.outDir || spec.rootDir || process.cwd();
  const capturesDir =
    options.capturesDir ||
    (options.outDir ? path.join(options.outDir, 'captures') : captureSpec.capturesDir) ||
    path.join(outDir, 'captures');
  const manifestPath =
    options.manifestPath ||
    (options.outDir ? path.join(options.outDir, 'annotations-manifest.json') : spec.manifestPath) ||
    path.join(outDir, 'annotations-manifest.json');
  const baseUrl = (options.baseUrl || captureSpec.baseUrl || '').replace(/\/$/, '');
  const viewport = { ...DEFAULT_VIEWPORT, ...(captureSpec.viewport || {}) };
  const safeArea = { ...DEFAULT_SAFE_AREA, ...(captureSpec.safeArea || {}) };
  const deviceScaleFactor = captureSpec.deviceScaleFactor ?? 2;
  const reducedMotion = captureSpec.reducedMotion ?? 'reduce';
  const strictOverlapGate = captureSpec.strictOverlapGate !== false;

  const autoUrlPairs = captureSpec.autoUrlHygiene === false
    ? []
    : buildAutoUrlReplacements(baseUrl, spec.brand?.productionUrl);
  const combinedHygieneReplacements = [...autoUrlPairs, ...(captureSpec.hygieneReplacements || [])];

  const { chromium } = loadPlaywright({
    playwrightPath: options.playwrightPath || spec.playwrightPath,
    specPath: options.specPath || spec.specPath,
  });

  const manifest = {
    capturedAt: new Date().toISOString(),
    viewport,
    safeArea,
    runtimeErrors: [],
  };
  for (const flow of selectedFlows) {
    manifest[flow.key] = [];
  }

  const browser = await chromium.launch({ headless: true });
  try {
    for (const flow of selectedFlows) {
      const flowViewport = flow.viewport ? { ...viewport, ...flow.viewport } : viewport;
      const flowSafeArea = flow.safeArea
        ? { ...safeArea, ...flow.safeArea }
        : flow.viewport
          ? { top: safeArea.top, bottom: flowViewport.height - 48 }
          : safeArea;
      const ctx = await browser.newContext({
        viewport: flowViewport,
        deviceScaleFactor,
        reducedMotion,
        ...(flow.contextOptions || {}),
      });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => {
        manifest.runtimeErrors.push({ flow: flow.key, type: 'pageerror', msg: e.message });
      });
      page.on('console', (m) => {
        if (m.type() === 'error') {
          manifest.runtimeErrors.push({ flow: flow.key, type: 'console.error', msg: m.text() });
        }
      });

      const capture = createScreenCapturer({
        page,
        flowKey: flow.key,
        baseUrl,
        outDir,
        capturesDir,
        viewport: flowViewport,
        safeArea: flowSafeArea,
        hygieneReplacements: combinedHygieneReplacements,
        hygieneFn: captureSpec.hygieneFn,
        auditConfig: captureSpec.audit || {},
        manifest,
      });

      const flowState = {};
      try {
        const result = await flow.run({ page, context: ctx, baseUrl, capture, spec, state: flowState });
        if (typeof flow.cleanup === 'function') {
          await flow.cleanup(result ?? flowState);
        }
      } catch (err) {
        if (typeof flow.cleanup === 'function') {
          await flow.cleanup(flowState).catch(() => {});
        }
        throw err;
      } finally {
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
  }

  const overlapViolations = [];
  for (const flow of selectedFlows) {
    const flowViewport = flow.viewport ? { ...viewport, ...flow.viewport } : viewport;
    const flowSafeArea = flow.safeArea
      ? { ...safeArea, ...flow.safeArea }
      : flow.viewport
        ? { top: safeArea.top, bottom: flowViewport.height - 48 }
        : safeArea;
    for (const item of manifest[flow.key]) {
      for (const b of item.boxes) {
        if (
          (!b.allowTopHeader && b.y < flowSafeArea.top) ||
          (!b.allowBottomNav && b.y + b.height > flowSafeArea.bottom + 2)
        ) {
          overlapViolations.push({ flow: flow.key, file: item.file, box: b });
        }
      }
    }
  }

  await mkdir(path.dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  let auditReportPath = null;
  if (captureSpec.writeAuditReport !== false) {
    auditReportPath =
      options.auditReportPath ||
      captureSpec.auditReportPath ||
      path.join(outDir, 'reports', 'ui-audit-report.md');
    await writeAuditReport(manifest, auditReportPath, { overlapViolations });
    console.log(`Audit report saved: ${auditReportPath}`);
  }

  const captureQaIssues = auditCaptureManifest(manifest, overlapViolations);
  const p0CaptureIssues = captureQaIssues.filter((i) => i.severity === 'P0');
  const strictQaGate = options.strict !== false && captureSpec.strictQaGate !== false;

  console.log(
    `Done capturing! Runtime errors: ${manifest.runtimeErrors.length} | Overlap violations: ${overlapViolations.length} | P0 QA issues: ${p0CaptureIssues.length}`
  );

  if (strictOverlapGate && overlapViolations.length > 0 && !strictQaGate) {
    const err = new Error(`Overlap gate failed with ${overlapViolations.length} violation(s).`);
    err.exitCode = QA_EXIT_CODE;
    err.overlapViolations = overlapViolations;
    throw err;
  }

  if (strictQaGate && p0CaptureIssues.length > 0) {
    const summary = p0CaptureIssues.map((i) => `  - [${i.code}]: ${i.detail}`).join('\n');
    const err = new Error(
      `Capture Hard-Stop QA Gate FAILED with ${p0CaptureIssues.length} P0 violation(s):\n${summary}`
    );
    err.exitCode = QA_EXIT_CODE;
    err.overlapViolations = overlapViolations;
    err.qaIssues = p0CaptureIssues;
    throw err;
  }

  return { manifest, overlapViolations, captureQaIssues, manifestPath, auditReportPath };
}
