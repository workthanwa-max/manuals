import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const GOOGLE_SARABUN_SIZE_ADJUST = '74%';

export function isGoogleSarabunFontPath(filePath) {
  if (!filePath) return false;
  const base = path.basename(String(filePath)).toLowerCase();
  return base.startsWith('sarabun') && !base.startsWith('thsarabun');
}

function normalizeSizeAdjust(val) {
  if (val === false || val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) return `${val}%`;
  const trimmed = String(val).trim();
  return trimmed || null;
}

export function toBase64DataUri(filePath, mime) {
  const buf = readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Loads embedded font Data URIs and optional brand logo Data URIs.
 * Automatically attaches `size-adjust: 74%` metadata when Google Sarabun
 * (`Sarabun-*.ttf`) is resolved so 16pt layouts match TH Sarabun New metrics.
 */
export function loadEmbeddedAssets(assetConfig = {}) {
  const fontFiles = assetConfig.fonts || {};
  const fontsDir = assetConfig.fontsDir;

  const resolveFont = (explicitPath, candidateNames) => {
    if (explicitPath) return explicitPath;
    if (!fontsDir) return null;
    for (const name of candidateNames) {
      const full = path.join(fontsDir, name);
      if (existsSync(full)) return full;
    }
    return null;
  };

  const resolvedPaths = {
    regular: resolveFont(fontFiles.regular, ['THSarabunNew.ttf', 'Sarabun-Regular.ttf']),
    bold: resolveFont(fontFiles.bold, ['THSarabunNew Bold.ttf', 'Sarabun-Bold.ttf']),
    italic: resolveFont(fontFiles.italic, ['THSarabunNew Italic.ttf', 'Sarabun-Italic.ttf']),
    boldItalic: resolveFont(fontFiles.boldItalic, ['THSarabunNew BoldItalic.ttf', 'Sarabun-BoldItalic.ttf']),
  };

  const hasExplicitAdjust = Object.prototype.hasOwnProperty.call(assetConfig, 'fontSizeAdjust');
  const explicitAdjust = hasExplicitAdjust ? normalizeSizeAdjust(assetConfig.fontSizeAdjust) : undefined;

  const weightSizeAdjust = {};
  const files = {};
  let anyGoogleSarabun = false;
  for (const [weight, fp] of Object.entries(resolvedPaths)) {
    const exists = Boolean(fp && existsSync(fp));
    files[weight] = exists ? path.basename(fp) : null;
    const isGoogle = exists && isGoogleSarabunFontPath(fp);
    if (isGoogle) anyGoogleSarabun = true;
    weightSizeAdjust[weight] = hasExplicitAdjust
      ? explicitAdjust
      : (isGoogle ? GOOGLE_SARABUN_SIZE_ADJUST : null);
  }

  const fonts = {
    regular: resolvedPaths.regular && existsSync(resolvedPaths.regular) ? toBase64DataUri(resolvedPaths.regular, 'font/ttf') : null,
    bold: resolvedPaths.bold && existsSync(resolvedPaths.bold) ? toBase64DataUri(resolvedPaths.bold, 'font/ttf') : null,
    italic: resolvedPaths.italic && existsSync(resolvedPaths.italic) ? toBase64DataUri(resolvedPaths.italic, 'font/ttf') : null,
    boldItalic: resolvedPaths.boldItalic && existsSync(resolvedPaths.boldItalic) ? toBase64DataUri(resolvedPaths.boldItalic, 'font/ttf') : null,
    sizeAdjust: hasExplicitAdjust ? explicitAdjust : (anyGoogleSarabun ? GOOGLE_SARABUN_SIZE_ADJUST : null),
    weightSizeAdjust,
    isGoogleSarabun: anyGoogleSarabun,
    files,
  };

  return {
    fonts,
    logoSvg: assetConfig.logoSvgPath && existsSync(assetConfig.logoSvgPath)
      ? toBase64DataUri(assetConfig.logoSvgPath, 'image/svg+xml')
      : null,
    logoPng: assetConfig.logoPngPath && existsSync(assetConfig.logoPngPath)
      ? toBase64DataUri(assetConfig.logoPngPath, 'image/png')
      : null,
  };
}

export function fontFaceCss(fonts = {}, fontFamily = 'TH Sarabun New', options = {}) {
  const hasOptOverride = Object.prototype.hasOwnProperty.call(options, 'fontSizeAdjust');
  const optAdjust = hasOptOverride ? normalizeSizeAdjust(options.fontSizeAdjust) : undefined;
  const specs = [
    { key: 'regular', weight: 400, style: 'normal' },
    { key: 'bold', weight: 700, style: 'normal' },
    { key: 'italic', weight: 400, style: 'italic' },
    { key: 'boldItalic', weight: 700, style: 'italic' },
  ];

  const rules = [];
  for (const { key, weight, style } of specs) {
    if (!fonts[key]) continue;
    const sizeAdjust = hasOptOverride
      ? optAdjust
      : normalizeSizeAdjust(fonts.weightSizeAdjust?.[key] ?? fonts.sizeAdjust);
    const adjustLine = sizeAdjust ? `\n      size-adjust: ${sizeAdjust};` : '';
    rules.push(`@font-face {
      font-family: '${fontFamily}';
      src: url('${fonts[key]}') format('truetype');
      font-weight: ${weight};
      font-style: ${style};${adjustLine}
    }`);
  }
  return rules.join('\n    ');
}
