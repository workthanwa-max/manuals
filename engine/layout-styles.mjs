import {
  GOOGLE_SARABUN_SIZE_ADJUST,
  escapeHtml,
  fontFaceCss,
  isGoogleSarabunFontPath,
  loadEmbeddedAssets,
  toBase64DataUri,
} from './font-assets.mjs';
import { buildCoverHtml } from './cover-template.mjs';
import { renderScreenBlock } from './screen-block.mjs';

export {
  GOOGLE_SARABUN_SIZE_ADJUST,
  isGoogleSarabunFontPath,
  toBase64DataUri,
  loadEmbeddedAssets,
  fontFaceCss,
  escapeHtml,
  renderScreenBlock,
  buildCoverHtml,
};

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
      background: ${options.stepBadgeColor || '#DC2626'};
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
