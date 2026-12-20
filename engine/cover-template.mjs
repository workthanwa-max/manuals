import { escapeHtml, fontFaceCss } from './font-assets.mjs';
import { getPageDimensions, resolveStyleProfile } from './style-profile.mjs';

function scalePt(pt, factor) {
  return `${Number((pt * factor).toFixed(1))}pt`;
}

const ROLE_PREFIX_RE = /^(?:บทบาท|ตำแหน่ง|กลุ่มผู้ใช้งาน|role)\s*[:：]\s*/i;
const TH_ROLE_LEAD_RE = /^(?:สำหรับ|ฉบับ)\s*/;
const EN_ROLE_LEAD_RE = /^for\s+/i;

/**
 * Resolves cover title, integrated role line (rendered inside <h1>), and subtitle
 * without duplicating the role name across title/role/subtitle.
 */
export function resolveCoverHeadingParts(meta = {}, lang = 'th') {
  const isEn = String(lang || 'th').toLowerCase() === 'en';
  const title = String(meta.coverTitle || '').trim();
  const rawSubtitle = String(meta.coverSubtitle || '').trim();
  const rawRole = String(meta.roleLabel || meta.roleName || meta.roleBadge || '').trim();

  const cleanedRole = rawRole.replace(ROLE_PREFIX_RE, '').trim();
  const coreRole = cleanedRole
    .replace(isEn ? EN_ROLE_LEAD_RE : TH_ROLE_LEAD_RE, '')
    .trim();

  const titleLower = title.toLowerCase();
  const roleAlreadyInTitle =
    Boolean(cleanedRole) &&
    (titleLower.includes(cleanedRole.toLowerCase()) ||
      (coreRole.length >= 2 && titleLower.includes(coreRole.toLowerCase())));

  let roleLine = '';
  if (cleanedRole && !roleAlreadyInTitle) {
    if (isEn) {
      roleLine = EN_ROLE_LEAD_RE.test(cleanedRole) ? cleanedRole : `For ${cleanedRole}`;
    } else if (TH_ROLE_LEAD_RE.test(cleanedRole)) {
      roleLine = cleanedRole;
    } else {
      roleLine = /^[A-Za-z0-9]/.test(cleanedRole) ? `สำหรับ ${cleanedRole}` : `สำหรับ${cleanedRole}`;
    }
  }

  let subtitle = rawSubtitle;
  if (subtitle && coreRole) {
    const subCleaned = subtitle.replace(ROLE_PREFIX_RE, '').trim();
    const subLower = subCleaned.toLowerCase();
    const coreLower = coreRole.toLowerCase();
    const subLeadsWithRole = isEn ? EN_ROLE_LEAD_RE.test(subCleaned) : TH_ROLE_LEAD_RE.test(subCleaned);
    const subMentionsRole = subLower === coreLower || (subLeadsWithRole && subLower.includes(coreLower));

    if (subMentionsRole) {
      if (roleLine) {
        roleLine = subCleaned;
      }
      subtitle = '';
    }
  }

  return { title, roleLine, subtitle };
}

/**
 * Builds a full-bleed Cover Page HTML supporting multiple publication archetypes:
 * - `editorial-split`: Left brand color sidebar + right clean editorial showcase (GuideBook style)
 * - `minimal-band`: Full-bleed top brand band + clean white editorial canvas
 * - `classic-formal`: Traditional formal A4 cover (backward-compatible default for legacy specs)
 */
export function buildCoverHtml(fonts, assets, meta, theme, brand = {}, options = {}) {
  const profile = resolveStyleProfile(options.styleProfile, { defaultPreset: 'classic-formal' });
  const pageDims = getPageDimensions(profile.page.format);
  const s = pageDims.fontScale;

  const fontFamily = options.fontFamily || 'TH Sarabun New';
  const lang = options.lang || 'th';
  const brandName = brand.name || meta.brandName || 'Application';
  const brandTagline = brand.tagline || '';
  const eyebrow = brand.eyebrow || meta.eyebrow || 'USER MANUAL & STANDARD OPERATING GUIDE';
  const productionUrl = brand.productionUrl || meta.productionUrl || '';
  const urlCaption = brand.urlCaption || (lang === 'en' ? 'Production URL:' : 'เว็บไซต์ระบบจริง (Production URL):');
  const versionLabel = meta.versionLabel || (lang === 'en' ? 'Version:' : 'เวอร์ชันเอกสาร:');
  const versionText = meta.version || meta.versionCode || 'v1.0';
  const dateLabel = meta.dateLabel || (lang === 'en' ? 'Published:' : 'วันที่จัดทำ:');
  const dateText =
    meta.date ||
    meta.publishedDate ||
    new Date().toLocaleDateString(lang === 'en' ? 'en-US' : 'th-TH', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  const logoUri = assets?.logoPng || assets?.logoSvg || null;
  const heroUri = meta.heroImageDataUri || assets?.heroImage || null;
  const variant = profile.cover.variant;
  const heading = resolveCoverHeadingParts(meta, lang);

  if (variant === 'editorial-split') {
    const sidebarPct = Math.round(profile.cover.sidebarRatio * 100);
    const accentRuleColor = profile.cover.accentBarColor || theme.accent || '#FACC15';
    const highlights = Array.isArray(meta.coverHighlights) ? meta.coverHighlights.slice(0, 3) : [];
    const docCode = meta.docCode || '';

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
    background: #FFFFFF; color: #0F172A;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    overflow: hidden;
  }
  .cover-wrap {
    width: 100%; height: 100%;
    display: flex; flex-direction: row;
    background: #FFFFFF;
  }
  .cover-sidebar {
    width: ${sidebarPct}%;
    height: 100%;
    background: linear-gradient(175deg, ${theme.primary} 0%, ${theme.primary} 78%, #0F172A 150%);
    color: #FFFFFF;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: ${Math.round(18 * s)}mm ${Math.round(12 * s)}mm ${Math.round(16 * s)}mm ${Math.round(12 * s)}mm;
    position: relative;
  }
  .sidebar-top {
    display: flex; flex-direction: column; gap: 10px;
  }
  .sidebar-brand-row {
    display: flex; align-items: center; gap: 10px;
  }
  .sidebar-brand-row img {
    width: ${Math.round(42 * s)}px; height: ${Math.round(42 * s)}px;
    border-radius: 8px; background: #FFFFFF; padding: 5px;
    flex-shrink: 0; object-fit: contain;
  }
  .sidebar-brand-name {
    font-size: ${scalePt(19, s)}; font-weight: 700; color: #FFFFFF; line-height: 1.15;
  }
  .sidebar-accent-bar {
    width: 100%; height: 3.5px; background: ${accentRuleColor};
    margin-top: 6px;
  }
  .sidebar-hero {
    margin: auto 0;
    padding: 12px 0;
  }
  .sidebar-eyebrow {
    font-size: ${scalePt(12.5, s)}; font-weight: 700;
    letter-spacing: 0.06em; text-transform: uppercase;
    color: rgba(255, 255, 255, 0.82);
    margin: 0 0 10px 0;
  }
  .cover-title {
    font-size: ${scalePt(33, s)}; font-weight: 700; color: #FFFFFF;
    line-height: 1.14; margin: 0 0 12px 0;
  }
  .cover-title-main { display: block; }
  .cover-title-role {
    display: block;
    margin-top: 6px;
    font-size: ${scalePt(22, s)}; font-weight: 700;
    color: rgba(255, 255, 255, 0.96);
    line-height: 1.24;
  }
  .cover-subtitle {
    font-size: ${scalePt(17.5, s)}; font-weight: 400; color: rgba(255, 255, 255, 0.86);
    line-height: 1.35; margin: 0;
  }
  .sidebar-footer {
    border-top: 1px solid rgba(255, 255, 255, 0.28);
    padding-top: 10px;
    font-size: ${scalePt(13.5, s)};
    color: rgba(255, 255, 255, 0.88);
    line-height: 1.4;
  }
  .sidebar-footer strong { color: #FFFFFF; }
  .cover-main {
    flex: 1; min-width: 0; height: 100%;
    background: linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 36%, #FFFFFF 100%);
    display: flex; flex-direction: column; justify-content: space-between;
    padding: ${Math.round(18 * s)}mm ${Math.round(16 * s)}mm ${Math.round(16 * s)}mm ${Math.round(15 * s)}mm;
  }
  .main-top {
    display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;
    border-bottom: 1px solid #E2E8F0;
    padding-bottom: 12px;
  }
  .main-brand-tag {
    font-size: ${scalePt(15.5, s)}; color: #334155; line-height: 1.35;
    flex: 1; min-width: 0;
  }
  .main-center {
    margin: auto 0;
    display: flex; flex-direction: column; gap: 16px;
  }
  .cover-desc {
    font-size: ${scalePt(17.5, s)}; color: #1E293B; line-height: 1.52;
    margin: 0;
  }
  .hero-showcase {
    border: 1px solid #CBD5E1;
    border-radius: 8px;
    overflow: hidden;
    background: #FFFFFF;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
  }
  .hero-showcase-bar {
    height: 18px; background: #F1F5F9; border-bottom: 1px solid #E2E8F0;
    display: flex; align-items: center; gap: 5px; padding: 0 8px;
  }
  .hero-showcase-bar i {
    display: inline-block; width: 6px; height: 6px; border-radius: 999px; background: #94A3B8;
  }
  .hero-showcase img {
    display: block; width: 100%; max-height: ${Math.round(110 * s)}mm;
    object-fit: cover; object-position: top;
  }
  .editorial-highlights {
    display: flex; flex-direction: column; gap: 10px;
    margin-top: 4px;
  }
  .eh-item {
    display: flex; align-items: flex-start; gap: 10px;
    padding: 8px 0;
    border-bottom: 1px solid #E2E8F0;
  }
  .eh-item:last-child { border-bottom: none; }
  .eh-index {
    display: inline-flex; align-items: center; justify-content: center;
    width: ${Math.round(24 * s)}px; height: ${Math.round(24 * s)}px;
    border-radius: 4px; flex-shrink: 0;
    background: ${theme.primary}; color: #FFFFFF;
    font-size: ${scalePt(13.5, s)}; font-weight: 700; margin-top: 2px;
  }
  .eh-body strong {
    display: block; font-size: ${scalePt(16, s)}; color: #0F172A; line-height: 1.25;
  }
  .eh-body span {
    display: block; font-size: ${scalePt(14.5, s)}; color: #475569; line-height: 1.38;
  }
  .main-footer {
    border-top: 1.5px solid #CBD5E1;
    padding-top: 10px;
    display: flex; flex-direction: column; gap: 4px;
  }
  .cover-url-caption {
    font-size: ${scalePt(13.5, s)}; color: #64748B;
  }
  .cover-url {
    font-size: ${scalePt(15, s)}; font-weight: 700; color: ${theme.primary};
    overflow-wrap: break-word;
  }
  .cover-meta-right {
    font-size: ${scalePt(13.5, s)}; color: #475569;
  }
</style>
</head>
<body>
  <div class="cover-wrap">
    <aside class="cover-sidebar">
      <div class="sidebar-top">
        <div class="sidebar-brand-row">
          ${logoUri ? `<img src="${logoUri}" alt="${escapeHtml(brandName)}" />` : ''}
          <div class="sidebar-brand-name">${escapeHtml(brandName)}</div>
        </div>
        <div class="sidebar-accent-bar"></div>
      </div>

      <div class="sidebar-hero">
        <p class="sidebar-eyebrow">${escapeHtml(eyebrow)}</p>
        <h1 class="cover-title">
          <span class="cover-title-main">${escapeHtml(heading.title)}</span>
          ${heading.roleLine ? `<span class="cover-title-role">${escapeHtml(heading.roleLine)}</span>` : ''}
        </h1>
        ${heading.subtitle ? `<p class="cover-subtitle">${escapeHtml(heading.subtitle)}</p>` : ''}
      </div>

      <div class="sidebar-footer">
        ${docCode ? `<div><strong>${escapeHtml(docCode)}</strong></div>` : ''}
        <div><strong>${escapeHtml(versionLabel)}</strong> ${escapeHtml(versionText)}</div>
        <div><strong>${escapeHtml(dateLabel)}</strong> ${escapeHtml(dateText)}</div>
      </div>
    </aside>

    <main class="cover-main">
      <div class="main-top">
        <div class="main-brand-tag">${escapeHtml(brandTagline || brandName)}</div>
      </div>

      <div class="main-center">
        ${meta.coverDescription ? `<p class="cover-desc">${escapeHtml(meta.coverDescription)}</p>` : ''}

        ${
          heroUri && profile.cover.showHeroFrame
            ? `<div class="hero-showcase">
          <div class="hero-showcase-bar"><i></i><i></i><i></i></div>
          <img src="${heroUri}" alt="${escapeHtml(meta.coverTitle)}" />
        </div>`
            : ''
        }

        ${
          profile.cover.showHighlights && highlights.length > 0
            ? `<div class="editorial-highlights">
          ${highlights
            .map(
              (h, idx) => `
          <div class="eh-item">
            <span class="eh-index">0${idx + 1}</span>
            <div class="eh-body">
              <strong>${escapeHtml(h.title)}</strong>
              <span>${escapeHtml(h.text)}</span>
            </div>
          </div>`
            )
            .join('')}
        </div>`
            : ''
        }
      </div>

      <div class="main-footer">
        <div>
          ${
            productionUrl
              ? `<div class="cover-url-caption">${escapeHtml(urlCaption)}</div>
          <div class="cover-url">${escapeHtml(productionUrl)}</div>`
              : ''
          }
        </div>
        ${meta.targetAudience ? `<div class="cover-meta-right">${escapeHtml(meta.targetAudience)}</div>` : ''}
      </div>
    </main>
  </div>
</body>
</html>`;
  }

  if (variant === 'minimal-band') {
    const accentRuleColor = profile.cover.accentBarColor || theme.accent || '#FACC15';
    const highlights = Array.isArray(meta.coverHighlights) ? meta.coverHighlights.slice(0, 3) : [];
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
    background: #FFFFFF; color: #0F172A;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    overflow: hidden;
  }
  .cover-wrap {
    width: 100%; height: 100%;
    display: flex; flex-direction: column; justify-content: space-between;
  }
  .band-header {
    background: ${theme.primary}; color: #FFFFFF;
    padding: ${Math.round(18 * s)}mm ${Math.round(20 * s)}mm ${Math.round(14 * s)}mm ${Math.round(20 * s)}mm;
    border-bottom: 4px solid ${accentRuleColor};
    display: flex; justify-content: space-between; align-items: center; gap: 14px;
  }
  .brand-lockup { display: flex; align-items: center; gap: 12px; }
  .brand-lockup img {
    width: 48px; height: 48px; border-radius: 8px; background: #FFFFFF; padding: 5px;
  }
  .brand-name { font-size: ${scalePt(22, s)}; font-weight: 700; color: #FFFFFF; }
  .brand-tag { font-size: ${scalePt(14.5, s)}; color: rgba(255,255,255,0.88); }
  .band-body {
    flex: 1; padding: ${Math.round(22 * s)}mm ${Math.round(20 * s)}mm;
    display: flex; flex-direction: column; justify-content: center;
  }
  .eyebrow { font-size: ${scalePt(15, s)}; font-weight: 700; color: ${theme.primary}; margin: 0 0 8px 0; }
  .cover-title { font-size: ${scalePt(34, s)}; font-weight: 700; color: #0F172A; line-height: 1.15; margin: 0 0 12px 0; }
  .cover-title-main { display: block; }
  .cover-title-role {
    display: block; margin-top: 6px;
    font-size: ${scalePt(24, s)}; font-weight: 700; color: ${theme.primary}; line-height: 1.24;
  }
  .cover-subtitle { font-size: ${scalePt(18.5, s)}; font-weight: 400; color: #334155; margin: 0 0 16px 0; }
  .cover-desc { font-size: ${scalePt(17, s)}; color: #334155; line-height: 1.5; margin: 0 0 22px 0; }
  .highlight-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .h-card { border-top: 3px solid ${theme.primary}; padding: 10px 4px; }
  .h-card strong { display: block; font-size: ${scalePt(15.5, s)}; color: #0F172A; margin-bottom: 3px; }
  .h-card span { display: block; font-size: ${scalePt(14, s)}; color: #475569; line-height: 1.38; }
  .band-footer {
    background: #F8FAFC; border-top: 1px solid #CBD5E1;
    padding: ${Math.round(12 * s)}mm ${Math.round(20 * s)}mm;
    display: flex; justify-content: space-between; align-items: flex-end;
    font-size: ${scalePt(14.5, s)}; color: #334155;
  }
  .cover-url { font-size: ${scalePt(15.5, s)}; font-weight: 700; color: ${theme.primary}; }
  .cover-meta { text-align: right; color: #475569; }
</style>
</head>
<body>
  <div class="cover-wrap">
    <div class="band-header">
      <div class="brand-lockup">
        ${logoUri ? `<img src="${logoUri}" alt="${escapeHtml(brandName)}" />` : ''}
        <div>
          <div class="brand-name">${escapeHtml(brandName)}</div>
          ${brandTagline ? `<div class="brand-tag">${escapeHtml(brandTagline)}</div>` : ''}
        </div>
      </div>
    </div>
    <div class="band-body">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <h1 class="cover-title">
        <span class="cover-title-main">${escapeHtml(heading.title)}</span>
        ${heading.roleLine ? `<span class="cover-title-role">${escapeHtml(heading.roleLine)}</span>` : ''}
      </h1>
      ${heading.subtitle ? `<p class="cover-subtitle">${escapeHtml(heading.subtitle)}</p>` : ''}
      ${meta.coverDescription ? `<p class="cover-desc">${escapeHtml(meta.coverDescription)}</p>` : ''}
      ${
        profile.cover.showHighlights && highlights.length > 0
          ? `<div class="highlight-cards">
        ${highlights.map((h) => `<div class="h-card"><strong>${escapeHtml(h.title)}</strong><span>${escapeHtml(h.text)}</span></div>`).join('')}
      </div>`
          : ''
      }
    </div>
    <div class="band-footer">
      <div>${productionUrl ? `<div>${escapeHtml(urlCaption)}</div><div class="cover-url">${escapeHtml(productionUrl)}</div>` : ''}</div>
      <div class="cover-meta">
        <div><strong>${escapeHtml(versionLabel)}</strong> ${escapeHtml(versionText)}</div>
        <div><strong>${escapeHtml(dateLabel)}</strong> ${escapeHtml(dateText)}</div>
      </div>
    </div>
  </div>
</body>
</html>`;
  }

  // Default: `classic-formal` (100% backward compatible)
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="UTF-8" />
<style>
  ${fontFaceCss(fonts, fontFamily)}
  @page { size: ${pageDims.cssSize}; margin: 0; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; width: ${pageDims.widthMm}mm; height: ${pageDims.heightMm}mm;
    font-family: '${fontFamily}', sans-serif;
    background: #FFFFFF; color: #0F172A;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    overflow: hidden;
  }
  .cover-wrap {
    width: 100%; height: 100%;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: ${Math.round(22 * s)}mm ${Math.round(22 * s)}mm ${Math.round(18 * s)}mm ${Math.round(22 * s)}mm;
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
  .brand-name { font-size: ${scalePt(22, s)}; font-weight: 700; color: ${theme.primary}; line-height: 1.1; }
  .brand-tag { font-size: ${scalePt(15, s)}; color: #475569; margin-top: 2px; }
  .hero-block {
    margin: ${Math.round(18 * s)}mm 0 auto 0;
  }
  .eyebrow {
    font-size: ${scalePt(17, s)}; font-weight: 700; color: ${theme.accent || theme.primary};
    margin: 0 0 8px 0;
  }
  .cover-title {
    font-size: ${scalePt(32, s)}; font-weight: 700; color: #0F172A;
    line-height: 1.18; margin: 0 0 12px 0;
  }
  .cover-title-main { display: block; }
  .cover-title-role {
    display: block; margin-top: 6px;
    font-size: ${scalePt(23, s)}; font-weight: 700; color: ${theme.primary};
    line-height: 1.25;
  }
  .cover-subtitle {
    font-size: ${scalePt(18.5, s)}; font-weight: 400; color: #334155;
    line-height: 1.35; margin: 0 0 16px 0;
  }
  .cover-desc {
    font-size: ${scalePt(17, s)}; color: #334155; line-height: 1.5;
    max-width: ${Math.round(150 * s)}mm; margin: 0 0 22px 0;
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
  .h-card strong { display: block; font-size: ${scalePt(16, s)}; color: ${theme.primary}; margin-bottom: 2px; }
  .h-card span { font-size: ${scalePt(14.5, s)}; color: #475569; line-height: 1.35; display: block; }
  .cover-footer {
    border-top: 1.5px solid ${theme.border};
    padding-top: 14px;
    display: flex; justify-content: space-between; align-items: flex-end;
    font-size: ${scalePt(15, s)}; color: #334155;
  }
  .cover-url {
    font-size: ${scalePt(16, s)}; font-weight: 700; color: ${theme.primary};
  }
  .cover-meta { text-align: right; font-size: ${scalePt(14.5, s)}; color: #475569; }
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
    </div>

    <div class="hero-block">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <h1 class="cover-title">
        <span class="cover-title-main">${escapeHtml(heading.title)}</span>
        ${heading.roleLine ? `<span class="cover-title-role">${escapeHtml(heading.roleLine)}</span>` : ''}
      </h1>
      ${heading.subtitle ? `<p class="cover-subtitle">${escapeHtml(heading.subtitle)}</p>` : ''}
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
