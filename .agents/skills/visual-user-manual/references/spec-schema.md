# Manual Specification & Engine Reference

## 0. Markdown Configuration Intake (`manual-config.md`)

Instead of writing JS files manually from scratch, users can fill out `manual-config.md` (template: [../examples/manual-config.template.md](../examples/manual-config.template.md)) and run:

```bash
node engine/cli.mjs init --config ./manual-config.md --out ./manual-spec [--force]
```

### Supported Key-Value Fields & Shorthand Aliases

- Syntax: `- \`key\` = value`, `- key = value`, or `key=value` (empty values fall back to sensible defaults).
- Shorthand aliases:
  - `url` → `production_url`
  - `brand` → `brand_name`
  - `logo` → `logo_svg` (if ending in `.svg`) or `logo_png`
  - `lang` → `language`
  - `font` → `font_family`
- **Brand & URLs:** `brand_name`, `brand_tagline`, `eyebrow`, `production_url`, `local_url`, `url_caption`, `logo_png`, `logo_svg`
- **Document, Style & Typography:** `style_preset` (`editorial-guidebook` | `classic-formal`), `style_profile` (optional JSON path), `reference_dir` (default `reference-manuals`), `page_size` (`A4` | `A5`), `color_mode` (`brand` | `reference`), `back_cover` (`true` | `false`), `language` (`th` | `en`), `font_family`, `fonts_dir`, `doc_code_prefix`, `version`, `version_label`, `date`, `output_dir`, `playwright_path`
- **Capture & Audit:** `default_layout` (`auto` | `mobile` | `desktop`), `default_viewport` (`390x844`), `safe_area_top`, `safe_area_bottom`, `device_scale_factor`, `auto_url_hygiene`, `strict_overlap_gate`, `write_audit_report`, `bottom_nav_selector`, `preview_dpi`
- **Workflow Notes:** `db_cleanup_note`, `pdpa_db_check_note`, `special_instructions`

### Supported Markdown Tables

1. **Roles & Manuals:** Columns `key | role_badge | cover_title | cover_subtitle | target_audience | primary_color | accent_color | layout | viewport | login_path | login_user | login_pass | output_filename` (`role_label` / `role_name` also accepted as aliases for `role_badge`; the role name is integrated directly into the cover `<h1>` title rather than rendered as a floating box, and generates 1 theme, 1 capture flow, 1 content file, and 1 PDF per row).
2. **PDPA / PII Scrubbing:** Columns `find | replace_with | note`
3. **Support Contact:** Columns `channel | value`

---

## 1. Top-Level `spec` Contract (`manual-spec/index.mjs`)

```js
export default {
  rootDir: '/abs/path/to/manuals',
  outDir: '/abs/path/to/manuals',
  capturesRoot: '/abs/path/to/manuals',
  manifestPath: '/abs/path/to/manuals/manual-spec/annotations-manifest.json',
  fontFamily: 'TH Sarabun New',
  lang: 'th',
  brand: {
    name: 'App Name',
    tagline: 'Short subtitle on cover',
    eyebrow: 'USER MANUAL & STANDARD OPERATING GUIDE',
    productionUrl: 'https://app.example.com',
    urlCaption: 'เว็บไซต์ระบบจริง (Production URL):',
  },
  assets: {
    fontsDir: '/abs/path/to/assets/fonts', // or explicit `fonts: { regular, bold, italic, boldItalic }`
    logoSvgPath: '/abs/path/to/assets/brand/logo.svg',
    logoPngPath: '/abs/path/to/assets/brand/icon.png',
  },
  capture: {
    baseUrl: 'http://localhost:5173',
    capturesDir: '/abs/path/to/manuals/captures',
    viewport: { width: 390, height: 844 }, // or { width: 1280, height: 800 } for desktop
    safeArea: { top: 64, bottom: 766 },    // fallback bounds when fixed/sticky detection is off or unavailable
    dynamicSafeArea: true,                 // auto-detects active fixed/sticky header & bottom bar per capture (minY=8 if none)
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    strictOverlapGate: true,
    autoUrlHygiene: true,        // auto-maps capture.baseUrl (localhost/127.0.0.1) -> brand.productionUrl
    writeAuditReport: true,      // auto-writes reports/ui-audit-report.md after capture
    auditReportPath: undefined,  // optional custom path for audit markdown
    setup: async ({ spec, baseUrl, state }) => {},    // optional spec-level setup hook
    cleanup: async (state, ctx) => {},                // optional spec-level cleanup (runs in finally)
    hygieneReplacements: [['0812345678', '08X-XXX-5678']],
    hygieneFn: async (page) => {}, // optional custom DOM scrubber
    audit: {
      bottomNavSelector: 'nav[data-bottom-nav]',
      maxBottomNavLabelHeight: 24,
      clippedSelectors: 'button, a, input, select, h1, h2, h3',
    },
    flows: [ /* { key, setup?, mocks?, run, cleanup?, viewport?, safeArea?, dynamicSafeArea?, contextOptions? } */ ],
  },
  manuals: [
    {
      name: 'admin',
      layout: 'auto', // 'auto' | 'mobile' | 'desktop' (auto uses desktop when width > height)
      meta: { /* cover & doc-control metadata */ },
      theme: { primary: '#0F4C5C', accent: '#0E7490', soft: '#F0F9FA', border: '#BAE6FD', phoneBorder: '#94A3B8' },
      tocTemplate: [ { id: 'doc-control', label: '...', level: 1 } ],
      buildBodyFn: ({ manifestMap, tocWithPages, capturesRoot, viewport, layout }) => '<html>...',
      outputFilename: 'User_Manual_Admin.pdf',
    },
  ],
};
```

---

## 2. Capture Flow API & Dual-URL Hygiene (`flows.mjs`)

- **Automatic Dual-URL Scrubbing (`buildAutoUrlReplacements`)**: When `autoUrlHygiene !== false` and `brand.productionUrl` is set, the runner automatically maps `capture.baseUrl`, its `localhost`/`127.0.0.1` sibling, and bare `host:port` values to `brand.productionUrl` and its production host right before screenshots are taken.
- **Automated Audit Report**: Every `runCapture()` execution writes `reports/ui-audit-report.md` (unless `writeAuditReport: false`) containing an Executive QA Summary, automated findings, screen coverage table, and an AI + Human Dual-Verification Checklist.

Each item in `spec.capture.flows`:
- `key` (`string`, required): Subdirectory name under `captures/` and key in `annotations-manifest.json`.
- `viewport` / `safeArea` / `dynamicSafeArea` (optional): Per-flow override (e.g., mix a `390×844` mobile flow and a `1280×800` desktop admin flow in one spec; `dynamicSafeArea` defaults to `true`).
- `mocks` (`Array | async function`, optional): Declarative Playwright `context.route()` fixtures (`{ url, method?, status?, json?, handler?, image? }`) automatically scoped to the flow context without mutating the database.
- `setup({ page, context, baseUrl, spec, state, mockApi, mockImage, applyMocks, relativeIso, buildPlaceholderSvg })` (`async function`, optional): Runs before `run(...)`; register API/image mocks or prepare demo state safely. Any returned object is merged into `state`.
- `run({ page, context, baseUrl, capture, spec, state, mockApi, mockImage, relativeIso })` (`async function`, required): Executes Playwright navigation and calls `capture(...)`.
- `cleanup(state, ctx)` (`async function`, optional): Runs in `finally` even if `setup` or `run` throws; use to release temporary resources or delete draft database records created during capture.

### `capture(filename, urlPath, targets, options)`
- `filename`: PNG basename without extension (saved as `captures/<key>/<filename>.png`).
- `urlPath`: Relative path (joined with `baseUrl`), full URL, or `null` to capture the current page without navigating.
- `targets`: Array of `{ label, locate?, selector?, allowTopHeader?, allowBottomNav? }`:
  - `locate(page)` returns a Playwright `Locator`, or provide CSS `selector`.
  - Safe-area bounds are dynamically detected from live `position: fixed`/`sticky` header/footer bars at capture time (`minY = 8` when no top bar covers the viewport), unless `dynamicSafeArea: false` or an explicit `options.safeArea` is passed.
- `options`: `{ waitForText, beforeCapture, scrollY, scrollToSelector, scrollMarginTop, scrollBlock, dynamicSafeArea, safeArea, fullPage, waitUntil, settleMs, afterBeforeCaptureMs, hygieneReplacements, hygieneFn }`:
  - When neither `scrollToSelector` nor `scrollY` is specified (`scrollY === undefined`), the runner preserves the current scroll position (never resets scroll done inside `beforeCapture`). Pass `scrollY: 0` explicitly to scroll back to top.
  - `scrollToSelector` accepts a CSS selector or `(page) => Locator` and scrolls the element into view instantly with `scrollMarginTop` (`'auto'` = detected fixed header height + `12px`, or a pixel number).

---

## 3. Content Helpers & Style Profiles (`engine/style-profile.mjs`, `engine/components.mjs`, `engine/layout-styles.mjs`)

- `resolveStyleProfile(input)` & `loadStyleProfileFile(path)`: Resolves built-in presets (`editorial-guidebook`, `classic-formal`) or project-specific `manual-spec/style-profile.json` generated from `reference-manuals/`.
  - Build resolution priority: CLI `--style` > `manual-spec/style-profile.json` > `spec.styleProfile` > legacy `classic-formal`.
- `renderScreenBlock(screen, manifestMap, theme, { capturesRoot, viewport, layout, fontFamily, labels, maxBoxes, showAnnotationLegend, annotationPad, styleProfile })`
  - Supports both `editorial-clean` (frameless thin-bordered shots, subtle URL bar) and `classic-boxed` cards.
- `renderEditorialFlow(items, manifestMap, theme, options)`: 2-column magazine/guidebook editorial flow pairing narrative prose with crisp annotated screenshots.
- `buildCoverHtml(...)` & `buildBackCoverHtml(...)`: Supports `editorial-split`, `minimal-band`, and `classic-formal` covers plus full-bleed `brand-bands` back cover.
- `buildPartDividerHtml({ id, kicker, title, subtitle, accentColor })`: Full-page editorial section divider (tagged `data-part-divider="true"` for sparse-page QA).
- `buildComparisonMatrixHtml({ title, subtitle, featureColLabel, columns, rows })`: Color-coded Role/Feature comparison matrix.
- `buildFrontMatterHtml({ brand, meta, tocEntries, revisionHistory, pdpaNotice, prefaceIntro, symbolsTable, beginnerTip, labels, styleProfile, theme })`: Supports both `compact-colophon` + `editorial-ruled` TOC and `full-iso` + `classic-dotted` TOC.
- `buildFoundationChapterHtml(...)`, `buildGlossaryChapterHtml(...)`, `buildLoginIntroHtml(...)`, `buildAppendicesHtml(...)`

---

## 4. Two-Pass TOC Resolution & Sparse-Page QA (`engine/pdf-builder.mjs` & `engine/qa-gate.mjs`)

- In Pass 1, the builder injects invisible `position:absolute` `@@TOC:<id>@@` markers rendered in monospace (`'DejaVu Sans Mono', monospace`) inside every DOM element matching `entry.id` from `tocTemplate`.
- `resolveTocPages` extracts per-page text with `pdftotext`, strips whitespace before matching `@@TOC:<id>@@` (immune to `pdftotext` token splitting), and maps each `id` to its real 1-based body page number (falling back to `entry.searchKey || entry.label` if an ID marker is absent).
- Pass 2 renders the final body cleanly **without** markers and merges it after the full-bleed cover PDF via Ghostscript (`gs`).
- `auditFinalPdf` also checks rendered body page vertical coverage via `pdftoppm -gray -r 36` and emits a **P1 Warning (`PDF_SPARSE_PAGE`)** when any body page occupies `< 25%` of printable A4 height (configurable via `spec.qa.sparsePageThreshold` / `spec.qa.checkSparsePages`).

---

## 5. CLI Flags (`engine/cli.mjs`)

```bash
# Inspect user-provided reference manuals in reference-manuals/
node engine/cli.mjs inspect-ref [--dir ./reference-manuals] [--out ./.tmp-ref-inspect] [--dpi 110] [--max-pages 8]

# Scaffold manual-spec/ from manual-config.md
node engine/cli.mjs init --config ./manual-config.md --out ./manual-spec [--force]

# Run capture flows + auto-generate UI audit report
node engine/cli.mjs capture --spec ./manual-spec/index.mjs [--only flow1,flow2] [--out-dir ./out] [--base-url http://localhost:3000] [--audit-report ./reports/ui-audit-report.md] [--playwright-path /path/to/playwright]

# Build PDFs (and optional PNG previews)
node engine/cli.mjs build --spec ./manual-spec/index.mjs [--only manual1] [--style editorial-guidebook|classic-formal|./style-profile.json] [--out-dir ./out] [--captures-root ./] [--manifest ./annotations-manifest.json] [--preview] [--preview-dir ./preview-pages] [--dpi 150] [--playwright-path /path/to/playwright]

# Generate UI & PDPA audit report from an existing manifest
node engine/cli.mjs audit --manifest ./annotations-manifest.json [--out ./reports/ui-audit-report.md]

# Render preview PNGs from any existing PDF
node engine/cli.mjs preview --pdf ./User_Manual.pdf --out ./preview-pages/user [--dpi 150]

# Run capture + audit report + build end-to-end
node engine/cli.mjs all --spec ./manual-spec/index.mjs [--preview]
```

## 6. Troubleshooting

- **`Playwright could not be resolved`**: Run `npm i -D playwright` in your project or pass `--playwright-path /path/to/node_modules/playwright` (or set `PLAYWRIGHT_PATH`).
- **`TOC entry "..." not found`**: Verify that the HTML rendered by `buildBodyFn` contains an element with `id="<entry.id>"`.
- **`Overlap gate failed`**: A target box entered the fixed header (`y < safeArea.top`) or bottom nav (`y + height > safeArea.bottom`). Scroll the page via `scrollY`, adjust `safeArea`, or set `allowTopHeader: true` / `allowBottomNav: true` if intentional.
- **Thai fonts look like fallback serif/sans**: Ensure `assets.fontsDir` contains valid `.ttf` files matching `THSarabunNew.ttf` (or pass explicit `assets.fonts` paths).
