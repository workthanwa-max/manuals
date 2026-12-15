export const DEFAULT_VIEWPORT = { width: 390, height: 844 };
export const DEFAULT_SAFE_AREA = { top: 64, bottom: 766 };
export const DEFAULT_DYNAMIC_MARGIN = 8;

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

function domScrubTextAndInputs(pairs) {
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
    if (!el.value) continue;
    const next = scrub(el.value);
    if (next !== el.value) el.value = next;
  }
}

/**
 * Scrubs sensitive or local-only strings from rendered DOM text and form inputs
 * immediately before capturing a screenshot.
 */
export async function applyDomHygiene(page, replacements = [], customHygieneFn) {
  if (Array.isArray(replacements) && replacements.length > 0) {
    await page.evaluate(domScrubTextAndInputs, replacements);
  }
  if (typeof customHygieneFn === 'function') {
    await customHygieneFn(page);
  }
}

function domAuditPageUi({ key, cfg }) {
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
    if (r.right <= vw + 2 && r.left >= -2) continue;
    clippedElements.push({
      tag: el.tagName,
      text: (el.textContent || '').trim().slice(0, 40),
      left: Math.round(r.left),
      right: Math.round(r.right),
    });
  }

  const bottomNavWrapped = [];
  const bottomNav = cfg.bottomNavSelector ? document.querySelector(cfg.bottomNavSelector) : null;
  const links = bottomNav ? bottomNav.querySelectorAll('a') : [];
  for (const link of links) {
    const span = link.querySelector('span');
    if (!span) continue;
    const sr = span.getBoundingClientRect();
    if (sr.height > cfg.maxBottomNavLabelHeight) {
      bottomNavWrapped.push({ text: span.textContent?.trim(), height: Math.round(sr.height) });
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
  return page.evaluate(domAuditPageUi, { key: screenKey, cfg: config });
}

function domDetectFixedChrome({ vw, vh, margin }) {
  const maxBarHeight = Math.min(180, vh * 0.28);
  const minBarWidth = vw * 0.5;
  let detectedTop = 0;
  let detectedBottom = vh;

  for (const el of document.querySelectorAll('body *')) {
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'LINK' || tag === 'META') continue;
    const style = window.getComputedStyle(el);
    if (style.position !== 'fixed' && style.position !== 'sticky') continue;
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    if ((parseFloat(style.opacity) || 0) <= 0.05) continue;

    const r = el.getBoundingClientRect();
    if (r.width < minBarWidth || r.height < 20 || r.height > maxBarHeight) continue;
    if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;

    if (r.top <= 16 && r.bottom > margin && r.bottom <= vh * 0.35) {
      detectedTop = Math.max(detectedTop, Math.ceil(r.bottom) + 2);
    }
    if (r.bottom >= vh - 16 && r.top < vh - margin && r.top >= vh * 0.65) {
      detectedBottom = Math.min(detectedBottom, Math.floor(r.top) - 2);
    }
  }

  const hasTopBar = detectedTop > 0;
  const hasBottomBar = detectedBottom < vh;
  return {
    top: hasTopBar ? detectedTop : margin,
    bottom: hasBottomBar ? detectedBottom : vh - margin,
    hasTopBar,
    hasBottomBar,
  };
}

/**
 * Detects whether a visible `position: fixed` or `position: sticky` header/footer
 * bar is actually obscuring the top or bottom of the viewport at capture time.
 */
export async function detectEffectiveSafeArea(
  page,
  viewport = DEFAULT_VIEWPORT,
  fallbackSafeArea = DEFAULT_SAFE_AREA,
  options = {}
) {
  const { dynamic = true, defaultMargin = DEFAULT_DYNAMIC_MARGIN } = options;
  if (!dynamic) {
    return {
      top: fallbackSafeArea.top,
      bottom: fallbackSafeArea.bottom,
      mode: 'static',
      hasTopBar: true,
      hasBottomBar: true,
    };
  }

  const detected = await page
    .evaluate(domDetectFixedChrome, { vw: viewport.width, vh: viewport.height, margin: defaultMargin })
    .catch(() => null);

  if (!detected || detected.top >= detected.bottom - 40) {
    return {
      top: fallbackSafeArea.top,
      bottom: fallbackSafeArea.bottom,
      mode: 'fallback',
      hasTopBar: true,
      hasBottomBar: true,
    };
  }

  return { ...detected, mode: 'dynamic' };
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
      const bottom = Math.min(maxY, Math.round(box.y + box.height));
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
