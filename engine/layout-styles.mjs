import {
  GOOGLE_SARABUN_SIZE_ADJUST,
  escapeHtml,
  fontFaceCss,
  isGoogleSarabunFontPath,
  loadEmbeddedAssets,
  toBase64DataUri,
} from './font-assets.mjs';
import { buildCoverHtml, resolveCoverHeadingParts } from './cover-template.mjs';
import { buildBackCoverHtml } from './back-cover-template.mjs';
import { renderEditorialFlow, renderScreenBlock } from './screen-block.mjs';
import { getPageDimensions, resolveStyleProfile } from './style-profile.mjs';

export {
  GOOGLE_SARABUN_SIZE_ADJUST,
  isGoogleSarabunFontPath,
  toBase64DataUri,
  loadEmbeddedAssets,
  fontFaceCss,
  escapeHtml,
  renderScreenBlock,
  renderEditorialFlow,
  buildCoverHtml,
  resolveCoverHeadingParts,
  buildBackCoverHtml,
};

function pt(size, scale) {
  return `${Number((size * scale).toFixed(1))}pt`;
}

export function buildDocumentCss(fonts, theme, options = {}) {
  const profile = resolveStyleProfile(options.styleProfile, { defaultPreset: 'classic-formal' });
  const pageDims = getPageDimensions(profile.page.format);
  const s = pageDims.fontScale;
  const margins = profile.page.margins;

  const fontFamily = options.fontFamily || 'TH Sarabun New';
  const viewport = options.viewport || { width: 390, height: 844 };
  const isEditorial = profile.chapter.openerStyle === 'editorial-lead' || profile.screen.cardStyle === 'editorial-clean';
  const stepBadgeColor =
    options.stepBadgeColor ||
    (profile.screen.annotationBadgeColor === 'theme' ? theme.primary : '#DC2626');

  return `
    ${fontFaceCss(fonts, fontFamily)}

    @page {
      size: ${pageDims.cssSize};
      margin: ${margins.top} ${margins.right} ${margins.bottom} ${margins.left};
    }

    * {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      font-family: '${fontFamily}', sans-serif;
      font-size: ${pt(16, s)};
      line-height: ${isEditorial ? '1.46' : '1.48'};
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
    body > .chapter-banner:not(:first-child):not(.no-page-break),
    .part-divider {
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

    /* Editorial Chapter Opener (inspired by GuideBook lead opener) */
    .chapter-banner.is-editorial {
      border-bottom: 1px solid #0F172A;
      padding: 4px 0 12px 0;
      margin-bottom: 18px;
    }
    .chapter-banner.is-editorial .chapter-kicker {
      font-size: ${pt(13, s)};
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: ${theme.accent || theme.primary};
      margin: 0 0 2px 0;
    }
    .chapter-banner.is-editorial h1.chapter-title {
      font-size: ${pt(25, s)};
      font-weight: 700;
      color: ${theme.primary};
      line-height: 1.18;
      margin: 0;
    }
    .chapter-banner.is-editorial .chapter-subtitle {
      font-size: ${pt(19, s)};
      font-weight: 400;
      color: #334155;
      margin: 2px 0 0 0;
      line-height: 1.25;
    }
    .chapter-banner.is-editorial .chapter-lead {
      font-size: ${pt(16.5, s)};
      color: #475569;
      line-height: 1.48;
      margin: 10px 0 0 0;
    }

    /* Full-Page Part Divider */
    .part-divider {
      min-height: ${Math.round(pageDims.heightMm * 0.62)}mm;
      display: flex;
      align-items: center;
      gap: ${Math.round(16 * s)}px;
      padding: 24px 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .part-divider-swatch {
      width: ${Math.round(36 * s)}mm;
      height: ${Math.round(24 * s)}mm;
      margin-left: -${margins.left};
      background: ${theme.accent || theme.primary};
      flex-shrink: 0;
    }
    .part-divider-kicker {
      font-size: ${pt(14, s)};
      font-weight: 700;
      color: #64748B;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin: 0 0 4px 0;
    }
    .part-divider-title {
      font-size: ${pt(34, s)};
      font-weight: 700;
      color: ${theme.primary};
      line-height: 1.12;
      margin: 0;
    }
    .part-divider-subtitle {
      font-size: ${pt(24, s)};
      font-weight: 400;
      color: #1E293B;
      line-height: 1.22;
      margin: 4px 0 0 0;
    }

    .no-page-break > .chapter-banner,
    .chapter-banner.no-page-break {
      margin-top: 18px;
    }

    .chapter-kicker {
      font-size: ${pt(13.5, s)};
      font-weight: 700;
      color: ${theme.primary};
      letter-spacing: 0.03em;
      margin: 0 0 3px 0;
    }

    h1.chapter-title {
      font-size: ${pt(21, s)};
      font-weight: 700;
      color: #0F172A;
      margin: 0;
      line-height: 1.22;
    }

    h2.section-title {
      font-size: ${pt(18, s)};
      font-weight: 700;
      color: ${theme.primary};
      margin: 16px 0 8px 0;
      padding-bottom: 4px;
      border-bottom: 1px solid #CBD5E1;
      line-height: 1.3;
    }

    h3.sub-title, h3.screen-title {
      font-size: ${pt(16.5, s)};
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
      font-size: ${pt(15, s)};
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.doc-table.allow-break {
      break-inside: auto;
      page-break-inside: auto;
    }
    table.doc-table.url-table {
      font-size: ${pt(13.5, s)};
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

    /* Comparison / Role Matrix Table (Editorial GuideBook style) */
    .comparison-matrix {
      margin: 12px 0 16px 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .comparison-matrix-title {
      font-size: ${pt(18, s)};
      font-weight: 700;
      color: ${theme.primary};
      margin: 0 0 2px 0;
    }
    .comparison-matrix-subtitle {
      font-size: ${pt(14.5, s)};
      color: #475569;
      margin: 0 0 8px 0;
    }
    table.matrix-table {
      width: 100%;
      border-collapse: collapse;
      font-size: ${pt(14.5, s)};
    }
    table.matrix-table th {
      color: #FFFFFF;
      font-weight: 700;
      padding: 7px 10px;
      text-align: center;
      border: 1px solid #FFFFFF;
    }
    table.matrix-table th:first-child {
      text-align: left;
    }
    table.matrix-table td {
      padding: 6px 10px;
      border: 1px solid #E2E8F0;
      text-align: center;
      color: #1E293B;
    }
    table.matrix-table td:first-child {
      text-align: left;
      font-weight: 700;
      color: #0F172A;
    }
    table.matrix-table tbody tr:nth-child(even) td {
      background: ${theme.soft};
    }
    .matrix-dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: ${theme.primary};
    }

    code {
      font-family: 'DejaVu Sans Mono', monospace;
      font-size: ${pt(10, s)};
      background: #F1F5F9;
      padding: 1px 5px;
      border-radius: 4px;
      color: #0F172A;
    }

    /* Callouts */
    .callout {
      padding: 8px 12px;
      border-radius: ${isEditorial ? '4px' : '8px'};
      font-size: ${pt(14.5, s)};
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

    /* Compact Colophon Sheet */
    .colophon-grid {
      display: grid;
      grid-template-columns: 1.15fr 0.85fr;
      gap: 14px;
      align-items: start;
      margin: 6px 0 10px 0;
    }
    .colophon-block h2.section-title {
      margin-top: 4px;
      font-size: ${pt(16, s)};
    }
    .colophon-block table.doc-table {
      font-size: ${pt(13.8, s)};
      margin: 4px 0 10px 0;
    }
    .colophon-block table.doc-table th,
    .colophon-block table.doc-table td {
      padding: 4px 8px;
    }

    /* Classic Boxed Screen Block */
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

    /* Editorial Clean Screen Block (Zero nested card clutter!) */
    .screen-block.is-editorial {
      border: none;
      border-top: 1px solid #CBD5E1;
      border-radius: 0;
      padding: 12px 0 6px 0;
      margin: 10px 0 14px 0;
      background: transparent;
    }
    .chapter-banner.is-editorial + .screen-block.is-editorial {
      border-top: none;
      padding-top: 2px;
      margin-top: 0;
    }
    .screen-block.is-editorial .screen-head {
      border-bottom: none;
      margin-bottom: 8px;
      padding-bottom: 0;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 6px 12px;
    }
    .screen-block.is-editorial h3.screen-title {
      font-size: ${pt(17.5, s)};
      color: ${theme.primary};
      margin: 0;
    }
    .screen-block.is-editorial .url-bar.is-subtle {
      background: transparent;
      border: none;
      padding: 0;
      font-size: ${pt(12.5, s)};
      color: #64748B;
    }
    .screen-block.is-editorial .url-bar.is-subtle code {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      font-size: ${pt(9, s)};
    }
    .screen-block.is-editorial .phone-col,
    .screen-block.is-editorial .browser-col {
      background: transparent;
      border: none;
      border-radius: 0;
      padding: 0;
    }
    .screen-block.is-editorial .phone-frame,
    .screen-block.is-editorial .browser-frame {
      border-radius: 4px;
      border: 1px solid #CBD5E1;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
    }

    /* Editorial 2-Column Magazine Flow */
    .editorial-flow-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px 20px;
      margin: 10px 0 14px 0;
      align-items: start;
    }
    .editorial-flow-item {
      break-inside: avoid;
      page-break-inside: avoid;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .editorial-flow-category {
      font-size: ${pt(16.5, s)};
      font-weight: 700;
      color: ${theme.primary};
      margin: 0;
      line-height: 1.2;
    }
    .editorial-flow-sub {
      font-size: ${pt(15, s)};
      font-weight: 700;
      color: ${theme.accent || '#0E7490'};
      margin: 0;
      line-height: 1.25;
    }
    .editorial-flow-text {
      font-size: ${pt(15, s)};
      color: #334155;
      line-height: 1.44;
      margin: 0;
    }
    .editorial-shot-box {
      border: 1px solid #CBD5E1;
      border-radius: 3px;
      overflow: hidden;
      background: #FFFFFF;
      box-shadow: 0 1px 6px rgba(15, 23, 42, 0.05);
    }
    .editorial-shot-caption {
      font-size: ${pt(12.5, s)};
      color: #64748B;
      margin: 2px 0 0 0;
    }

    .url-bar {
      display: inline-block;
      font-size: ${pt(13.5, s)};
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
      font-size: ${pt(9.5, s)};
      color: #0F172A;
    }
    .screen-grid {
      display: flex;
      gap: ${Math.round(22 * s)}px;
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
      width: calc(61% - ${Math.round(22 * s)}px);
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
      font-size: ${pt(8.5, s)};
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
      font-size: ${pt(13.5, s)};
      color: #475569;
      text-align: center;
      margin: 7px 0 0 0;
      line-height: 1.3;
    }
    .screen-summary {
      font-size: ${pt(15.5, s)};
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
      font-size: ${pt(13.5, s)};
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
      font-size: ${pt(11, s)};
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
      width: ${Math.round(21 * s)}px;
      height: ${Math.round(21 * s)}px;
      border-radius: 999px;
      background: ${stepBadgeColor};
      color: #FFFFFF;
      font-size: ${pt(13, s)};
      font-weight: 700;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .step-body {
      flex: 1;
      min-width: 0;
      font-size: ${pt(15.5, s)};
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

    /* TOC (Classic Dotted + Editorial Ruled) */
    .toc-editorial-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 14px;
      margin-bottom: 14px;
    }
    .toc-editorial-title {
      font-size: ${pt(30, s)};
      font-weight: 700;
      color: ${theme.primary};
      margin: 0;
      line-height: 1.08;
    }
    .toc-accent-strip {
      display: flex;
      gap: 6px;
      align-items: center;
    }
    .toc-accent-strip span {
      display: inline-block;
      width: ${Math.round(28 * s)}px;
      height: ${Math.round(10 * s)}px;
    }
    .toc-list {
      display: flex;
      flex-direction: column;
      gap: 2.5px;
      margin-top: 4px;
    }
    .toc-list.is-editorial {
      gap: 0;
      border-top: 1.5px solid #0F172A;
    }
    a.toc-row, a.toc-row:visited {
      color: inherit;
      text-decoration: none;
    }
    .toc-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      font-size: ${pt(15, s)};
      line-height: 1.3;
    }
    .toc-row.is-chapter {
      font-weight: 700;
      color: #0F172A;
      margin-top: 3px;
    }
    .toc-row.is-section {
      padding-left: 16px;
      font-size: ${pt(14, s)};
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
    .toc-list.is-editorial .toc-row {
      padding: 6px 2px;
      margin-top: 0;
      border-bottom: 1px solid #334155;
      align-items: center;
      justify-content: space-between;
      font-size: ${pt(15.5, s)};
    }
    .toc-list.is-editorial .toc-row.is-section {
      padding: 4px 2px 4px 22px;
      border-bottom: 1px solid #CBD5E1;
      font-size: ${pt(14.5, s)};
      font-style: italic;
      color: #334155;
    }
    .toc-list.is-editorial .toc-label-wrap {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
    }
    .toc-sq {
      display: inline-block;
      width: 8px;
      height: 8px;
      background: ${theme.primary};
      flex-shrink: 0;
    }
    .toc-bullet {
      display: inline-block;
      width: 5px;
      height: 5px;
      border-radius: 999px;
      background: #475569;
      flex-shrink: 0;
    }
    .toc-list.is-editorial .toc-page {
      font-size: ${pt(17, s)};
      font-weight: 700;
      color: ${theme.primary};
      min-width: 28px;
    }

    .glossary-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin: 8px 0 14px 0;
    }
    .glossary-card {
      border: 1px solid #CBD5E1;
      border-radius: ${isEditorial ? '4px' : '10px'};
      padding: 8px 12px;
      background: #F8FAFC;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .glossary-term {
      font-size: ${pt(16, s)};
      font-weight: 700;
      color: ${theme.primary};
      margin: 0 0 2px 0;
    }
    .glossary-def {
      font-size: ${pt(14.5, s)};
      color: #334155;
      margin: 0;
      line-height: 1.38;
    }

    .faq-item {
      border: 1px solid #E2E8F0;
      border-radius: ${isEditorial ? '4px' : '8px'};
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
