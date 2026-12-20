import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  auditCoverDom,
  buildAppendicesHtml,
  buildChapterSectionHtml,
  buildComparisonMatrixHtml,
  buildCoverHtml,
  buildFrontMatterHtml,
  buildManuals,
  buildPartDividerHtml,
  loadEmbeddedAssets,
  loadPlaywright,
  renderScreenBlock,
  resolveStyleProfile,
  runCapture,
} from '../engine/index.mjs';

const REPO_FONTS_DIR = path.resolve(import.meta.dirname, '..', 'assets', 'fonts');

function hasPlaywright() {
  try {
    loadPlaywright({});
    return true;
  } catch {
    return false;
  }
}

function startFixtureServer() {
  const html = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8" />
<style>
  html { scroll-behavior: smooth; }
  body { margin: 0; font-family: sans-serif; background: #fff; color: #0f172a; }
  header.static-top { position: relative; height: 64px; background: #0f4c5c; color: #fff; display: flex; align-items: center; padding: 0 16px; }
  .spacer { height: 700px; padding: 16px; }
  .card { margin: 10px 16px; padding: 14px; border: 1px solid #cbd5e1; border-radius: 10px; background: #f8fafc; }
  .card img { width: 120px; height: 90px; display: block; border-radius: 6px; }
  #store-products { padding-bottom: 900px; }
  nav[data-bottom-nav] { position: fixed; bottom: 0; left: 0; right: 0; height: 56px; background: #0f172a; color: #fff; display: flex; align-items: center; justify-content: space-around; }
</style>
</head>
<body>
  <header class="static-top">Demo Storefront</header>
  <main>
    <div class="spacer">
      <h1>Welcome</h1>
      <p id="countdown">Loading...</p>
    </div>
    <section id="store-products">
      <div class="card" id="product-card-1">
        <img id="product-img-1" src="/img/reward-1.png" alt="Reward 1" />
        <h2 id="product-title-1">Loading product...</h2>
      </div>
      <div class="card" id="product-card-2">
        <h2>Second Product Card</h2>
        <p>Close neighbor card</p>
      </div>
    </section>
  </main>
  <nav data-bottom-nav><span>Home</span><span>Store</span></nav>
  <script>
    fetch('/api/products')
      .then((r) => r.json())
      .then((data) => {
        document.getElementById('product-title-1').textContent = data.items[0].name;
        document.getElementById('countdown').textContent = 'Ends: ' + data.endsAt;
      });
  </script>
</body>
</html>`;

  const server = http.createServer((req, res) => {
    if (req.url === '/store') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('E2E: dynamic safe-area, scroll preservation, scrollToSelector, setup/cleanup mocks, Sarabun 74%, TOC & sparse-page QA', { skip: !hasPlaywright() }, async () => {
  const { server, baseUrl } = await startFixtureServer();
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'manual-e2e-'));
  const googleFontsDir = path.join(tmpDir, 'fonts');
  const lifecycleEvents = [];

  try {
    // Create Google-Sarabun-only fonts directory to test Issue 4 normalization end-to-end
    await Promise.all([
      copyFile(path.join(REPO_FONTS_DIR, 'Sarabun-Regular.ttf'), path.join(tmpDir, 'Sarabun-Regular.ttf')),
      copyFile(path.join(REPO_FONTS_DIR, 'Sarabun-Bold.ttf'), path.join(tmpDir, 'Sarabun-Bold.ttf')),
      copyFile(path.join(REPO_FONTS_DIR, 'Sarabun-Italic.ttf'), path.join(tmpDir, 'Sarabun-Italic.ttf')),
      copyFile(path.join(REPO_FONTS_DIR, 'Sarabun-BoldItalic.ttf'), path.join(tmpDir, 'Sarabun-BoldItalic.ttf')),
    ]);

    const spec = {
      rootDir: tmpDir,
      outDir: tmpDir,
      capturesRoot: tmpDir,
      manifestPath: path.join(tmpDir, 'annotations-manifest.json'),
      fontFamily: 'TH Sarabun New',
      lang: 'th',
      brand: {
        name: 'Demo App',
        tagline: 'E2E Verification Suite',
        productionUrl: 'https://portal.demo.invalid',
      },
      assets: {
        fontsDir: tmpDir,
      },
      capture: {
        baseUrl,
        viewport: { width: 390, height: 844 },
        safeArea: { top: 64, bottom: 766 },
        setup: async ({ state }) => {
          lifecycleEvents.push('spec.setup');
          state.specSeeded = true;
        },
        cleanup: async (state) => {
          lifecycleEvents.push(`spec.cleanup:${state.specSeeded}`);
        },
        flows: [
          {
            key: 'shop',
            async setup({ mockApi, mockImage, relativeIso, state }) {
              lifecycleEvents.push('flow.setup');
              state.mocked = true;
              await mockApi('**/api/products', {
                items: [{ name: 'Mocked Gold Reward' }],
                endsAt: relativeIso(7200_000),
              });
              await mockImage('**/img/reward-1.png', { label: 'Gold Reward' });
            },
            async run({ page, capture, state }) {
              lifecycleEvents.push('flow.run');
              // Test 1 + 3a: beforeCapture scrolls down, scrollY is omitted -> must NOT reset to 0,
              // and dynamic safe-area detects no fixed top header (minY = 8) so top card isn't sliced!
              await capture(
                '01_before_capture_scroll',
                '/store',
                [
                  { label: 'Mocked product card', selector: '#product-card-1' },
                  { label: 'Neighbor card', selector: '#product-card-2' },
                ],
                {
                  beforeCapture: async (p) => {
                    await p.locator('#product-card-1').evaluate((el) => {
                      el.scrollIntoView({ block: 'start', behavior: 'instant' });
                    });
                  },
                }
              );

              // Test 3b: scrollToSelector with scrollMarginTop
              await capture(
                '02_scroll_to_selector',
                '/store',
                [
                  { label: 'Mocked product card', selector: '#product-card-1' },
                  { label: 'Neighbor card', selector: '#product-card-2' },
                ],
                {
                  scrollToSelector: '#store-products',
                  scrollMarginTop: 12,
                }
              );

              const mockedHeading = await page.locator('#product-title-1').textContent();
              assert.equal(mockedHeading, 'Mocked Gold Reward');
              return state;
            },
            async cleanup(state) {
              lifecycleEvents.push(`flow.cleanup:${state.mocked}`);
            },
          },
        ],
      },
      manuals: [
        {
          name: 'shop',
          outputFilename: 'shop-manual.pdf',
          meta: {
            docCode: 'DOC-SHOP-01',
            versionCode: 'v1.0',
            version: 'v1.0',
            publishedDate: '2026-12-15',
            coverTitle: 'คู่มือการใช้งานระบบร้านค้า',
            coverSubtitle: 'สำหรับสมาชิกทั่วไป',
            roleBadge: 'สมาชิก',
          },
          theme: { primary: '#0F4C5C', accent: '#0E7490', soft: '#F0F9FA', border: '#BAE6FD', phoneBorder: '#94A3B8' },
          tocTemplate: [
            { id: 'doc-control', label: 'ข้อมูลควบคุมเอกสาร', level: 1 },
            { id: 'preface', label: 'คำนำ', level: 1 },
            { id: 'toc', label: 'สารบัญ', level: 1 },
            { id: 'ch-sparse', label: 'บทที่ 1: บททดสอบหน้าโหรงเหรง', level: 1 },
            { id: 'ch-3', label: 'บทที่ 2: การใช้งานร้านค้า', level: 1 },
            { id: 's-3-1', label: '2.1 รายการสินค้า', level: 2 },
          ],
          buildBodyFn: ({ manifestMap, tocWithPages, capturesRoot, viewport, layout, lang }) => {
            const front = buildFrontMatterHtml({
              brand: { productionUrl: 'https://portal.demo.invalid' },
              meta: {
                docCode: 'DOC-SHOP-01',
                versionCode: 'v1.0',
                publishedDate: '2026-12-15',
                coverTitle: 'คู่มือการใช้งานระบบร้านค้า',
              },
              tocEntries: tocWithPages,
              pdpaNotice: 'ข้อมูลสาธิตทั้งหมดผ่านการคัดกรองแล้ว',
              prefaceIntro: 'คู่มือสำหรับทดสอบระบบสร้างเอกสารอัตโนมัติ',
            });
            // Deliberately sparse chapter (only a heading + 1 short line) to verify P1 PDF_SPARSE_PAGE detection!
            const sparseChapter = buildChapterSectionHtml({
              id: 'ch-sparse',
              kicker: 'บทที่ 1',
              title: 'บททดสอบหน้าโหรงเหรง',
              bodyHtml: '<p>ย่อหน้าสั้นเพียงบรรทัดเดียว</p>',
            });
            const shopChapter = buildChapterSectionHtml({
              id: 'ch-3',
              kicker: 'บทที่ 2',
              title: 'การใช้งานร้านค้า',
              bodyHtml: renderScreenBlock(
                {
                  id: 's-3-1',
                  captureFile: 'captures/shop/02_scroll_to_selector.png',
                  title: '2.1 รายการสินค้า',
                  displayUrl: 'https://portal.demo.invalid/store',
                  summary: 'แสดงรายการสินค้าและรางวัลที่จำลองผ่านระบบ Mock Fixtures',
                  steps: [
                    { title: 'ดูรายการสินค้าแรก', detail: 'ตรวจสอบชื่อสินค้าและภาพประกอบ' },
                    { title: 'ดูรายการสินค้ารอง', detail: 'ตรวจสอบรายละเอียดสินค้าถัดไป' },
                  ],
                },
                manifestMap,
                { primary: '#0F4C5C', soft: '#F0F9FA', border: '#BAE6FD', phoneBorder: '#94A3B8' },
                { capturesRoot, viewport, layout, lang }
              ),
            });
            return front + sparseChapter + shopChapter;
          },
        },
      ],
    };

    const captureRes = await runCapture(spec);
    assert.equal(captureRes.overlapViolations.length, 0);
    assert.equal(captureRes.manifest.runtimeErrors.length, 0);
    assert.deepEqual(lifecycleEvents, [
      'spec.setup',
      'flow.setup',
      'flow.run',
      'flow.cleanup:true',
      'spec.cleanup:true',
    ]);

    const shot1 = captureRes.manifest.shop[0];
    const shot2 = captureRes.manifest.shop[1];
    assert.equal(shot1.safeArea.mode, 'dynamic');
    assert.equal(shot1.safeArea.hasTopBar, false);
    assert.equal(shot1.safeArea.top, 8);
    assert.equal(shot1.safeArea.hasBottomBar, true);
    assert.equal(shot1.boxes.length, 2);
    assert.ok(shot1.boxes[0].y < 64, `Expected top card box y < 64 (not sliced by 64px header), got ${shot1.boxes[0].y}`);
    assert.equal(shot2.boxes.length, 2);
    assert.ok(shot2.boxes[0].y <= 40, `Expected scrollToSelector to place card near top, got y=${shot2.boxes[0].y}`);
    assert.equal(shot1.audit.brokenImages.length, 0);

    // Build PDF with Google Sarabun and verify TOC + QA Gate + P1 Sparse-Page warning
    const buildResults = await buildManuals(spec, { preview: false });
    assert.equal(buildResults.length, 1);
    const manualRes = buildResults[0];
    assert.equal(existsSync(manualRes.outPdf), true);

    const p0 = manualRes.qa.issues.filter((i) => i.severity === 'P0');
    assert.equal(p0.length, 0, `Expected 0 P0 issues, got: ${JSON.stringify(p0)}`);

    const sparseWarnings = manualRes.qa.issues.filter((i) => i.code === 'PDF_SPARSE_PAGE');
    assert.ok(
      sparseWarnings.length >= 1,
      `Expected P1 PDF_SPARSE_PAGE warning for deliberately sparse chapter, got issues: ${JSON.stringify(manualRes.qa.issues)}`
    );
    assert.equal(sparseWarnings[0].severity, 'P1');

    // Verify cleanup runs even when flow.run throws
    let rollbackRan = false;
    await assert.rejects(
      runCapture({
        ...spec,
        capture: {
          ...spec.capture,
          flows: [
            {
              key: 'failflow',
              async setup({ state }) {
                state.token = 'cleanup-me';
              },
              async run() {
                throw new Error('Intentional run failure');
              },
              async cleanup(state) {
                rollbackRan = state.token === 'cleanup-me';
              },
            },
          ],
        },
      }),
      /Intentional run failure/
    );
    assert.equal(rollbackRan, true, 'flow.cleanup must execute in finally even when flow.run throws');
  } finally {
    server.close();
    await rm(tmpDir, { recursive: true, force: true });
    await rm(googleFontsDir, { recursive: true, force: true }).catch(() => {});
  }
});

test('E2E: editorial-guidebook preset (Split Cover, Brand Footer Band, Ruled TOC, Matrix, Part Divider, Back Cover & QA PASS)', { skip: !hasPlaywright() }, async () => {
  const { server, baseUrl } = await startFixtureServer();
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'manual-editorial-e2e-'));

  try {
    const editorialProfile = resolveStyleProfile('editorial-guidebook');
    const theme = {
      primary: '#0F4C5C',
      accent: '#0E7490',
      soft: '#F0F9FA',
      border: '#BAE6FD',
      phoneBorder: '#94A3B8',
    };

    const spec = {
      rootDir: tmpDir,
      outDir: tmpDir,
      capturesRoot: tmpDir,
      manifestPath: path.join(tmpDir, 'annotations-manifest.json'),
      fontFamily: 'TH Sarabun New',
      lang: 'th',
      styleProfile: editorialProfile,
      brand: {
        name: 'NovaOps Portal',
        tagline: 'ระบบบริหารจัดการงานดิจิทัลสำหรับองค์กร',
        productionUrl: 'https://portal.novaops.invalid',
      },
      contactLines: [
        { label: 'เว็บไซต์ระบบจริง', value: 'https://portal.novaops.invalid' },
        { label: 'ศูนย์ช่วยเหลือ', value: 'support@novaops.invalid · 02-123-4567' },
      ],
      assets: {
        fontsDir: REPO_FONTS_DIR,
      },
      capture: {
        baseUrl,
        capturesDir: path.join(tmpDir, 'captures'),
        viewport: { width: 390, height: 844 },
        dynamicSafeArea: true,
        autoUrlHygiene: true,
        strictOverlapGate: true,
        writeAuditReport: false,
        flows: [
          {
            key: 'ops',
            async setup({ mockApi, mockImage }) {
              await mockImage('**/img/reward-1.png', { label: 'Catalog Banner' });
              await mockApi('**/api/products', {
                items: [{ id: 1, name: 'แพ็กเกจมาตรฐานองค์กร' }],
                endsAt: '2026-12-31',
              });
            },
            async run({ capture }) {
              await capture(
                '01_store',
                '/store',
                [
                  { label: 'รายการสินค้าหลัก', selector: '#product-card-1' },
                  { label: 'รายการสินค้าถัดไป', selector: '#product-card-2' },
                ],
                { scrollToSelector: '#product-card-1', scrollMarginTop: 'auto' }
              );
            },
          },
        ],
      },
      manuals: [
        {
          name: 'ops',
          layout: 'mobile',
          viewport: { width: 390, height: 844 },
          outputFilename: 'NovaOps_Editorial_Manual.pdf',
          theme,
          meta: {
            docCode: 'MAN-NOVA-01',
            version: 'v2.0',
            versionCode: 'v2.0',
            date: '15 ธันวาคม 2569',
            publishedDate: '15 ธันวาคม 2569',
            roleBadge: 'สำหรับเจ้าหน้าที่ปฏิบัติการ',
            coverTitle: 'คู่มือการใช้งาน NovaOps',
            coverSubtitle: 'ฉบับปฏิบัติการจริง (Quick Guide)',
            coverDescription: 'คู่มือภาพประกอบครบทุกหน้าจอ พร้อมตารางเปรียบเทียบสิทธิ์และขั้นตอนการทำงานจริง',
            targetAudience: 'เจ้าหน้าที่ปฏิบัติการและหัวหน้าฝ่าย',
            viewportNote: 'Mobile Portrait (390x844)',
            coverHighlights: [
              { title: 'เริ่มต้นไวใน 5 นาที', text: 'เข้าสู่ระบบและตรวจงานหลักได้ทันที' },
              { title: 'ภาพหน้าจอชัดเจน', text: 'ชี้จุดปุ่มกดเรียงลำดับ 1-2 ตรงตามขั้นตอนจริง' },
              { title: 'สรุปสิทธิ์ครบถ้วน', text: 'มีตารางเปรียบเทียบบทบาทและลิงก์ทางลัดท้ายเล่ม' },
            ],
          },
          tocTemplate: [
            { id: 'doc-control', label: 'ข้อมูลเอกสารและแนวทางการอ่านคู่มือ', level: 1 },
            { id: 'toc', label: 'สารบัญ', level: 1 },
            { id: 'part-1', label: 'ภาคที่ 1: ภาพรวมระบบและสิทธิ์ผู้ใช้งาน', level: 1, isPartDivider: true },
            { id: 'ch-1', label: 'บทที่ 1: เปรียบเทียบสิทธิ์ตามบทบาท', level: 1 },
            { id: 'ch-2', label: 'บทที่ 2: ขั้นตอนปฏิบัติงานหน้าร้านดิจิทัล', level: 1 },
            { id: 'ops-store', label: '2.1 การตรวจสอบรายการสินค้า', level: 2 },
            { id: 'app-a', label: 'ภาคผนวก ก: คำถามที่พบบ่อย (FAQ)', level: 1 },
            { id: 'app-b', label: 'ภาคผนวก ข: ตารางสรุปทางลัด URL', level: 1 },
            { id: 'app-c', label: 'ภาคผนวก ค: ความปลอดภัยและช่องทางติดต่อ', level: 1 },
          ],
          buildBodyFn({ manifestMap, tocWithPages, capturesRoot, viewport, layout, lang, styleProfile }) {
            const front = buildFrontMatterHtml({
              brand: spec.brand,
              meta: spec.manuals[0].meta,
              tocEntries: tocWithPages,
              revisionHistory: [{ version: 'v2.0', date: '15 ธ.ค. 2569', summary: 'ปรับรูปเล่มสไตล์ Editorial GuideBook' }],
              pdpaNotice: 'ข้อมูลและภาพหน้าจอทั้งหมดเป็นข้อมูลสาธิตที่คัดกรองตามมาตรฐาน PDPA เรียบร้อยแล้ว',
              prefaceIntro: 'คู่มือฉบับนี้ออกแบบให้อ่านง่าย รวดเร็ว และตรงตามหน้าจอระบบจริงทุกขั้นตอน',
              symbolsTable: [
                { symbol: 'กรอบแดง + เลข 1, 2', desc: 'ตำแหน่งปุ่มหรือการ์ดสำคัญบนหน้าจอ ตรงกับขั้นตอน 1-ต่อ-1' },
                { symbol: 'URL หน้าจอ', desc: 'ลิงก์ระบบจริงสำหรับเปิดใช้งานผ่านเบราว์เซอร์' },
              ],
              beginnerTip: 'สามารถเปิดดูตารางเปรียบเทียบสิทธิ์ในบทที่ 1 และลิงก์ทางลัดท้ายเล่มได้ทันที',
              styleProfile,
              theme,
            });
            const part1 = buildPartDividerHtml({
              id: 'part-1',
              kicker: 'PART 01 · OVERVIEW',
              title: 'ภาพรวมระบบ',
              subtitle: 'NovaOps Portal',
            });
            const ch1 = buildChapterSectionHtml({
              id: 'ch-1',
              kicker: 'บทที่ 1 · ภาพรวมและสิทธิ์การใช้งาน',
              title: 'เปรียบเทียบสิทธิ์ตามบทบาท',
              subtitle: 'Role Permission Matrix',
              leadSummary: 'ตารางด้านล่างสรุปขอบเขตการทำงานของแต่ละบทบาท เพื่อให้ทีมงานแบ่งหน้าที่ได้อย่างชัดเจนและปลอดภัย',
              styleProfile,
              bodyHtml: buildComparisonMatrixHtml({
                title: 'ตารางเปรียบเทียบสิทธิ์การเข้าถึงเมนูหลัก',
                columns: [
                  { label: 'ผู้ใช้งานทั่วไป', color: '#059669' },
                  { label: 'เจ้าหน้าที่', color: '#0E7490' },
                  { label: 'ผู้ดูแลระบบ', color: '#0F4C5C' },
                ],
                rows: [
                  { feature: 'ตรวจสอบรายการสินค้า', values: [true, true, true] },
                  { feature: 'อนุมัติคำขอและออกใบงาน', values: [false, true, true] },
                  { feature: 'ตั้งค่าบัญชีและรายงานภาพรวม', values: [false, false, true] },
                ],
              }),
            });
            const ch2 = buildChapterSectionHtml({
              id: 'ch-2',
              kicker: 'บทที่ 2 · ขั้นตอนปฏิบัติงาน',
              title: 'การใช้งานหน้าร้านดิจิทัล',
              leadSummary: 'ตรวจสอบสถานะรายการสินค้าและรายละเอียดสำคัญก่อนยืนยันการทำรายการ',
              styleProfile,
              bodyHtml: renderScreenBlock(
                {
                  id: 'ops-store',
                  captureFile: 'captures/ops/01_store.png',
                  title: '2.1 การตรวจสอบรายการสินค้า',
                  displayUrl: 'https://portal.novaops.invalid/store',
                  caption: 'หน้าจอแสดงรายการสินค้าหลัก',
                  summary: 'ตรวจสอบรายการและเลือกการ์ดที่ต้องการดำเนินการตามลำดับหมายเลข',
                  steps: [
                    { title: 'เลือกการ์ดสินค้าหลัก', detail: 'ตรวจสอบชื่อแพ็กเกจและภาพประกอบให้ถูกต้อง' },
                    { title: 'ตรวจสอบรายการถัดไป', detail: 'เทียบเงื่อนไขกับรายการใกล้เคียงก่อนยืนยัน' },
                  ],
                  tip: 'สามารถแตะที่หัวข้อสินค้าเพื่อเปิดดูรายละเอียดเชิงลึกได้ทันที',
                },
                manifestMap,
                theme,
                { capturesRoot, viewport, layout, lang, styleProfile }
              ),
            });
            const appendices = buildAppendicesHtml({
              brand: spec.brand,
              faqs: [{ q: 'หากพบข้อมูลไม่อัปเดตควรทำอย่างไร?', a: 'กดรีเฟรชหน้าจอหรือติดต่อศูนย์ช่วยเหลือตามข้อมูลท้ายเล่ม' }],
              quickUrls: [{ name: 'หน้าร้านดิจิทัล', path: '/store', desc: 'ตรวจสอบและจัดการรายการสินค้า' }],
              contactLines: spec.contactLines,
              styleProfile,
            });
            return front + part1 + ch1 + ch2 + appendices;
          },
        },
      ],
    };

    const captureRes = await runCapture(spec);
    assert.equal(captureRes.overlapViolations.length, 0);

    const buildResults = await buildManuals(spec, { preview: true, dpi: 110 });
    assert.equal(buildResults.length, 1);
    const manualRes = buildResults[0];
    assert.equal(manualRes.styleProfile.preset, 'editorial-guidebook');

    const p0 = manualRes.qa.issues.filter((i) => i.severity === 'P0');
    assert.equal(p0.length, 0, `Expected 0 P0 issues in editorial-guidebook build, got: ${JSON.stringify(p0)}`);

    // Expect cover + body + backCover >= 9 pages total
    assert.ok(manualRes.qa.stats.totalPages >= 9, `Expected >= 9 pages with cover + body + backCover, got ${manualRes.qa.stats.totalPages}`);
  } finally {
    server.close();
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('E2E: auditCoverDom passes all 3 cover variants and rejects floating .role-pill boxes as P0', { skip: !hasPlaywright() }, async () => {
  const { chromium } = loadPlaywright({});
  const assets = loadEmbeddedAssets({ fontsDir: REPO_FONTS_DIR });
  const theme = { primary: '#0F4C5C', accent: '#0E7490', soft: '#F0F9FA', border: '#BAE6FD', phoneBorder: '#94A3B8' };
  const meta = {
    docCode: 'MAN-TEST-01',
    version: 'v1.0',
    date: '20 ธันวาคม 2569',
    roleBadge: 'บทบาท: ผู้ดูแลระบบ',
    coverTitle: 'คู่มือการใช้งานระบบ',
    coverSubtitle: 'ฉบับบริหารจัดการระบบ (Admin Guide)',
    coverDescription: 'คู่มือการใช้งานฉบับมาตรฐานพร้อมภาพประกอบทุกหน้าจอ',
    targetAudience: 'เจ้าหน้าที่ดูแลระบบและผู้จัดการ',
    coverHighlights: [
      { title: 'เริ่มต้นใช้งานไว', text: 'เข้าสู่ระบบและเริ่มปฏิบัติงานจริงได้ทันที' },
      { title: 'ภาพประกอบชัดเจน', text: 'ชี้จุดปุ่มกดด้วยตัวเลข 1-2-3 ตรงตามขั้นตอนจริง' },
      { title: 'ครบจบในเล่มเดียว', text: 'มีคำศัพท์ FAQ และตารางลิงก์ทางลัดท้ายเล่ม' },
    ],
  };
  const brand = {
    name: 'NovaOps Portal',
    tagline: 'แพลตฟอร์มบริหารจัดการงานดิจิทัลสำหรับองค์กร',
    productionUrl: 'https://portal.novaops.invalid',
  };

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    for (const variant of ['editorial-split', 'minimal-band', 'classic-formal']) {
      const profile = resolveStyleProfile({ preset: 'editorial-guidebook', cover: { variant } });
      const html = buildCoverHtml(assets.fonts, assets, meta, theme, brand, { styleProfile: profile, lang: 'th' });
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const issues = await auditCoverDom(page, { fontFamily: 'TH Sarabun New' });
      const p0 = issues.filter((i) => i.severity === 'P0');
      assert.equal(p0.length, 0, `${variant} cover should pass auditCoverDom with 0 P0 issues, got: ${JSON.stringify(p0)}`);
    }

    // Floating .role-pill box must trigger P0 COVER_FLOATING_ROLE_BOX_DISALLOWED
    await page.setContent(
      '<!DOCTYPE html><html><body><div class="cover-wrap"><div class="role-pill">บทบาท: ผู้ดูแลระบบ</div><h1>คู่มือ</h1></div></body></html>',
      { waitUntil: 'load' }
    );
    const badIssues = await auditCoverDom(page, { fontFamily: 'TH Sarabun New' });
    assert.ok(
      badIssues.some((i) => i.severity === 'P0' && i.code === 'COVER_FLOATING_ROLE_BOX_DISALLOWED'),
      `Expected P0 COVER_FLOATING_ROLE_BOX_DISALLOWED, got: ${JSON.stringify(badIssues)}`
    );
  } finally {
    await browser.close();
  }
});
