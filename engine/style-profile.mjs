import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const PAGE_FORMATS = {
  A4: {
    format: 'A4',
    widthMm: 210,
    heightMm: 297,
    cssSize: 'A4 portrait',
    fontScale: 1,
    defaultMargins: {
      classic: { top: '22mm', right: '18mm', bottom: '21mm', left: '22mm' },
      editorial: { top: '16mm', right: '16mm', bottom: '24mm', left: '16mm' },
    },
  },
  A5: {
    format: 'A5',
    widthMm: 148,
    heightMm: 210,
    cssSize: 'A5 portrait',
    fontScale: 0.82,
    defaultMargins: {
      classic: { top: '16mm', right: '13mm', bottom: '16mm', left: '16mm' },
      editorial: { top: '12mm', right: '12mm', bottom: '20mm', left: '12mm' },
    },
  },
};

export const STYLE_PRESETS = {
  'classic-formal': {
    preset: 'classic-formal',
    colorMode: 'brand',
    page: {
      format: 'A4',
      margins: { top: '22mm', right: '18mm', bottom: '21mm', left: '22mm' },
    },
    cover: {
      variant: 'classic-formal',
      sidebarRatio: 0.38,
      accentBarColor: null,
      showHeroFrame: false,
      showHighlights: true,
    },
    chrome: {
      headerStyle: 'classic-rule',
      footerStyle: 'classic-rule',
      footerHeightMm: 12,
    },
    toc: {
      style: 'classic-dotted',
      showBulletSquare: false,
      showAccentStrip: false,
    },
    chapter: {
      openerStyle: 'classic-banner',
      enablePartDividers: false,
    },
    screen: {
      cardStyle: 'classic-boxed',
      columns: 1,
      annotationBadgeColor: 'red',
      showUrlBar: 'badge',
    },
    frontMatter: {
      mode: 'full-iso',
    },
    backCover: {
      enabled: false,
      variant: 'brand-bands',
    },
    referenceMeta: null,
  },

  'editorial-guidebook': {
    preset: 'editorial-guidebook',
    colorMode: 'brand',
    page: {
      format: 'A4',
      margins: { top: '16mm', right: '16mm', bottom: '24mm', left: '16mm' },
    },
    cover: {
      variant: 'editorial-split',
      sidebarRatio: 0.38,
      accentBarColor: '#FACC15',
      showHeroFrame: true,
      showHighlights: true,
    },
    chrome: {
      headerStyle: 'none',
      footerStyle: 'brand-band',
      footerHeightMm: 15,
    },
    toc: {
      style: 'editorial-ruled',
      showBulletSquare: true,
      showAccentStrip: true,
    },
    chapter: {
      openerStyle: 'editorial-lead',
      enablePartDividers: true,
    },
    screen: {
      cardStyle: 'editorial-clean',
      columns: 1,
      annotationBadgeColor: 'red',
      showUrlBar: 'subtle',
    },
    frontMatter: {
      mode: 'compact-colophon',
    },
    backCover: {
      enabled: true,
      variant: 'brand-bands',
    },
    referenceMeta: null,
  },
};

function normalizeEnum(val, allowed, fallback) {
  if (typeof val !== 'string') return fallback;
  const clean = val.trim();
  return allowed.includes(clean) ? clean : fallback;
}

function normalizePageFormat(val, fallback = 'A4') {
  if (typeof val !== 'string') return fallback;
  const upper = val.trim().toUpperCase();
  return PAGE_FORMATS[upper] ? upper : fallback;
}

function clonePreset(name) {
  const base = STYLE_PRESETS[name] || STYLE_PRESETS['classic-formal'];
  return JSON.parse(JSON.stringify(base));
}

export function getPageDimensions(format = 'A4') {
  const key = normalizePageFormat(format, 'A4');
  return PAGE_FORMATS[key];
}

/**
 * Resolves a StyleProfile from a preset string, partial config object, or undefined.
 * Always produces a complete, validated StyleProfile object with safe defaults.
 */
export function resolveStyleProfile(input, { defaultPreset = 'classic-formal' } = {}) {
  const fallbackPreset = STYLE_PRESETS[defaultPreset] ? defaultPreset : 'classic-formal';

  if (!input) {
    return clonePreset(fallbackPreset);
  }

  if (typeof input === 'string') {
    const key = input.trim().toLowerCase();
    return clonePreset(STYLE_PRESETS[key] ? key : fallbackPreset);
  }

  if (typeof input !== 'object') {
    return clonePreset(fallbackPreset);
  }

  const rawPreset = typeof input.preset === 'string' ? input.preset.trim().toLowerCase() : '';
  const baseKey = STYLE_PRESETS[rawPreset] ? rawPreset : fallbackPreset;
  const base = clonePreset(baseKey);

  const pageFormat = normalizePageFormat(input.page?.format ?? input.pageFormat ?? input.pageSize, base.page.format);
  const pageDims = getPageDimensions(pageFormat);
  const footerStyle = normalizeEnum(
    input.chrome?.footerStyle,
    ['brand-band', 'classic-rule'],
    base.chrome.footerStyle
  );
  const marginSetKey = footerStyle === 'brand-band' ? 'editorial' : 'classic';
  const defaultMargins = pageDims.defaultMargins[marginSetKey];

  const userMargins = input.page?.margins && typeof input.page.margins === 'object' ? input.page.margins : {};
  const margins = {
    top: typeof userMargins.top === 'string' && userMargins.top.trim() ? userMargins.top.trim() : defaultMargins.top,
    right: typeof userMargins.right === 'string' && userMargins.right.trim() ? userMargins.right.trim() : defaultMargins.right,
    bottom: typeof userMargins.bottom === 'string' && userMargins.bottom.trim() ? userMargins.bottom.trim() : defaultMargins.bottom,
    left: typeof userMargins.left === 'string' && userMargins.left.trim() ? userMargins.left.trim() : defaultMargins.left,
  };

  const sidebarRatioNum = Number(input.cover?.sidebarRatio);
  const sidebarRatio =
    Number.isFinite(sidebarRatioNum) && sidebarRatioNum >= 0.25 && sidebarRatioNum <= 0.5
      ? sidebarRatioNum
      : base.cover.sidebarRatio;

  const footerHeightNum = Number(input.chrome?.footerHeightMm);
  const footerHeightMm =
    Number.isFinite(footerHeightNum) && footerHeightNum >= 10 && footerHeightNum <= 24
      ? footerHeightNum
      : pageFormat === 'A5' && footerStyle === 'brand-band'
        ? 13
        : base.chrome.footerHeightMm;

  const columnsNum = Number(input.screen?.columns);

  return {
    preset: rawPreset === 'custom' ? 'custom' : baseKey,
    colorMode: normalizeEnum(input.colorMode, ['brand', 'reference'], base.colorMode),
    page: {
      format: pageFormat,
      margins,
    },
    cover: {
      variant: normalizeEnum(
        input.cover?.variant,
        ['editorial-split', 'classic-formal', 'minimal-band'],
        base.cover.variant
      ),
      sidebarRatio,
      accentBarColor:
        typeof input.cover?.accentBarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.cover.accentBarColor.trim())
          ? input.cover.accentBarColor.trim()
          : input.cover?.accentBarColor === null
            ? null
            : base.cover.accentBarColor,
      showHeroFrame:
        typeof input.cover?.showHeroFrame === 'boolean' ? input.cover.showHeroFrame : base.cover.showHeroFrame,
      showHighlights:
        typeof input.cover?.showHighlights === 'boolean' ? input.cover.showHighlights : base.cover.showHighlights,
    },
    chrome: {
      headerStyle: normalizeEnum(input.chrome?.headerStyle, ['none', 'classic-rule'], base.chrome.headerStyle),
      footerStyle,
      footerHeightMm,
    },
    toc: {
      style: normalizeEnum(input.toc?.style, ['editorial-ruled', 'classic-dotted'], base.toc.style),
      showBulletSquare:
        typeof input.toc?.showBulletSquare === 'boolean' ? input.toc.showBulletSquare : base.toc.showBulletSquare,
      showAccentStrip:
        typeof input.toc?.showAccentStrip === 'boolean' ? input.toc.showAccentStrip : base.toc.showAccentStrip,
    },
    chapter: {
      openerStyle: normalizeEnum(
        input.chapter?.openerStyle,
        ['editorial-lead', 'classic-banner'],
        base.chapter.openerStyle
      ),
      enablePartDividers:
        typeof input.chapter?.enablePartDividers === 'boolean'
          ? input.chapter.enablePartDividers
          : base.chapter.enablePartDividers,
    },
    screen: {
      cardStyle: normalizeEnum(
        input.screen?.cardStyle,
        ['editorial-clean', 'classic-boxed'],
        base.screen.cardStyle
      ),
      columns: columnsNum === 2 ? 2 : 1,
      annotationBadgeColor: normalizeEnum(
        input.screen?.annotationBadgeColor,
        ['red', 'theme'],
        base.screen.annotationBadgeColor
      ),
      showUrlBar: normalizeEnum(input.screen?.showUrlBar, ['subtle', 'badge', 'inline', 'none'], base.screen.showUrlBar),
    },
    frontMatter: {
      mode: normalizeEnum(
        input.frontMatter?.mode,
        ['compact-colophon', 'full-iso'],
        base.frontMatter.mode
      ),
    },
    backCover: {
      enabled: typeof input.backCover?.enabled === 'boolean' ? input.backCover.enabled : base.backCover.enabled,
      variant: normalizeEnum(input.backCover?.variant, ['brand-bands', 'minimal-clean'], base.backCover.variant),
    },
    referenceMeta:
      input.referenceMeta && typeof input.referenceMeta === 'object' ? { ...input.referenceMeta } : null,
  };
}

/**
 * Loads and resolves a `style-profile.json` file if it exists; otherwise returns null.
 */
export async function loadStyleProfileFile(filePath, options = {}) {
  if (!filePath) return null;
  const resolved = path.resolve(filePath);
  if (!existsSync(resolved)) return null;
  const raw = JSON.parse(await readFile(resolved, 'utf8'));
  return resolveStyleProfile(raw, options);
}
