import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function toBase64DataUri(filePath, mime) {
  const buf = readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

/**
 * Loads embedded font Data URIs and optional brand logo Data URIs.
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

  const regularPath = resolveFont(fontFiles.regular, ['THSarabunNew.ttf', 'Sarabun-Regular.ttf']);
  const boldPath = resolveFont(fontFiles.bold, ['THSarabunNew Bold.ttf', 'Sarabun-Bold.ttf']);
  const italicPath = resolveFont(fontFiles.italic, ['THSarabunNew Italic.ttf', 'Sarabun-Italic.ttf']);
  const boldItalicPath = resolveFont(fontFiles.boldItalic, ['THSarabunNew BoldItalic.ttf', 'Sarabun-BoldItalic.ttf']);

  const fonts = {
    regular: regularPath && existsSync(regularPath) ? toBase64DataUri(regularPath, 'font/ttf') : null,
    bold: boldPath && existsSync(boldPath) ? toBase64DataUri(boldPath, 'font/ttf') : null,
    italic: italicPath && existsSync(italicPath) ? toBase64DataUri(italicPath, 'font/ttf') : null,
    boldItalic: boldItalicPath && existsSync(boldItalicPath) ? toBase64DataUri(boldItalicPath, 'font/ttf') : null,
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

export function fontFaceCss(fonts = {}, fontFamily = 'TH Sarabun New') {
  const rules = [];
  if (fonts.regular) {
    rules.push(`@font-face {
      font-family: '${fontFamily}';
      src: url('${fonts.regular}') format('truetype');
      font-weight: 400;
      font-style: normal;
    }`);
  }
  if (fonts.bold) {
    rules.push(`@font-face {
      font-family: '${fontFamily}';
      src: url('${fonts.bold}') format('truetype');
      font-weight: 700;
      font-style: normal;
    }`);
  }
  if (fonts.italic) {
    rules.push(`@font-face {
      font-family: '${fontFamily}';
      src: url('${fonts.italic}') format('truetype');
      font-weight: 400;
      font-style: italic;
    }`);
  }
  if (fonts.boldItalic) {
    rules.push(`@font-face {
      font-family: '${fontFamily}';
      src: url('${fonts.boldItalic}') format('truetype');
      font-weight: 700;
      font-style: italic;
    }`);
  }
  return rules.join('\n    ');
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveScreenLayout(layoutMode, viewport) {
  if (layoutMode === 'desktop' || layoutMode === 'mobile') return layoutMode;
  return viewport.width > viewport.height ? 'desktop' : 'mobile';
}

/**
 * Renders an annotated screenshot + step-by-step instruction card.
 * Supports both Mobile Portrait (side-by-side) and Desktop Web (stacked browser frame).
 */
export function renderScreenBlock(screen, manifestMap, theme, options = {}) {
  const item = manifestMap.get(screen.captureFile);
  if (!item) {
    throw new Error(`Missing screenshot in manifest: ${screen.captureFile}`);
  }

  const capturesRoot = options.capturesRoot || process.cwd();
  const imgPath = path.isAbsolute(item.file) ? item.file : path.join(capturesRoot, item.file);
  const imgDataUri = toBase64DataUri(imgPath, 'image/png');

  const viewport = screen.viewport || options.viewport || { width: 390, height: 844 };
  const vw = viewport.width;
  const vh = viewport.height;
  const layout = resolveScreenLayout(screen.layout || options.layout || 'auto', viewport);
  const isDesktop = layout === 'desktop';

  const fontFamily = options.fontFamily || 'TH Sarabun New';
  const lang = options.lang || 'th';
  const defaultSuffix = lang === 'en'
    ? (isDesktop ? ' (Desktop Web)' : ' (Mobile)')
    : (isDesktop ? ' (ขนาดหน้าจอเว็บ)' : ' (ขนาดมือถือ)');
  const labels = {
    urlLabel: lang === 'en' ? 'Screen URL:' : 'URL หน้าจอ:',
    captionPrefix: lang === 'en' ? 'Figure: ' : 'ภาพประกอบ: ',
    captionSuffix: options.labels?.captionSuffix ?? defaultSuffix,
    tipLabel: lang === 'en' ? 'Tip:' : 'เคล็ดลับ:',
    warningLabel: lang === 'en' ? 'Warning:' : 'ข้อควรระวัง:',
    ...(options.labels || {}),
  };

  const boxes = Array.isArray(screen.overrideBoxes)
    ? screen.overrideBoxes
    : (item.boxes || []).slice(0, options.maxBoxes ?? 4);

  const scale = isDesktop ? Math.max(1, Math.min(2.2, vw / 480)) : 1;
  const pad = Math.round(3 * scale);
  const rx = Math.round(8 * scale);
  const strokeW = (2.6 * scale).toFixed(1);
  const badgeR = Math.round(14 * scale);
  const badgeStroke = (2.4 * scale).toFixed(1);
  const badgeFontSize = Math.round(18 * scale);
  const badgeTextDy = Math.round(5.5 * scale);
  const edgeMargin = Math.round(18 * scale);
  const minDist = Math.round(28 * scale);
  const shiftStep = Math.round(30 * scale);

  const placedBadges = [];
  const svgShapes = boxes
    .map((b, idx) => {
      const stepNum = idx + 1;
      const x = Math.max(4, Math.min(vw - 6, b.x - pad));
      const y = Math.max(4, Math.min(vh - 6, b.y - pad));
      const w = Math.max(Math.round(20 * scale), Math.min(vw - 4 - x, b.width + pad * 2));
      const h = Math.max(Math.round(20 * scale), Math.min(vh - 4 - y, b.height + pad * 2));

      let cx = x + w > vw - minDist ? x + Math.round(4 * scale) : x + w - Math.round(2 * scale);
      let cy = y < minDist ? y + h + Math.round(2 * scale) : y - Math.round(2 * scale);
      cx = Math.max(edgeMargin, Math.min(vw - edgeMargin, cx));
      cy = Math.max(edgeMargin, Math.min(vh - edgeMargin, cy));

      for (const prev of placedBadges) {
        if (Math.hypot(cx - prev.cx, cy - prev.cy) < minDist) {
          cy = Math.min(vh - edgeMargin, prev.cy + shiftStep);
        }
      }
      placedBadges.push({ cx, cy });

      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ry="${rx}"
              fill="rgba(220,38,38,0.06)" stroke="#DC2626" stroke-width="${strokeW}" />
        <circle cx="${cx}" cy="${cy}" r="${badgeR}" fill="#DC2626" stroke="#FFFFFF" stroke-width="${badgeStroke}" />
        <text x="${cx}" y="${cy + badgeTextDy}" text-anchor="middle" fill="#FFFFFF"
              font-family="${escapeHtml(fontFamily)}, sans-serif" font-size="${badgeFontSize}" font-weight="700">${stepNum}</text>
      `;
    })
    .join('\n');

  const stepsList = (screen.steps || [])
    .map(
      (s, i) => `
      <li class="step-item">
        <span class="step-badge">${i + 1}</span>
        <div class="step-body">
          <strong>${escapeHtml(s.title)}</strong>
          ${s.detail ? `<p>${escapeHtml(s.detail)}</p>` : ''}
        </div>
      </li>`
    )
    .join('\n');

  const boxCalloutNote = boxes.length
    ? `<div class="annotation-legend">${boxes
        .map((b, i) => `<span class="legend-chip"><b>${i + 1}</b> ${escapeHtml(b.label)}</span>`)
        .join('')}</div>`
    : '';

  const tipHtml = screen.tip
    ? `<div class="callout callout-tip"><strong>${escapeHtml(labels.tipLabel)}</strong> ${escapeHtml(screen.tip)}</div>`
    : '';
  const warnHtml = screen.warning
    ? `<div class="callout callout-warn"><strong>${escapeHtml(labels.warningLabel)}</strong> ${escapeHtml(screen.warning)}</div>`
    : '';

  if (isDesktop) {
    return `
      <article class="screen-block is-desktop" id="${escapeHtml(screen.id)}">
        <div class="screen-head">
          <h3 class="screen-title">${escapeHtml(screen.title)}</h3>
          <div class="url-bar"><span class="url-label">${escapeHtml(labels.urlLabel)}</span> <code>${escapeHtml(screen.displayUrl)}</code></div>
        </div>
        <div class="browser-col">
          <div class="browser-frame" style="border-color: ${theme.phoneBorder || '#94A3B8'};">
            <div class="browser-chrome">
              <span class="chrome-dots"><i></i><i></i><i></i></span>
              <span class="chrome-url">${escapeHtml(screen.displayUrl)}</span>
            </div>
            <div class="shot-wrap" style="aspect-ratio: ${vw} / ${vh};">
              <img src="${imgDataUri}" alt="${escapeHtml(screen.title)}" />
              <svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none" aria-hidden="true">
                ${svgShapes}
              </svg>
            </div>
          </div>
          <p class="phone-caption">${escapeHtml(labels.captionPrefix)}${escapeHtml(screen.caption || screen.title)}${escapeHtml(labels.captionSuffix)}</p>
        </div>
        <div class="steps-col is-desktop">
          <p class="screen-summary">${escapeHtml(screen.summary)}</p>
          ${boxCalloutNote}
          <ol class="steps-list is-desktop">
            ${stepsList}
          </ol>
          ${tipHtml}
          ${warnHtml}
        </div>
      </article>
    `;
  }

  return `
    <article class="screen-block" id="${escapeHtml(screen.id)}">
      <div class="screen-head">
        <h3 class="screen-title">${escapeHtml(screen.title)}</h3>
        <div class="url-bar"><span class="url-label">${escapeHtml(labels.urlLabel)}</span> <code>${escapeHtml(screen.displayUrl)}</code></div>
      </div>
      <div class="screen-grid">
        <div class="phone-col">
          <div class="phone-frame" style="border-color: ${theme.phoneBorder || '#94A3B8'};">
            <div class="shot-wrap" style="aspect-ratio: ${vw} / ${vh};">
              <img src="${imgDataUri}" alt="${escapeHtml(screen.title)}" />
              <svg viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none" aria-hidden="true">
                ${svgShapes}
              </svg>
            </div>
          </div>
          <p class="phone-caption">${escapeHtml(labels.captionPrefix)}${escapeHtml(screen.caption || screen.title)}${escapeHtml(labels.captionSuffix)}</p>
        </div>
        <div class="steps-col">
          <p class="screen-summary">${escapeHtml(screen.summary)}</p>
          ${boxCalloutNote}
          <ol class="steps-list">
            ${stepsList}
          </ol>
          ${tipHtml}
          ${warnHtml}
        </div>
      </div>
    </article>
  `;
}

export function buildDocumentCss(fonts, theme, options = {}) {
  const fontFamily = options.fontFamily || 'TH Sarabun New';
  const viewport = options.viewport || { width: 390, height: 844 };

  return `
    ${fontFaceCss(fonts, fontFamily)}

    @page {
      size: A4 portrait;
      margin: 22mm 18mm 21mm 22mm;
    }

    * {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      font-family: '${fontFamily}', sans-serif;
      font-size: 16pt;
      line-height: 1.48;
      color: #1E293B;
      background: #FFFFFF;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    h1, h2, h3, h4, .url-bar, .section-kicker {
      break-after: avoid;
      page-break-after: avoid;
    }

    .chapter-start,
    section:not(:first-child):has(> .chapter-banner):not(.no-page-break),
    body > :not(:first-child):has(> .chapter-banner):not(.no-page-break),
    body > .chapter-banner:not(:first-child):not(.no-page-break) {
      break-before: page;
      page-break-before: always;
    }

    .chapter-banner {
      border-bottom: 2px solid ${theme.primary};
      padding: 0 0 8px 0;
      margin-bottom: 16px;
      break-inside: avoid;
      page-break-inside: avoid;
      break-after: avoid;
      page-break-after: avoid;
    }

    .no-page-break > .chapter-banner,
    .chapter-banner.no-page-break {
      margin-top: 18px;
    }

    .chapter-kicker {
      font-size: 13.5pt;
      font-weight: 700;
      color: ${theme.primary};
      letter-spacing: 0.03em;
      margin: 0 0 3px 0;
    }

    h1.chapter-title {
      font-size: 21pt;
      font-weight: 700;
      color: #0F172A;
      margin: 0;
      line-height: 1.22;
    }

    h2.section-title {
      font-size: 18pt;
      font-weight: 700;
      color: ${theme.primary};
      margin: 16px 0 8px 0;
      padding-bottom: 4px;
      border-bottom: 1px solid #CBD5E1;
      line-height: 1.3;
    }

    h3.sub-title, h3.screen-title {
      font-size: 16pt;
      font-weight: 700;
      color: #0F172A;
      margin: 0 0 4px 0;
      line-height: 1.3;
    }

    p {
      margin: 0 0 8px 0;
    }

    ul.clean-list, ol.clean-list {
      margin: 4px 0 10px 0;
      padding-left: 22px;
    }
    ul.clean-list li, ol.clean-list li {
      margin-bottom: 4px;
    }

    /* Tables */
    table.doc-table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 14px 0;
      font-size: 15pt;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.doc-table.allow-break {
      break-inside: auto;
      page-break-inside: auto;
    }
    table.doc-table.url-table {
      font-size: 13.5pt;
      line-height: 1.28;
    }
    table.doc-table.url-table th,
    table.doc-table.url-table td {
      padding: 4px 8px;
    }
    table.doc-table thead {
      display: table-header-group;
    }
    table.doc-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.doc-table th {
      background: ${theme.primary};
      color: #FFFFFF;
      font-weight: 700;
      text-align: left;
      padding: 6px 10px;
      border: 1px solid ${theme.primary};
    }
    table.doc-table td {
      padding: 6px 10px;
      border: 1px solid #CBD5E1;
      vertical-align: top;
    }
    table.doc-table tr:nth-child(even) td {
      background: #F8FAFC;
    }
    code {
      font-family: 'DejaVu Sans Mono', monospace;
      font-size: 10pt;
      background: #F1F5F9;
      padding: 1px 5px;
      border-radius: 4px;
      color: #0F172A;
    }

    /* Callouts */
    .callout {
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 14.5pt;
      line-height: 1.42;
      margin-top: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
      border: 1px solid;
    }
    .callout-tip {
      background: ${theme.soft};
      border-color: ${theme.border};
      color: #0F172A;
    }
    .callout-warn {
      background: #FFFBEB;
      border-color: #FCD34D;
      color: #78350F;
    }
    .callout-pdpa {
      background: #F8FAFC;
      border-color: #CBD5E1;
      color: #334155;
    }

    /* Screen Block (Side-by-Side Phone + Steps, and Stacked Desktop Browser + Steps) */
    .screen-block {
      break-inside: avoid;
      page-break-inside: avoid;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 12px 14px;
      margin: 10px 0 14px 0;
      background: #FFFFFF;
    }
    .screen-head {
      margin-bottom: 10px;
      padding-bottom: 6px;
      border-bottom: 1px dashed #CBD5E1;
    }
    .url-bar {
      display: inline-block;
      font-size: 13.5pt;
      background: ${theme.soft};
      border: 1px solid ${theme.border};
      color: #0F172A;
      padding: 1px 9px;
      border-radius: 6px;
      line-height: 1.35;
    }
    .url-bar .url-label {
      font-weight: 700;
      color: ${theme.primary};
    }
    .url-bar code {
      font-family: 'DejaVu Sans Mono', monospace;
      font-size: 9.5pt;
      color: #0F172A;
    }
    .screen-grid {
      display: flex;
      gap: 22px;
      align-items: flex-start;
    }
    .phone-col {
      width: 39%;
      flex-shrink: 0;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 10px 10px 8px 10px;
    }
    .steps-col {
      width: calc(61% - 22px);
      min-width: 0;
      padding-left: 4px;
    }
    .browser-col {
      width: 100%;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 10px;
      padding: 8px 8px 6px 8px;
      margin-bottom: 10px;
    }
    .browser-frame {
      border-radius: 8px;
      border: 1.5px solid #CBD5E1;
      background: #FFFFFF;
      overflow: hidden;
    }
    .browser-chrome {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 10px;
      background: #F1F5F9;
      border-bottom: 1px solid #CBD5E1;
    }
    .chrome-dots {
      display: inline-flex;
      gap: 4px;
    }
    .chrome-dots i {
      display: inline-block;
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: #94A3B8;
    }
    .chrome-url {
      font-family: 'DejaVu Sans Mono', monospace;
      font-size: 8.5pt;
      color: #475569;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .steps-col.is-desktop {
      width: 100%;
      padding-left: 0;
    }
    ol.steps-list.is-desktop {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 14px;
    }
    .phone-frame {
      border-radius: 12px;
      border: 1.5px solid #CBD5E1;
      background: #FFFFFF;
      overflow: hidden;
    }
    .shot-wrap {
      position: relative;
      width: 100%;
      aspect-ratio: ${viewport.width} / ${viewport.height};
      background: #F8FAFC;
    }
    .shot-wrap img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: top;
    }
    .shot-wrap svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }
    .phone-caption {
      font-size: 13.5pt;
      color: #475569;
      text-align: center;
      margin: 7px 0 0 0;
      line-height: 1.3;
    }
    .screen-summary {
      font-size: 15.5pt;
      color: #334155;
      margin-bottom: 8px;
    }
    .annotation-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-bottom: 8px;
    }
    .legend-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 13.5pt;
      background: #FEF2F2;
      border: 1px solid #FECACA;
      color: #991B1B;
      border-radius: 6px;
      padding: 1px 7px;
      line-height: 1.3;
    }
    .legend-chip b {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      border-radius: 999px;
      background: #DC2626;
      color: #FFFFFF;
      font-size: 11pt;
    }
    ol.steps-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    li.step-item {
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }
    .step-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 21px;
      height: 21px;
      border-radius: 999px;
      background: ${theme.primary};
      color: #FFFFFF;
      font-size: 13pt;
      font-weight: 700;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .step-body {
      flex: 1;
      min-width: 0;
      font-size: 15.5pt;
      line-height: 1.4;
    }
    .step-body strong {
      display: block;
      color: #0F172A;
    }
    .step-body p {
      margin: 1px 0 0 0;
      color: #334155;
    }

    /* Ecosystem / Glossary / TOC / Cards */
    .toc-list {
      display: flex;
      flex-direction: column;
      gap: 2.5px;
      margin-top: 4px;
    }
    .toc-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      font-size: 15pt;
      line-height: 1.3;
    }
    .toc-row.is-chapter {
      font-weight: 700;
      color: #0F172A;
      margin-top: 3px;
    }
    .toc-row.is-section {
      padding-left: 16px;
      font-size: 14pt;
      color: #334155;
    }
    .toc-dots {
      flex: 1;
      border-bottom: 1px dotted #94A3B8;
      margin: 0 4px;
    }
    .toc-page {
      font-weight: 700;
      color: ${theme.primary};
      min-width: 22px;
      text-align: right;
    }

    .glossary-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin: 8px 0 14px 0;
    }
    .glossary-card {
      border: 1px solid #CBD5E1;
      border-radius: 10px;
      padding: 8px 12px;
      background: #F8FAFC;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .glossary-term {
      font-size: 16pt;
      font-weight: 700;
      color: ${theme.primary};
      margin: 0 0 2px 0;
    }
    .glossary-def {
      font-size: 14.5pt;
      color: #334155;
      margin: 0;
      line-height: 1.38;
    }

    .faq-item {
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 8px 12px;
      margin-bottom: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .faq-q {
      font-weight: 700;
      color: ${theme.primary};
      margin-bottom: 2px;
    }
  `;
}

export function buildCoverHtml(fonts, assets, meta, theme, brand = {}, options = {}) {
  const fontFamily = options.fontFamily || 'TH Sarabun New';
  const lang = options.lang || 'th';
  const brandName = brand.name || meta.brandName || 'Application';
  const brandTagline = brand.tagline || '';
  const eyebrow = brand.eyebrow || meta.eyebrow || 'USER MANUAL & STANDARD OPERATING GUIDE';
  const productionUrl = brand.productionUrl || meta.productionUrl || '';
  const urlCaption = brand.urlCaption || 'เว็บไซต์ระบบจริง (Production URL):';
  const versionLabel = meta.versionLabel || 'เวอร์ชันเอกสาร:';
  const versionText = meta.version || 'v1.0';
  const dateLabel = meta.dateLabel || 'วันที่จัดทำ:';
  const dateText = meta.date || new Date().toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' });
  const logoUri = assets?.logoPng || assets?.logoSvg || null;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="UTF-8" />
<style>
  ${fontFaceCss(fonts, fontFamily)}
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; width: 210mm; height: 297mm;
    font-family: '${fontFamily}', sans-serif;
    background: #FFFFFF; color: #0F172A;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    overflow: hidden;
  }
  .cover-wrap {
    width: 100%; height: 100%;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: 22mm 22mm 18mm 22mm;
    background: linear-gradient(165deg, ${theme.soft} 0%, #FFFFFF 48%, ${theme.soft} 100%);
    border-left: 12px solid ${theme.primary};
  }
  .top-brand {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    border-bottom: 1.5px solid ${theme.border};
    padding-bottom: 14px;
  }
  .brand-lockup { display: flex; align-items: center; gap: 14px; flex: 1; min-width: 0; }
  .brand-lockup img {
    width: 54px; height: 54px; border-radius: 10px; flex-shrink: 0;
    border: 1px solid ${theme.border}; background: #FFFFFF; padding: 6px;
  }
  .brand-name { font-size: 22pt; font-weight: 700; color: ${theme.primary}; line-height: 1.1; }
  .brand-tag { font-size: 15pt; color: #475569; margin-top: 2px; }
  .role-pill {
    display: inline-flex; align-items: center; justify-content: center;
    flex-shrink: 0; white-space: nowrap;
    padding: 4px 14px; border-radius: 4px;
    background: #FFFFFF; color: ${theme.primary};
    border: 1.5px solid ${theme.primary};
    font-size: 14.5pt; font-weight: 700; line-height: 1.25;
  }
  .hero-block {
    margin: 18mm 0 auto 0;
  }
  .eyebrow {
    font-size: 17pt; font-weight: 700; color: ${theme.accent || theme.primary};
    margin: 0 0 8px 0;
  }
  .cover-title {
    font-size: 32pt; font-weight: 700; color: #0F172A;
    line-height: 1.18; margin: 0 0 10px 0;
  }
  .cover-subtitle {
    font-size: 21pt; font-weight: 700; color: ${theme.primary};
    line-height: 1.3; margin: 0 0 16px 0;
  }
  .cover-desc {
    font-size: 17pt; color: #334155; line-height: 1.5;
    max-width: 150mm; margin: 0 0 22px 0;
  }
  .highlight-cards {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
    margin-top: 10px;
  }
  .h-card {
    background: #FFFFFF; border: 1px solid ${theme.border};
    border-radius: 10px; padding: 12px 14px;
  }
  .h-card::before {
    content: ''; display: block; width: 28px; height: 3.5px;
    border-radius: 999px; background: ${theme.primary}; margin-bottom: 6px;
  }
  .h-card strong { display: block; font-size: 16pt; color: ${theme.primary}; margin-bottom: 2px; }
  .h-card span { font-size: 14.5pt; color: #475569; line-height: 1.35; display: block; }
  .cover-footer {
    border-top: 1.5px solid ${theme.border};
    padding-top: 14px;
    display: flex; justify-content: space-between; align-items: flex-end;
    font-size: 15pt; color: #334155;
  }
  .cover-url {
    font-size: 16pt; font-weight: 700; color: ${theme.primary};
  }
  .cover-meta { text-align: right; font-size: 14.5pt; color: #475569; }
</style>
</head>
<body>
  <div class="cover-wrap">
    <div class="top-brand">
      <div class="brand-lockup">
        ${logoUri ? `<img src="${logoUri}" alt="${escapeHtml(brandName)}" />` : ''}
        <div>
          <div class="brand-name">${escapeHtml(brandName)}</div>
          ${brandTagline ? `<div class="brand-tag">${escapeHtml(brandTagline)}</div>` : ''}
        </div>
      </div>
      ${meta.roleBadge ? `<div class="role-pill">${escapeHtml(meta.roleBadge)}</div>` : ''}
    </div>

    <div class="hero-block">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <h1 class="cover-title">${escapeHtml(meta.coverTitle)}</h1>
      ${meta.coverSubtitle ? `<p class="cover-subtitle">${escapeHtml(meta.coverSubtitle)}</p>` : ''}
      ${meta.coverDescription ? `<p class="cover-desc">${escapeHtml(meta.coverDescription)}</p>` : ''}

      ${
        Array.isArray(meta.coverHighlights) && meta.coverHighlights.length > 0
          ? `<div class="highlight-cards">
        ${meta.coverHighlights
          .map(
            (h) => `
          <div class="h-card">
            <strong>${escapeHtml(h.title)}</strong>
            <span>${escapeHtml(h.text)}</span>
          </div>`
          )
          .join('')}
      </div>`
          : ''
      }
    </div>

    <div class="cover-footer">
      <div>
        ${productionUrl ? `<div>${escapeHtml(urlCaption)}</div><div class="cover-url">${escapeHtml(productionUrl)}</div>` : ''}
      </div>
      <div class="cover-meta">
        <div><strong>${escapeHtml(versionLabel)}</strong> ${escapeHtml(versionText)}</div>
        <div><strong>${escapeHtml(dateLabel)}</strong> ${escapeHtml(dateText)}</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}
