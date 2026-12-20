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
  DEFAULT_DYNAMIC_MARGIN,
  buildAutoUrlReplacements,
  applyDomHygiene,
  auditPageUi,
  detectEffectiveSafeArea,
  resolveBox,
  createScreenCapturer,
  runCapture,
} from './capture-runner.mjs';

export {
  buildPlaceholderSvg,
  relativeIso,
  createMockToolkit,
} from './mock-fixtures.mjs';

export {
  computeAnnotationLayout,
} from './annotation-layout.mjs';

export {
  generateAuditReport,
  writeAuditReport,
} from './audit-report.mjs';

export {
  PAGE_FORMATS,
  STYLE_PRESETS,
  getPageDimensions,
  resolveStyleProfile,
  loadStyleProfileFile,
} from './style-profile.mjs';

export {
  parsePpmP6,
  sampleDominantBrandColor,
  parsePdfInfoOutput,
  parsePdfFontsOutput,
  selectSamplePages,
  inspectReferencePdf,
  inspectReferenceDirectory,
  buildReferenceSummaryMarkdown,
} from './reference-inspector.mjs';

export {
  GOOGLE_SARABUN_SIZE_ADJUST,
  isGoogleSarabunFontPath,
  toBase64DataUri,
  loadEmbeddedAssets,
  fontFaceCss,
  escapeHtml,
  renderScreenBlock,
  renderEditorialFlow,
  buildDocumentCss,
  buildCoverHtml,
  resolveCoverHeadingParts,
  buildBackCoverHtml,
} from './layout-styles.mjs';

export {
  buildChapterBanner,
  buildChapterSectionHtml,
  buildPartDividerHtml,
  buildComparisonMatrixHtml,
  buildFrontMatterHtml,
  buildFoundationChapterHtml,
  buildGlossaryChapterHtml,
  buildLoginIntroHtml,
  buildAppendicesHtml,
} from './components.mjs';

export {
  resolveTocPagesFromText,
  resolveTocPages,
  renderPreviewPages,
  generateManualPdf,
  buildManuals,
} from './pdf-builder.mjs';

export {
  QA_EXIT_CODE,
  DEFAULT_SPARSE_PAGE_THRESHOLD,
  computePgmContentRatio,
  measurePageContentRatios,
  auditCoverDom,
  auditBodyDom,
  auditFinalPdf,
  auditCaptureManifest,
  generatePdfQaReport,
  writePdfQaReport,
} from './qa-gate.mjs';
