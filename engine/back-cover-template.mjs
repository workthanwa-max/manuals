import { escapeHtml, fontFaceCss } from './font-assets.mjs';
import { getPageDimensions, resolveStyleProfile } from './style-profile.mjs';

function scalePt(pt, factor) {
  return `${Number((pt * factor).toFixed(1))}pt`;
}

/**
 * Builds a publication-grade full-bleed Back Cover page (inspired by editorial guidebooks).
 */
export function buildBackCoverHtml(fonts, assets, meta, theme, brand = {}, options = {}) {
  const profile = resolveStyleProfile(options.styleProfile, { defaultPreset: 'editorial-guidebook' });
  const pageDims = getPageDimensions(profile.page.format);
  const s = pageDims.fontScale;

  const fontFamily = options.fontFamily || 'TH Sarabun New';
  const lang = options.lang || 'th';
  const brandName = brand.name || meta.brandName || 'Application';
  const brandTagline = brand.tagline || meta.coverSubtitle || '';
  const productionUrl = brand.productionUrl || meta.productionUrl || '';
  const docCode = meta.docCode || '';
  const versionText = meta.versionCode || meta.version || 'v1.0';
  const dateText = meta.publishedDate || meta.date || '';
  const contactLines = Array.isArray(options.contactLines) && options.contactLines.length > 0
    ? options.contactLines
    : (productionUrl ? [{ label: lang === 'en' ? 'Production URL' : 'เว็บไซต์ระบบจริง', value: productionUrl }] : []);
  const logoUri = assets?.logoPng || assets?.logoSvg || null;
  const accentBar = profile.cover.accentBarColor || theme.accent || '#FACC15';
  const publishedPrefix = lang === 'en' ? 'Published:' : 'จัดทำเมื่อ:';
  const supportHeading = lang === 'en' ? 'Support & Official Channels' : 'ติดต่อสอบถามเพิ่มเติมและช่องทางบริการ';

  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="UTF-8" />
<style>
  ${fontFaceCss(fonts, fontFamily)}
  @page { size: ${pageDims.cssSize}; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0;
    width: ${pageDims.widthMm}mm; height: ${pageDims.heightMm}mm;
    font-family: '${fontFamily}', sans-serif;
    background: ${theme.primary}; color: #FFFFFF;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    overflow: hidden;
  }
  .back-wrap {
    width: 100%; height: 100%;
    display: flex; flex-direction: column;
  }
  .back-top {
    height: 30%;
    background: ${theme.primary};
    position: relative;
  }
  .back-top-accent {
    position: absolute; bottom: 0; left: 0; right: 0;
    height: 4px; background: ${accentBar};
  }
  .back-center {
    background: #F8FAFC; color: #0F172A;
    padding: ${Math.round(18 * s)}mm ${Math.round(22 * s)}mm;
    text-align: center;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 10px;
  }
  .back-title {
    font-size: ${scalePt(26, s)}; font-weight: 700; color: #0F172A;
    margin: 0; line-height: 1.2;
  }
  .back-rule {
    width: 68%; height: 1px; background: #CBD5E1; margin: 4px 0;
  }
  .back-tagline {
    font-size: ${scalePt(16.5, s)}; color: ${theme.primary};
    font-weight: 700; margin: 0; line-height: 1.4;
    max-width: 85%;
  }
  .back-edition {
    font-size: ${scalePt(14.5, s)}; color: #475569; margin: 0;
  }
  .back-bottom {
    flex: 1;
    background: ${theme.primary}; color: #FFFFFF;
    padding: ${Math.round(14 * s)}mm ${Math.round(20 * s)}mm ${Math.round(14 * s)}mm ${Math.round(20 * s)}mm;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .contact-box {
    text-align: center;
    margin-top: ${Math.round(6 * s)}mm;
  }
  .contact-heading {
    font-size: ${scalePt(15.5, s)}; font-weight: 700;
    color: rgba(255, 255, 255, 0.92);
    margin: 0 0 8px 0;
  }
  .contact-row {
    font-size: ${scalePt(15, s)}; color: #FFFFFF; line-height: 1.5;
  }
  .contact-row strong { color: rgba(255, 255, 255, 0.85); font-weight: 700; }
  .back-footer {
    border-top: 1px solid rgba(255, 255, 255, 0.25);
    padding-top: 10px;
    display: flex; justify-content: space-between; align-items: flex-end; gap: 12px;
  }
  .back-brand-lockup {
    display: flex; align-items: center; gap: 10px;
  }
  .back-brand-lockup img {
    width: ${Math.round(34 * s)}px; height: ${Math.round(34 * s)}px;
    border-radius: 6px; background: #FFFFFF; padding: 4px; object-fit: contain;
  }
  .back-brand-name {
    font-size: ${scalePt(17, s)}; font-weight: 700; color: #FFFFFF;
  }
  .back-meta {
    text-align: right; font-size: ${scalePt(13, s)};
    color: rgba(255, 255, 255, 0.85); line-height: 1.38;
  }
</style>
</head>
<body>
  <div class="back-wrap">
    <div class="back-top">
      <div class="back-top-accent"></div>
    </div>

    <div class="back-center">
      <h2 class="back-title">${escapeHtml(meta.coverTitle || brandName)}</h2>
      <div class="back-rule"></div>
      ${brandTagline ? `<p class="back-tagline">${escapeHtml(brandTagline)}</p>` : ''}
      ${meta.roleBadge ? `<p class="back-edition">${escapeHtml(meta.roleBadge)}</p>` : ''}
    </div>

    <div class="back-bottom">
      <div class="contact-box">
        <p class="contact-heading">${escapeHtml(supportHeading)}</p>
        ${contactLines
          .slice(0, 4)
          .map(
            (c) =>
              `<div class="contact-row"><strong>${escapeHtml(c.label)}:</strong> ${escapeHtml(c.value)}</div>`
          )
          .join('\n')}
      </div>

      <div class="back-footer">
        <div class="back-brand-lockup">
          ${logoUri ? `<img src="${logoUri}" alt="${escapeHtml(brandName)}" />` : ''}
          <span class="back-brand-name">${escapeHtml(brandName)}</span>
        </div>
        <div class="back-meta">
          ${docCode ? `<div>${escapeHtml(docCode)} · ${escapeHtml(versionText)}</div>` : `<div>${escapeHtml(versionText)}</div>`}
          ${dateText ? `<div>${escapeHtml(publishedPrefix)} ${escapeHtml(dateText)}</div>` : ''}
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}
