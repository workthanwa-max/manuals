import path from 'node:path';
import { computeAnnotationLayout } from './annotation-layout.mjs';
import { escapeHtml, toBase64DataUri } from './font-assets.mjs';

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
  const rx = Math.round(8 * scale);
  const strokeW = (2.6 * scale).toFixed(1);
  const badgeR = Math.round(14 * scale);
  const badgeStroke = (2.4 * scale).toFixed(1);
  const badgeFontSize = Math.round(18 * scale);
  const badgeTextDy = Math.round(5.5 * scale);
  const edgeMargin = Math.round(18 * scale);

  const layoutBoxes = computeAnnotationLayout(boxes, viewport, {
    scale,
    badgeR,
    edgeMargin,
    basePad: options.annotationPad,
  });

  const svgShapes = layoutBoxes
    .map(
      ({ step, x, y, w, h, cx, cy }) => `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ry="${rx}"
              fill="rgba(220,38,38,0.06)" stroke="#DC2626" stroke-width="${strokeW}" />
        <circle cx="${cx}" cy="${cy}" r="${badgeR}" fill="#DC2626" stroke="#FFFFFF" stroke-width="${badgeStroke}" />
        <text x="${cx}" y="${cy + badgeTextDy}" text-anchor="middle" fill="#FFFFFF"
              font-family="${escapeHtml(fontFamily)}, sans-serif" font-size="${badgeFontSize}" font-weight="700">${step}</text>
      `
    )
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

  const showAnnotationLegend = Boolean(screen.showAnnotationLegend ?? options.showAnnotationLegend ?? false);
  const boxCalloutNote = showAnnotationLegend && boxes.length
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
