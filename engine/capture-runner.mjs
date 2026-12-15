import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { writeAuditReport } from './audit-report.mjs';
import { createMockToolkit } from './mock-fixtures.mjs';
import {
  DEFAULT_DYNAMIC_MARGIN,
  DEFAULT_SAFE_AREA,
  DEFAULT_VIEWPORT,
  applyDomHygiene,
  auditPageUi,
  buildAutoUrlReplacements,
  detectEffectiveSafeArea,
  resolveBox,
} from './page-dom-utils.mjs';
import { loadPlaywright } from './playwright-loader.mjs';
import { QA_EXIT_CODE, auditCaptureManifest } from './qa-gate.mjs';

export {
  DEFAULT_VIEWPORT,
  DEFAULT_SAFE_AREA,
  DEFAULT_DYNAMIC_MARGIN,
  buildAutoUrlReplacements,
  applyDomHygiene,
  auditPageUi,
  detectEffectiveSafeArea,
  resolveBox,
};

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
  dynamicSafeArea = true,
  hygieneReplacements,
  hygieneFn,
  auditConfig,
  manifest,
}) {
  return async function capture(filename, urlPath, targets = [], options = {}) {
    const {
      waitForText,
      beforeCapture,
      scrollY,
      scrollToSelector,
      scrollMarginTop = 'auto',
      scrollBlock = 'start',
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

    const useDynamicSafeArea = options.dynamicSafeArea ?? dynamicSafeArea;

    if (scrollToSelector) {
      let resolvedMarginTop = typeof scrollMarginTop === 'number' ? scrollMarginTop : 16;
      if (scrollMarginTop === 'auto') {
        const preSafe = await detectEffectiveSafeArea(page, viewport, safeArea, { dynamic: useDynamicSafeArea });
        resolvedMarginTop = preSafe.hasTopBar ? preSafe.top + 12 : 16;
      }
      const scrollLoc =
        typeof scrollToSelector === 'function'
          ? scrollToSelector(page)
          : page.locator(scrollToSelector).first();
      await scrollLoc.waitFor({ state: 'attached', timeout: 5000 }).catch(() => {});
      await scrollLoc
        .evaluate(
          (el, { marginTop, block }) => {
            const prev = el.style.scrollMarginTop;
            el.style.scrollMarginTop = `${marginTop}px`;
            el.scrollIntoView({ block, behavior: 'instant' });
            el.style.scrollMarginTop = prev;
          },
          { marginTop: resolvedMarginTop, block: scrollBlock }
        )
        .catch(() => {});
      await page.waitForTimeout(250);
    } else if (typeof scrollY === 'number') {
      await page.evaluate((y) => window.scrollTo({ top: y, left: 0, behavior: 'instant' }), scrollY);
      await page.waitForTimeout(250);
    }

    await applyDomHygiene(
      page,
      options.hygieneReplacements ?? hygieneReplacements,
      options.hygieneFn ?? hygieneFn
    );
    await page.waitForTimeout(100);

    const effectiveSafeArea = options.safeArea
      ? { ...safeArea, ...options.safeArea, mode: 'explicit' }
      : await detectEffectiveSafeArea(page, viewport, safeArea, { dynamic: useDynamicSafeArea });

    const audit = await auditPageUi(page, `${flowKey}/${filename}`, auditConfig);
    const boxes = [];
    for (const t of targets) {
      const loc = typeof t.locate === 'function' ? t.locate(page) : page.locator(t.selector);
      const box = await resolveBox(loc, viewport, effectiveSafeArea, {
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
    console.log(
      `Captured ${flowKey}/${filename}.png -> overflowX=${audit.overflowX}, boxes=${boxes.length}/${targets.length}, safeArea=[${effectiveSafeArea.top}..${effectiveSafeArea.bottom}] (${effectiveSafeArea.mode})`
    );

    const entry = {
      file: relFile,
      path: page.url().startsWith(baseUrl) ? page.url().slice(baseUrl.length) || '/' : page.url(),
      safeArea: effectiveSafeArea,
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
  const defaultDynamicSafeArea = captureSpec.dynamicSafeArea !== false;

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
    dynamicSafeArea: defaultDynamicSafeArea,
    runtimeErrors: [],
  };
  for (const flow of selectedFlows) {
    manifest[flow.key] = [];
  }

  const captureState = {};
  let captureRunFailed = false;
  let browser = null;
  try {
    if (typeof captureSpec.setup === 'function') {
      const setupOut = await captureSpec.setup({ spec, baseUrl, state: captureState });
      if (setupOut && typeof setupOut === 'object') {
        Object.assign(captureState, setupOut);
      }
    }

    browser = await chromium.launch({ headless: true });
    for (const flow of selectedFlows) {
      const flowViewport = flow.viewport ? { ...viewport, ...flow.viewport } : viewport;
      const flowSafeArea = flow.safeArea
        ? { ...safeArea, ...flow.safeArea }
        : flow.viewport
          ? { top: safeArea.top, bottom: flowViewport.height - 48 }
          : safeArea;
      const flowDynamicSafeArea = flow.dynamicSafeArea ?? defaultDynamicSafeArea;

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

      const mockToolkit = createMockToolkit(ctx);
      const capture = createScreenCapturer({
        page,
        flowKey: flow.key,
        baseUrl,
        outDir,
        capturesDir,
        viewport: flowViewport,
        safeArea: flowSafeArea,
        dynamicSafeArea: flowDynamicSafeArea,
        hygieneReplacements: combinedHygieneReplacements,
        hygieneFn: captureSpec.hygieneFn,
        auditConfig: captureSpec.audit || {},
        manifest,
      });

      const flowState = {};
      let flowFailed = false;
      let cleanupState = flowState;
      const hookCtx = {
        page,
        context: ctx,
        baseUrl,
        spec,
        state: flowState,
        captureState,
        ...mockToolkit,
      };
      try {
        if (flow.mocks) {
          const mockList = typeof flow.mocks === 'function' ? await flow.mocks(hookCtx) : flow.mocks;
          await mockToolkit.applyMocks(mockList);
        }
        if (typeof flow.setup === 'function') {
          const setupResult = await flow.setup(hookCtx);
          if (setupResult && typeof setupResult === 'object') {
            Object.assign(flowState, setupResult);
          }
        }
        const result = await flow.run({ ...hookCtx, capture });
        if (result !== undefined) {
          cleanupState = result;
        }
      } catch (err) {
        flowFailed = true;
        throw err;
      } finally {
        if (typeof flow.cleanup === 'function') {
          try {
            await flow.cleanup(cleanupState, { ...hookCtx, state: cleanupState });
          } catch (cleanupErr) {
            if (!flowFailed) throw cleanupErr;
            console.warn(`  [WARN] Flow cleanup failed for "${flow.key}": ${cleanupErr?.message || cleanupErr}`);
          }
        }
        await ctx.close();
      }
    }
  } catch (err) {
    captureRunFailed = true;
    throw err;
  } finally {
    if (browser) {
      await browser.close();
    }
    if (typeof captureSpec.cleanup === 'function') {
      try {
        await captureSpec.cleanup(captureState, { spec, baseUrl, state: captureState });
      } catch (cleanupErr) {
        if (!captureRunFailed) throw cleanupErr;
        console.warn(`  [WARN] Spec capture cleanup failed: ${cleanupErr?.message || cleanupErr}`);
      }
    }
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
      const itemSafeArea = item.safeArea || flowSafeArea;
      for (const b of item.boxes) {
        if (
          (!b.allowTopHeader && b.y < itemSafeArea.top) ||
          (!b.allowBottomNav && b.y + b.height > itemSafeArea.bottom + 2)
        ) {
          overlapViolations.push({ flow: flow.key, file: item.file, box: b, safeArea: itemSafeArea });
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
