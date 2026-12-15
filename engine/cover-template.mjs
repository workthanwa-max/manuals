import { escapeHtml, fontFaceCss } from './font-assets.mjs';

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
