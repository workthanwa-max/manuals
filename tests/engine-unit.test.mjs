import assert from 'node:assert/strict';
import { mkdtemp, rm, copyFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  GOOGLE_SARABUN_SIZE_ADJUST,
  buildAppendicesHtml,
  buildBackCoverHtml,
  buildComparisonMatrixHtml,
  buildCoverHtml,
  buildDocumentCss,
  buildFrontMatterHtml,
  buildPartDividerHtml,
  buildPlaceholderSvg,
  computeAnnotationLayout,
  computePgmContentRatio,
  createMockToolkit,
  fontFaceCss,
  inspectReferenceDirectory,
  installIntoProject,
  isGoogleSarabunFontPath,
  loadEmbeddedAssets,
  parseManualConfigMd,
  parsePdfFontsOutput,
  parsePdfInfoOutput,
  parsePpmP6,
  relativeIso,
  renderScreenBlock,
  resolveCoverHeadingParts,
  resolveStyleProfile,
  resolveTocPagesFromText,
  sampleDominantBrandColor,
  selectSamplePages,
} from '../engine/index.mjs';

const REPO_FONTS_DIR = path.resolve(import.meta.dirname, '..', 'assets', 'fonts');

function circleHitsRect(cx, cy, r, rect) {
  const dx = Math.max(rect.x - cx, 0, cx - (rect.x + rect.w));
  const dy = Math.max(rect.y - cy, 0, cy - (rect.y + rect.h));
  return dx * dx + dy * dy < r * r;
}

function makeFakePgm(width, height, fillRowFn) {
  const header = Buffer.from(`P5\n${width} ${height}\n255\n`, 'ascii');
  const pixels = Buffer.alloc(width * height, 255);
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      pixels[row * width + col] = fillRowFn(row, col);
    }
  }
  return Buffer.concat([header, pixels]);
}

test('Issue 2: computeAnnotationLayout applies 6px smart padding and auto-shrinks only facing sides', () => {
  const viewport = { width: 390, height: 844 };
  // Two vertically stacked cards with only a 6px gap between them
  const boxes = [
    { x: 20, y: 100, width: 350, height: 80, label: 'Card 1' },
    { x: 20, y: 186, width: 350, height: 80, label: 'Card 2' },
  ];

  const layout = computeAnnotationLayout(boxes, viewport, { scale: 1 });
  assert.equal(layout.length, 2);

  // Outer sides keep full 6px padding
  assert.equal(layout[0].pad.top, 6);
  assert.equal(layout[0].pad.left, 6);
  assert.equal(layout[0].pad.right, 6);
  assert.equal(layout[1].pad.bottom, 6);

  // Facing sides shrink so boxes never collide
  assert.ok(layout[0].pad.bottom <= 2, `Expected shrunk bottom pad, got ${layout[0].pad.bottom}`);
  assert.ok(layout[1].pad.top <= 2, `Expected shrunk top pad, got ${layout[1].pad.top}`);
  assert.ok(
    layout[0].y + layout[0].h < layout[1].y,
    `Expected gap between padded boxes: box0 bottom=${layout[0].y + layout[0].h}, box1 top=${layout[1].y}`
  );

  // Badge 2 must not overlap badge 1 OR box 1's rectangle
  const distBadges = Math.hypot(layout[0].cx - layout[1].cx, layout[0].cy - layout[1].cy);
  assert.ok(distBadges >= 28, `Badges too close: ${distBadges}`);
  assert.equal(
    circleHitsRect(layout[1].cx, layout[1].cy, layout[1].badgeR, layout[0]),
    false,
    'Badge 2 should avoid overlapping Box 1 rectangle'
  );
});

test('Issue 2: computeAnnotationLayout resolves 4 tight 2x2 grid cards with zero badge collisions', () => {
  const viewport = { width: 390, height: 844 };
  const boxes = [
    { x: 16, y: 200, width: 170, height: 110, label: 'Top-Left' },
    { x: 194, y: 200, width: 170, height: 110, label: 'Top-Right' },
    { x: 16, y: 318, width: 170, height: 110, label: 'Bottom-Left' },
    { x: 194, y: 318, width: 170, height: 110, label: 'Bottom-Right' },
  ];

  const layout = computeAnnotationLayout(boxes, viewport, { scale: 1 });
  assert.equal(layout.length, 4);

  for (let i = 0; i < layout.length; i++) {
    assert.ok(layout[i].cx >= 18 && layout[i].cx <= viewport.width - 18);
    assert.ok(layout[i].cy >= 18 && layout[i].cy <= viewport.height - 18);
    for (let j = i + 1; j < layout.length; j++) {
      const dist = Math.hypot(layout[i].cx - layout[j].cx, layout[i].cy - layout[j].cy);
      assert.ok(dist >= 28, `Badge ${i + 1} and ${j + 1} collided: dist=${dist}`);
    }
  }
});

test('Issue 4: Google Sarabun auto-applies size-adjust: 74% while TH Sarabun New stays unadjusted', async () => {
  assert.equal(isGoogleSarabunFontPath('/tmp/Sarabun-Regular.ttf'), true);
  assert.equal(isGoogleSarabunFontPath('/tmp/THSarabunNew.ttf'), false);

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'manual-font-test-'));
  try {
    // Isolate Google Sarabun only
    await copyFile(path.join(REPO_FONTS_DIR, 'Sarabun-Regular.ttf'), path.join(tmpDir, 'Sarabun-Regular.ttf'));
    await copyFile(path.join(REPO_FONTS_DIR, 'Sarabun-Bold.ttf'), path.join(tmpDir, 'Sarabun-Bold.ttf'));

    const googleAssets = loadEmbeddedAssets({ fontsDir: tmpDir });
    assert.equal(googleAssets.fonts.isGoogleSarabun, true);
    assert.equal(googleAssets.fonts.sizeAdjust, GOOGLE_SARABUN_SIZE_ADJUST);

    const googleCss = fontFaceCss(googleAssets.fonts, 'TH Sarabun New');
    assert.match(googleCss, /size-adjust:\s*74%;/);

    // Explicit opt-out override
    const optOutCss = fontFaceCss(googleAssets.fonts, 'TH Sarabun New', { fontSizeAdjust: false });
    assert.doesNotMatch(optOutCss, /size-adjust:/);

    // TH Sarabun New stays unadjusted
    const thAssets = loadEmbeddedAssets({
      fonts: {
        regular: path.join(REPO_FONTS_DIR, 'THSarabunNew.ttf'),
        bold: path.join(REPO_FONTS_DIR, 'THSarabunNew Bold.ttf'),
      },
    });
    assert.equal(thAssets.fonts.isGoogleSarabun, false);
    assert.equal(thAssets.fonts.sizeAdjust, null);
    const thCss = fontFaceCss(thAssets.fonts, 'TH Sarabun New');
    assert.doesNotMatch(thCss, /size-adjust:/);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('Issue 5: resolveTocPagesFromText resolves whitespace-split @@TOC:<id>@@ markers', () => {
  const simulatedPdfText = [
    '@@TOC:doc-control@@ Document Control',
    '@@TOC: t o c @@ Table of Contents\n3.1 Store Products',
    '@@TOC:ch - 3@@ Chapter 3\n@@TOC:s -3-1@@ 3.1 Store Products',
    '@@TOC:s - 3 - 2@@ 3.2 Checkout',
  ].join('\f');

  const resolved = resolveTocPagesFromText(simulatedPdfText, [
    { id: 'doc-control', label: 'Document Control', level: 1 },
    { id: 'toc', label: 'Table of Contents', level: 1 },
    { id: 'ch-3', label: 'Chapter 3', level: 1 },
    { id: 's-3-1', label: '3.1 Store Products', level: 2 },
    { id: 's-3-2', label: '3.2 Checkout', level: 2 },
  ]);

  assert.deepEqual(
    resolved.map((e) => [e.id, e.page]),
    [
      ['doc-control', 1],
      ['toc', 2],
      ['ch-3', 3],
      ['s-3-1', 3],
      ['s-3-2', 4],
    ]
  );
});

test('Issue 6: default showAnnotationLegend is false, .step-badge is red #DC2626, and PGM sparse detector excludes header/footer', async () => {
  const css = buildDocumentCss({}, { primary: '#0F4C5C', soft: '#F0F9FA', border: '#BAE6FD' });
  assert.match(css, /\.step-badge\s*\{[^}]*background:\s*#DC2626;/s);

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'manual-screen-test-'));
  try {
    // Minimal 1x1 PNG
    const pngPath = path.join(tmpDir, 'shot.png');
    await writeFile(
      pngPath,
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64'
      )
    );
    const manifestMap = new Map([
      [
        'shot.png',
        {
          file: 'shot.png',
          boxes: [{ step: 1, label: 'Submit', x: 30, y: 100, width: 200, height: 48 }],
        },
      ],
    ]);
    const screen = {
      id: 's-1',
      captureFile: 'shot.png',
      title: '1.1 Demo',
      displayUrl: 'https://app.example.org/demo',
      summary: 'Demo screen',
      steps: [{ title: 'Press Submit', detail: 'Confirms form.' }],
    };

    const htmlDefault = renderScreenBlock(screen, manifestMap, { primary: '#0F4C5C' }, { capturesRoot: tmpDir });
    assert.doesNotMatch(htmlDefault, /class="annotation-legend"/);

    const htmlOptIn = renderScreenBlock(
      screen,
      manifestMap,
      { primary: '#0F4C5C' },
      { capturesRoot: tmpDir, showAnnotationLegend: true }
    );
    assert.match(htmlOptIn, /class="annotation-legend"/);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }

  // Sparse page with header + footer + small chapter banner (rows 10..22 of 100 -> ~15% of printable 84 rows)
  const sparsePgm = makeFakePgm(100, 100, (row, col) => {
    if (col < 10 || col > 90) return 255;
    if (row === 3 || row === 96) return 40; // running header & footer inside 8% bands
    if (row >= 10 && row <= 21) return 30;  // sparse chapter banner only
    return 255;
  });
  const sparseRatio = computePgmContentRatio(sparsePgm);
  assert.ok(sparseRatio > 0 && sparseRatio < 0.25, `Expected sparse ratio < 0.25, got ${sparseRatio}`);

  // Full page with header + footer + content spanning rows 10..85
  const densePgm = makeFakePgm(100, 100, (row, col) => {
    if (col < 10 || col > 90) return 255;
    if (row === 3 || row === 96) return 40;
    if (row >= 10 && row <= 85) return 30;
    return 255;
  });
  const denseRatio = computePgmContentRatio(densePgm);
  assert.ok(denseRatio > 0.8, `Expected dense ratio > 0.8, got ${denseRatio}`);
});

test('Issue 7: mock-fixtures toolkit handles method filtering, JSON handlers, and SVG placeholders', async () => {
  const svg = buildPlaceholderSvg({ label: 'Reward <Gold>' });
  assert.match(svg, /^<svg /);
  assert.match(svg, /Reward &lt;Gold&gt;/);

  const future = Date.parse(relativeIso(60_000));
  assert.ok(future > Date.now() + 30_000);

  const routes = [];
  const fakeTarget = {
    async route(pattern, handler) {
      routes.push({ pattern, handler });
    },
    async unroute() {},
  };

  const toolkit = createMockToolkit(fakeTarget);
  await toolkit.mockApi('**/api/items', { items: ['A'] }, { method: 'GET' });
  await toolkit.mockImage('**/img/sample.png', { label: 'Item A' });

  assert.equal(routes.length, 2);

  // POST should fallback instead of fulfilling GET mock
  let fellBack = false;
  let fulfilled = null;
  await routes[0].handler({
    request: () => ({ method: () => 'POST' }),
    async fallback() { fellBack = true; },
    async fulfill(payload) { fulfilled = payload; },
  });
  assert.equal(fellBack, true);
  assert.equal(fulfilled, null);

  // GET should fulfill JSON
  await routes[0].handler({
    request: () => ({ method: () => 'GET' }),
    async fallback() {},
    async fulfill(payload) { fulfilled = payload; },
  });
  assert.equal(fulfilled.status, 200);
  assert.equal(JSON.parse(fulfilled.body).items[0], 'A');

  // Image mock fulfills SVG
  let imgPayload = null;
  await routes[1].handler({
    async fulfill(payload) { imgPayload = payload; },
  });
  assert.equal(imgPayload.status, 200);
  assert.match(imgPayload.contentType, /image\/svg\+xml/);
  assert.match(imgPayload.body.toString('utf8'), /Item A/);
});

test('Style Profile: resolves editorial-guidebook & classic-formal presets, A5 scaling, and renders new publication templates', () => {
  const editorial = resolveStyleProfile('editorial-guidebook');
  assert.equal(editorial.preset, 'editorial-guidebook');
  assert.equal(editorial.cover.variant, 'editorial-split');
  assert.equal(editorial.chrome.footerStyle, 'brand-band');
  assert.equal(editorial.toc.style, 'editorial-ruled');
  assert.equal(editorial.frontMatter.mode, 'compact-colophon');
  assert.equal(editorial.backCover.enabled, true);

  const a5Editorial = resolveStyleProfile({ preset: 'editorial-guidebook', page: { format: 'A5' } });
  assert.equal(a5Editorial.page.format, 'A5');
  assert.equal(a5Editorial.page.margins.bottom, '20mm');

  const theme = { primary: '#0F4C5C', accent: '#0E7490', soft: '#F0F9FA', border: '#BAE6FD', phoneBorder: '#94A3B8' };
  const coverHtml = buildCoverHtml({}, {}, { coverTitle: 'System Guide', roleBadge: 'Admin', version: 'v2.0' }, theme, { name: 'Acme Portal', productionUrl: 'https://acme.invalid' }, { styleProfile: editorial, lang: 'en' });
  assert.match(coverHtml, /cover-sidebar/);
  assert.match(coverHtml, /Acme Portal/);
  assert.match(coverHtml, /<h1 class="cover-title">[\s\S]*System Guide[\s\S]*For Admin[\s\S]*<\/h1>/);
  assert.doesNotMatch(coverHtml, /role-pill/);

  const backHtml = buildBackCoverHtml({}, {}, { coverTitle: 'System Guide', docCode: 'MAN-01' }, theme, { name: 'Acme Portal' }, { styleProfile: editorial, contactLines: [{ label: 'Phone', value: '02-000-0000' }] });
  assert.match(backHtml, /back-wrap/);
  assert.match(backHtml, /02-000-0000/);

  const frontHtml = buildFrontMatterHtml({
    brand: { name: 'Acme Portal', productionUrl: 'https://acme.invalid' },
    meta: { coverTitle: 'System Guide', docCode: 'MAN-01', versionCode: 'v2.0' },
    tocEntries: [{ id: 'ch-1', label: 'Chapter 1', level: 1, page: 3 }],
    styleProfile: editorial,
    theme,
  });
  assert.match(frontHtml, /colophon-sheet/);
  assert.match(frontHtml, /toc-list is-editorial/);
  assert.match(frontHtml, /toc-sq/);

  const partHtml = buildPartDividerHtml({ id: 'part-1', kicker: 'PART 01', title: 'Core Modules', subtitle: 'Daily Operations' });
  assert.match(partHtml, /data-part-divider="true"/);

  const matrixHtml = buildComparisonMatrixHtml({
    title: 'Role Permissions',
    columns: [{ label: 'User', color: '#059669' }, { label: 'Admin', color: '#0F4C5C' }],
    rows: [{ feature: 'Approve Orders', values: [false, true] }],
  });
  assert.match(matrixHtml, /matrix-table/);
  assert.match(matrixHtml, /matrix-dot/);

  const parsedCfg = parseManualConfigMd('- style_preset = editorial-guidebook\n- page_size = A5\n- back_cover = false\n');
  assert.equal(parsedCfg.styleProfile.preset, 'editorial-guidebook');
  assert.equal(parsedCfg.styleProfile.page.format, 'A5');
  assert.equal(parsedCfg.styleProfile.backCover.enabled, false);
});

test('Reference Inspector & Installer: parses pdfinfo/pdffonts/PPM signals and scaffolds reference-manuals on install', async () => {
  const info = parsePdfInfoOutput('Pages: 86\nPage size: 411.12 x 595.2 pts\nCreator: Adobe\n');
  assert.equal(info.pages, 86);
  assert.equal(info.inferredFormat, 'A5');

  const fonts = parsePdfFontsOutput('name type\n---- ----\nSYUYYE+SegoePro CID\nAFGXLN+THSarabunNew CID\nSYUYYE+SegoePro TrueType\n');
  assert.deepEqual(fonts, ['SegoePro', 'THSarabunNew']);

  const picks = selectSamplePages(86, 4, 8);
  assert.equal(picks[0], 1);
  assert.ok(picks.includes(4));
  assert.equal(picks[picks.length - 1], 86);

  // Synthetic P6 PPM (20x20) filled with orange #F1511B
  const ppmHeader = Buffer.from('P6\n20 20\n255\n', 'ascii');
  const ppmPixels = Buffer.alloc(20 * 20 * 3);
  for (let i = 0; i < 20 * 20; i++) {
    ppmPixels[i * 3] = 241;
    ppmPixels[i * 3 + 1] = 81;
    ppmPixels[i * 3 + 2] = 27;
  }
  const ppm = parsePpmP6(Buffer.concat([ppmHeader, ppmPixels]));
  const dominant = sampleDominantBrandColor(ppm);
  assert.equal(dominant.color, '#F1511B');
  assert.equal(dominant.coverage, 1);

  // Empty reference-manuals directory should return found: false cleanly
  const tmpProject = await mkdtemp(path.join(os.tmpdir(), 'manual-install-test-'));
  try {
    await writeFile(path.join(tmpProject, 'package.json'), JSON.stringify({ name: 'test-app', scripts: {} }), 'utf8');
    const inst = await installIntoProject({ projectRoot: tmpProject, dir: 'manuals' });
    assert.ok(inst.referenceDir.endsWith(path.join('manuals', 'reference-manuals')));
    assert.ok(inst.addedScripts.includes('manual:inspect-ref'));

    const emptyScan = await inspectReferenceDirectory({ referenceDir: inst.referenceDir, outDir: path.join(tmpProject, '.tmp-ref') });
    assert.equal(emptyScan.found, false);
    assert.equal(emptyScan.suggestedStyleProfile.preset, 'editorial-guidebook');
  } finally {
    await rm(tmpProject, { recursive: true, force: true });
  }
});

test('Cover Role Integration: embeds role inside <h1> with prefix stripping, deduplication, and zero floating boxes across all 3 variants', () => {
  // 1. Thai prefix stripping & automatic "สำหรับ"
  assert.deepEqual(
    resolveCoverHeadingParts({ coverTitle: 'คู่มือการใช้งานระบบ', roleBadge: 'บทบาท: ผู้ดูแลระบบ', coverSubtitle: 'ฉบับบริหารจัดการ' }, 'th'),
    { title: 'คู่มือการใช้งานระบบ', roleLine: 'สำหรับผู้ดูแลระบบ', subtitle: 'ฉบับบริหารจัดการ' }
  );

  // 2. Preserves existing "สำหรับ" prefix without doubling
  assert.deepEqual(
    resolveCoverHeadingParts({ coverTitle: 'คู่มือการใช้งาน NovaOps', roleBadge: 'สำหรับเจ้าหน้าที่ปฏิบัติการ', coverSubtitle: 'ฉบับปฏิบัติการจริง' }, 'th'),
    { title: 'คู่มือการใช้งาน NovaOps', roleLine: 'สำหรับเจ้าหน้าที่ปฏิบัติการ', subtitle: 'ฉบับปฏิบัติการจริง' }
  );

  // 3. Deduplicates role-phrase coverSubtitle into <h1> roleLine
  assert.deepEqual(
    resolveCoverHeadingParts({ coverTitle: 'คู่มือการใช้งานระบบร้านค้า', roleBadge: 'สมาชิก', coverSubtitle: 'สำหรับสมาชิกทั่วไป' }, 'th'),
    { title: 'คู่มือการใช้งานระบบร้านค้า', roleLine: 'สำหรับสมาชิกทั่วไป', subtitle: '' }
  );

  // 4. Skips extra roleLine when role is already present inside coverTitle
  assert.deepEqual(
    resolveCoverHeadingParts({ coverTitle: 'คู่มือการใช้งานระบบ สำหรับผู้ดูแลระบบ', roleBadge: 'บทบาท: ผู้ดูแลระบบ', coverSubtitle: 'สำหรับผู้ดูแลระบบ' }, 'th'),
    { title: 'คู่มือการใช้งานระบบ สำหรับผู้ดูแลระบบ', roleLine: '', subtitle: '' }
  );

  // 5. English prefix stripping & "For "
  assert.deepEqual(
    resolveCoverHeadingParts({ coverTitle: 'Demo App User Manual', roleBadge: 'Role: Standard User', coverSubtitle: 'Quick-Start Guide' }, 'en'),
    { title: 'Demo App User Manual', roleLine: 'For Standard User', subtitle: 'Quick-Start Guide' }
  );

  // 6. All 3 cover variants embed role inside <h1> and render zero .role-pill floating boxes
  const theme = { primary: '#0F4C5C', accent: '#0E7490', soft: '#F0F9FA', border: '#BAE6FD', phoneBorder: '#94A3B8' };
  const meta = { coverTitle: 'คู่มือการใช้งานระบบ', roleBadge: 'บทบาท: ผู้ดูแลระบบ', coverSubtitle: 'ฉบับบริหารจัดการระบบ', version: 'v1.0' };
  const brand = { name: 'Acme Portal', tagline: 'ระบบบริหารจัดการองค์กร', productionUrl: 'https://acme.invalid' };

  for (const variant of ['editorial-split', 'minimal-band', 'classic-formal']) {
    const profile = resolveStyleProfile({ preset: 'editorial-guidebook', cover: { variant } });
    const html = buildCoverHtml({}, {}, meta, theme, brand, { styleProfile: profile, lang: 'th' });
    assert.doesNotMatch(html, /role-pill/, `${variant} cover must not contain .role-pill`);
    assert.match(
      html,
      /<h1 class="cover-title">[\s\S]*<span class="cover-title-main">คู่มือการใช้งานระบบ<\/span>[\s\S]*<span class="cover-title-role">สำหรับผู้ดูแลระบบ<\/span>[\s\S]*<\/h1>/,
      `${variant} cover must embed role line inside <h1>`
    );
  }

  // 7. Config loader accepts role_label and role_name aliases
  const cfg = parseManualConfigMd(
    '| key | role_label | cover_title |\n| :--- | :--- | :--- |\n| staff | เจ้าหน้าที่คลัง | คู่มือระบบคลังสินค้า |\n'
  );
  assert.equal(cfg.roles[0].roleBadge, 'เจ้าหน้าที่คลัง');
});

test('Standards: TOC rows link to anchors, doc-control shows owner/approver/status/scope, appendix has troubleshooting', () => {
  const toc = [
    { id: 'doc-control', label: 'ข้อมูลเอกสาร', level: 1, page: 1 },
    { id: 'toc', label: 'สารบัญ', level: 1, page: 2 },
    { id: 'ch-1', label: 'บทที่ 1', level: 1, page: 3 },
  ];
  for (const preset of ['editorial-guidebook', 'classic-formal']) {
    const html = buildFrontMatterHtml({
      brand: { productionUrl: 'https://app.test' },
      meta: {
        coverTitle: 'ระบบ', docCode: 'MAN-01', versionCode: 'v1.0', publishedDate: '2026-01-01',
        owner: 'ทีมพัฒนา', reviewer: 'หัวหน้าทีม', approver: 'ผู้อำนวยการ', status: 'ประกาศใช้',
        classification: 'ภายในองค์กร', scope: 'ขอบเขตทดสอบ', requirements: ['Chrome', 'บัญชีผู้ใช้'],
      },
      tocEntries: toc,
      revisionHistory: [{ version: 'v1.0', date: '2026-01-01', summary: 'ครั้งแรก', author: 'สมศรี' }],
      styleProfile: preset,
    });
    assert.match(html, /<a class="toc-row [^"]*" href="#ch-1">/);
    for (const needle of ['ทีมพัฒนา', 'หัวหน้าทีม', 'ผู้อำนวยการ', 'ประกาศใช้', 'ภายในองค์กร', 'ขอบเขตทดสอบ', 'บัญชีผู้ใช้', 'สมศรี', 'ผู้แก้ไข']) {
      assert.ok(html.includes(needle), `${preset}: missing ${needle}`);
    }
  }
  const app = buildAppendicesHtml({
    brand: { productionUrl: 'https://app.test' },
    troubleshooting: [{ symptom: 'เข้าไม่ได้', cause: 'รหัสผิด', fix: 'รีเซ็ต' }],
    quickUrls: [], faqs: [], contactLines: [],
  });
  assert.match(app, /การแก้ปัญหาเบื้องต้น/);
  assert.ok(app.includes('เข้าไม่ได้') && app.includes('รีเซ็ต'));
});
