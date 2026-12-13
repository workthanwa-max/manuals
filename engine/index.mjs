export {
  loadPlaywright,
} from './playwright-loader.mjs';

export {
  mixHexWithWhite,
  parseViewport,
  parseManualConfigMd,
  loadManualConfigMd,
} from './config-loader.mjs';

export {
  scaffoldSpecFromConfig,
} from './scaffolder.mjs';

export {
  installIntoProject,
} from './installer.mjs';

export {
  DEFAULT_VIEWPORT,
  DEFAULT_SAFE_AREA,
  buildAutoUrlReplacements,
  applyDomHygiene,
  auditPageUi,
  resolveBox,
  createScreenCapturer,
  runCapture,
} from './capture-runner.mjs';

export {
  generateAuditReport,
  writeAuditReport,
} from './audit-report.mjs';

export {
  toBase64DataUri,
  loadEmbeddedAssets,
  fontFaceCss,
  escapeHtml,
  renderScreenBlock,
  buildDocumentCss,
  buildCoverHtml,
} from './layout-styles.mjs';

export {
  buildChapterBanner,
  buildChapterSectionHtml,
  buildFrontMatterHtml,
  buildFoundationChapterHtml,
  buildGlossaryChapterHtml,
  buildLoginIntroHtml,
  buildAppendicesHtml,
} from './components.mjs';

export {
  resolveTocPages,
  renderPreviewPages,
  generateManualPdf,
  buildManuals,
} from './pdf-builder.mjs';

export {
  QA_EXIT_CODE,
  auditCoverDom,
  auditBodyDom,
  auditFinalPdf,
  auditCaptureManifest,
  generatePdfQaReport,
  writePdfQaReport,
} from './qa-gate.mjs';
