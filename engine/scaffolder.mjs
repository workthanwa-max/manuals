import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ENGINE_DIR = path.dirname(fileURLToPath(import.meta.url));

function toCamel(str) {
  const clean = String(str).replace(/[^a-zA-Z0-9]+(.)/g, (_, chr) => chr.toUpperCase());
  const normalized = clean.replace(/[^a-zA-Z0-9]/g, '');
  if (!normalized) return 'role';
  return /^[0-9]/.test(normalized) ? `r${normalized}` : normalized[0].toLowerCase() + normalized.slice(1);
}

function toUpperSnake(str) {
  return String(str)
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase() || 'ROLE';
}

function toImportRel(fromDir, toTarget) {
  const rel = path.relative(fromDir, toTarget).replace(/\\/g, '/');
  if (!rel) return '.';
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function resolveFromProjectRoot(projectRoot, targetPath) {
  if (!targetPath) return null;
  if (path.isAbsolute(targetPath)) return targetPath;
  return path.resolve(projectRoot, targetPath);
}

function renderConfigMjs({ config, projectRoot, outDir }) {
  const relToProjectRoot = toImportRel(outDir, projectRoot);
  const makeRootExpr = (val) => {
    if (!val) return 'null';
    if (path.isAbsolute(val)) return JSON.stringify(val);
    const parts = val.replace(/\\/g, '/').split('/').filter((p) => p && p !== '.');
    if (parts.length === 0) return 'ROOT_DIR';
    return `path.join(ROOT_DIR, ${parts.map((p) => JSON.stringify(p)).join(', ')})`;
  };

  const themesObj = {};
  for (const r of config.roles) {
    themesObj[r.key] = r.theme;
  }

  return `import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SPEC_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(SPEC_DIR, ${JSON.stringify(relToProjectRoot)});
export const OUT_DIR = ${makeRootExpr(config.outputDir)};

export const BRAND = ${JSON.stringify(config.brand, null, 2)};

export const ASSET_CONFIG = {
  fontsDir: ${makeRootExpr(config.assets.fontsDir)},
  logoPngPath: ${makeRootExpr(config.assets.logoPngPath)},
  logoSvgPath: ${makeRootExpr(config.assets.logoSvgPath)},
};

export const THEMES = ${JSON.stringify(themesObj, null, 2)};

export const CAPTURE_CONFIG = {
  baseUrl: process.env.MANUAL_BASE_URL || ${JSON.stringify(config.capture.baseUrl)},
  viewport: ${JSON.stringify(config.capture.viewport)},
  safeArea: ${JSON.stringify(config.capture.safeArea)},
  deviceScaleFactor: ${JSON.stringify(config.capture.deviceScaleFactor)},
  reducedMotion: 'reduce',
  autoUrlHygiene: ${JSON.stringify(config.capture.autoUrlHygiene)},
  strictOverlapGate: ${JSON.stringify(config.capture.strictOverlapGate)},
  writeAuditReport: ${JSON.stringify(config.capture.writeAuditReport)},
  hygieneReplacements: ${JSON.stringify(config.capture.hygieneReplacements, null, 2)},
  audit: {
    bottomNavSelector: ${JSON.stringify(config.capture.bottomNavSelector)},
    maxBottomNavLabelHeight: 24,
  },
};

export const CONTACT_LINES = ${JSON.stringify(config.contactLines, null, 2)};

export const WORKFLOW_NOTES = ${JSON.stringify(config.notes, null, 2)};

export const PLAYWRIGHT_PATH = ${JSON.stringify(config.playwrightPath || '')};
`;
}

function renderFlowsMjs({ config }) {
  const flowBlocks = config.roles
    .map((r) => {
      const fnName = `${toCamel(r.key)}Flow`;
      const isDesktop = r.layout === 'desktop' || r.viewport.width > r.viewport.height;
      const homeTarget = isDesktop
        ? `{ label: ${JSON.stringify(config.language === 'en' ? 'Main workspace area' : 'พื้นที่ทำงานหลัก')}, locate: (p) => p.locator('main, [data-testid="primary-action"], h1').first() }`
        : `{ label: ${JSON.stringify(config.language === 'en' ? 'Primary action card' : 'การ์ดเมนูหลัก')}, locate: (p) => p.locator('[data-testid="primary-action"], main, h1').first() }`;

      const loginBlock =
        r.loginUser && r.loginPass
          ? `
    await loginWithForm(page, baseUrl, ${JSON.stringify(r.loginPath)}, ${JSON.stringify(r.loginUser)}, ${JSON.stringify(r.loginPass)});`
          : `
    // TODO: Authenticate before capturing protected screens if needed.`;

      return `export const ${fnName} = {
  key: ${JSON.stringify(r.key)},
  viewport: ${JSON.stringify(r.viewport)},
  safeArea: ${JSON.stringify(r.safeArea)},
  async run({ page, baseUrl, capture, state }) {
    await capture('01_login', ${JSON.stringify(r.loginPath)}, [
      { label: ${JSON.stringify(config.language === 'en' ? 'Account identifier input' : 'ช่องกรอกบัญชีผู้ใช้')}, locate: (p) => p.locator('input:not([type="password"]):visible').first() },
      { label: ${JSON.stringify(config.language === 'en' ? 'Password input' : 'ช่องกรอกรหัสผ่าน')}, locate: (p) => p.locator('input[type="password"]:visible').first() },
      { label: ${JSON.stringify(config.language === 'en' ? 'Sign In button' : 'ปุ่มเข้าสู่ระบบ')}, locate: (p) => p.locator('button[type="submit"], button').last() },
    ]);${loginBlock}

    await capture('02_home', '/home', [
      ${homeTarget},
    ]);

    return state;
  },
  async cleanup(state) {
    // ${config.notes.dbCleanupNote || 'Remove any temporary test records created during capture.'}
  },
};`;
    })
    .join('\n\n');

  return `async function loginWithForm(page, baseUrl, loginPath, identifier, password) {
  await page.goto(\`\${baseUrl}\${loginPath}\`, { waitUntil: 'networkidle' });
  const idInput = page.locator('input:not([type="password"]):visible').first();
  const pwInput = page.locator('input[type="password"]:visible').first();
  if (await idInput.isVisible().catch(() => false)) {
    await idInput.fill(identifier);
  }
  if (await pwInput.isVisible().catch(() => false)) {
    await pwInput.fill(password);
  }
  const submitBtn = page.locator('button[type="submit"], button').last();
  if (await submitBtn.isVisible().catch(() => false)) {
    await Promise.all([
      page.waitForLoadState('networkidle').catch(() => {}),
      submitBtn.click(),
    ]);
  }
  await page.waitForTimeout(400);
}

${flowBlocks}
`;
}

function renderRoleContentMjs({ role, config, engineRel }) {
  const isEn = config.language === 'en';
  const upperKey = toUpperSnake(role.key);
  const camelKey = toCamel(role.key);
  const capKey = camelKey[0].toUpperCase() + camelKey.slice(1);
  const docCode = `${config.docCodePrefix}-${upperKey}-01`;
  const viewportNote =
    role.layout === 'desktop' || role.viewport.width > role.viewport.height
      ? `Desktop Web (${role.viewport.width}x${role.viewport.height})`
      : `Mobile Portrait (${role.viewport.width}x${role.viewport.height})`;

  const meta = {
    docCode,
    versionCode: config.version,
    version: config.version,
    versionLabel: config.versionLabel,
    date: config.date,
    publishedDate: config.date,
    viewportNote,
    roleBadge: role.roleBadge,
    roleThai: role.targetAudience || role.roleBadge,
    coverTitle: role.coverTitle,
    coverSubtitle: role.coverSubtitle,
    coverDescription: isEn
      ? `Step-by-step operations manual for ${role.targetAudience || role.roleBadge}.`
      : `คู่มือปฏิบัติงานฉบับมาตรฐานสำหรับ${role.targetAudience || role.roleBadge} ครอบคลุมขั้นตอนการทำงานจริงทุกหน้าจอ`,
    targetAudience: role.targetAudience || role.roleBadge,
    coverHighlights: isEn
      ? [
          { title: 'Quick Start', text: 'Sign in and begin core tasks within minutes.' },
          { title: 'Visual Guides', text: 'Every screen includes numbered callouts matching exact steps.' },
          { title: 'Ready Reference', text: 'Includes glossary, FAQ, and quick URL shortcuts.' },
        ]
      : [
          { title: 'เริ่มต้นใช้งานไว', text: 'เข้าสู่ระบบและเริ่มปฏิบัติงานจริงได้ทันที' },
          { title: 'ภาพประกอบชัดเจน', text: 'ชี้จุดปุ่มกดด้วยตัวเลข 1-2-3 ตรงตามขั้นตอนจริง' },
          { title: 'ครบจบในเล่มเดียว', text: 'มีคำศัพท์ FAQ และตารางลิงก์ทางลัดท้ายเล่ม' },
        ],
  };

  const tocTemplate = isEn
    ? [
        { id: 'doc-control', label: 'Document Control & PDPA Notice', level: 1 },
        { id: 'preface', label: 'Preface & Visual Symbols', level: 1 },
        { id: 'toc', label: 'Table of Contents', level: 1 },
        { id: 'ch-1', label: `Chapter 1: What is ${config.brand.name}?`, level: 1 },
        { id: 'ch-2', label: 'Chapter 2: Glossary & Key Terms', level: 1 },
        { id: 'ch-3', label: 'Chapter 3: Getting Started & Daily Workspace', level: 1 },
        { id: `${role.key}-login`, label: '3.1 Signing In', level: 2 },
        { id: `${role.key}-home`, label: '3.2 Home Workspace', level: 2 },
        { id: 'app-a', label: 'Appendix A: FAQ', level: 1 },
        { id: 'app-b', label: 'Appendix B: Quick URLs', level: 1 },
        { id: 'app-c', label: 'Appendix C: Security & Support Contact', level: 1 },
      ]
    : [
        { id: 'doc-control', label: 'ข้อมูลควบคุมเอกสารและคำชี้แจง PDPA', level: 1 },
        { id: 'preface', label: 'คำนำและวิธีใช้งานคู่มือ', level: 1 },
        { id: 'toc', label: 'สารบัญ', level: 1 },
        { id: 'ch-1', label: `บทที่ 1: ${config.brand.name} คืออะไร?`, level: 1 },
        { id: 'ch-2', label: 'บทที่ 2: คำศัพท์และสัญลักษณ์ที่ใช้บ่อย', level: 1 },
        { id: 'ch-3', label: 'บทที่ 3: การเริ่มต้นใช้งานและหน้าจอหลัก', level: 1 },
        { id: `${role.key}-login`, label: '3.1 การเข้าสู่ระบบ', level: 2 },
        { id: `${role.key}-home`, label: '3.2 หน้าจอหลักและเมนูการทำงาน', level: 2 },
        { id: 'app-a', label: 'ภาคผนวก ก: คำถามที่พบบ่อย (FAQ)', level: 1 },
        { id: 'app-b', label: 'ภาคผนวก ข: ตารางสรุปทางลัด URL ทั้งหมด', level: 1 },
        { id: 'app-c', label: 'ภาคผนวก ค: ความปลอดภัยและช่องทางติดต่อ', level: 1 },
      ];

  const prodBase = config.brand.productionUrl.replace(/\/$/, '');

  return `import {
  buildAppendicesHtml,
  buildChapterBanner,
  buildFoundationChapterHtml,
  buildFrontMatterHtml,
  buildGlossaryChapterHtml,
  buildLoginIntroHtml,
} from ${JSON.stringify(`${engineRel}/components.mjs`)};
import { renderScreenBlock } from ${JSON.stringify(`${engineRel}/layout-styles.mjs`)};
import { BRAND, CONTACT_LINES, THEMES } from './config.mjs';

export const ${upperKey}_THEME = THEMES[${JSON.stringify(role.key)}];

export const ${upperKey}_META = ${JSON.stringify(meta, null, 2)};

export const ${upperKey}_TOC_TEMPLATE = ${JSON.stringify(tocTemplate, null, 2)};

const ECOSYSTEM_SVG = \`
  <svg viewBox="0 0 720 175" style="width:100%; height:auto; border:1px solid #CBD5E1; border-radius:10px; background:#F8FAFC;">
    <rect x="28" y="28" width="195" height="118" rx="12" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2"/>
    <text x="125" y="66" text-anchor="middle" font-family="${config.fontFamily}, sans-serif" font-size="20" font-weight="700" fill="#1E3A8A">${isEn ? 'End User' : 'ผู้ใช้งานทั่วไป'}</text>
    <text x="125" y="96" text-anchor="middle" font-family="${config.fontFamily}, sans-serif" font-size="15" fill="#334155">${isEn ? 'Create requests' : 'ใช้งานบริการหลัก'}</text>
    <text x="125" y="120" text-anchor="middle" font-family="${config.fontFamily}, sans-serif" font-size="15" fill="#334155">${isEn ? 'Track live status' : 'ติดตามสถานะ'}</text>

    <rect x="262" y="28" width="195" height="118" rx="12" fill="#ECFDF5" stroke="#059669" stroke-width="2"/>
    <text x="360" y="66" text-anchor="middle" font-family="${config.fontFamily}, sans-serif" font-size="20" font-weight="700" fill="#064E3B">${isEn ? 'Operator' : 'เจ้าหน้าที่ / ทีมงาน'}</text>
    <text x="360" y="96" text-anchor="middle" font-family="${config.fontFamily}, sans-serif" font-size="15" fill="#334155">${isEn ? 'Process daily tasks' : 'ปฏิบัติงานประจำวัน'}</text>
    <text x="360" y="120" text-anchor="middle" font-family="${config.fontFamily}, sans-serif" font-size="15" fill="#334155">${isEn ? 'Verify submissions' : 'ตรวจสอบและอนุมัติ'}</text>

    <rect x="496" y="28" width="195" height="118" rx="12" fill="#F8FAFC" stroke="#475569" stroke-width="2"/>
    <text x="593" y="66" text-anchor="middle" font-family="${config.fontFamily}, sans-serif" font-size="20" font-weight="700" fill="#0F172A">${isEn ? 'Administrator' : 'ผู้ดูแลระบบ'}</text>
    <text x="593" y="96" text-anchor="middle" font-family="${config.fontFamily}, sans-serif" font-size="15" fill="#334155">${isEn ? 'Manage permissions' : 'ตั้งค่าบัญชีและสิทธิ์'}</text>
    <text x="593" y="120" text-anchor="middle" font-family="${config.fontFamily}, sans-serif" font-size="15" fill="#334155">${isEn ? 'Review reports' : 'สรุปรายงานภาพรวม'}</text>

    <line x1="224" y1="87" x2="258" y2="87" stroke="#475569" stroke-width="2.2" />
    <line x1="458" y1="87" x2="492" y2="87" stroke="#475569" stroke-width="2.2" />
    <polygon points="254,81 263,87 254,93" fill="#475569" />
    <polygon points="488,81 497,87 488,93" fill="#475569" />
  </svg>
\`;

export function build${capKey}BodyHtml({ manifestMap, tocWithPages, capturesRoot, viewport, layout, lang }) {
  const s = (opts) =>
    renderScreenBlock(opts, manifestMap, ${upperKey}_THEME, {
      capturesRoot,
      viewport,
      layout,
      lang,
    });

  const frontMatter = buildFrontMatterHtml({
    brand: BRAND,
    meta: ${upperKey}_META,
    tocEntries: tocWithPages,
    revisionHistory: [
      {
        version: ${JSON.stringify(config.version)},
        date: ${JSON.stringify(config.date)},
        summary: ${JSON.stringify(isEn ? 'Initial release' : 'จัดทำคู่มือฉบับมาตรฐานครั้งแรก')},
      },
    ],
    pdpaNotice: ${JSON.stringify(
      isEn
        ? 'All screenshots and sample accounts shown in this manual use sanitized demonstration data.'
        : 'ภาพหน้าจอ ชื่อบัญชี หมายเลขโทรศัพท์ และข้อมูลทั้งหมดในเอกสารฉบับนี้เป็นข้อมูลสาธิตที่คัดกรองและปกปิดข้อมูลส่วนบุคคลเรียบร้อยแล้ว'
    )},
    prefaceIntro: ${JSON.stringify(
      isEn
        ? `This manual guides ${role.targetAudience || role.roleBadge} through daily workflows step by step.`
        : `คู่มือฉบับนี้จัดทำขึ้นเพื่อเป็นแนวทางปฏิบัติจริงสำหรับ ${role.targetAudience || role.roleBadge} ในการใช้งานระบบ ${config.brand.name}`
    )},
    symbolsTable: [
      {
        symbol: ${JSON.stringify(isEn ? 'Screen URL Bar' : 'แถบ URL หน้าจอ')},
        desc: ${JSON.stringify(isEn ? 'Live route address for direct browser navigation.' : 'ที่อยู่หน้าเว็บจริงสำหรับเปิดใช้งานหรืออ้างอิง')},
      },
      {
        symbol: ${JSON.stringify(isEn ? 'Red Numbered Boxes [1..N]' : 'กรอบสีแดงและตัวเลข 1 2 3')},
        desc: ${JSON.stringify(isEn ? 'Interactive UI targets aligned 1-to-1 with the numbered steps.' : 'จุดปุ่มกดหรือช่องกรอกสำคัญบนหน้าจอ เรียงตรงกับคำอธิบายทีละขั้น')},
      },
    ],
    beginnerTip: ${JSON.stringify(
      isEn
        ? 'Read Chapters 1–2 first, then jump directly to any workflow or use Appendix B.'
        : 'แนะนำให้อ่านบทที่ 1 และบทที่ 2 เพื่อทำความเข้าใจภาพรวมก่อน แล้วเปิดใช้ตารางลิงก์ทางลัดในภาคผนวก ข ได้ทันที'
    )},
    labels: ${
      isEn
        ? JSON.stringify({
            docControlKicker: 'Document Control',
            docControlTitle: 'Document Details & PDPA Notice',
            topicCol: 'Field',
            detailCol: 'Details',
            docTitleLabel: 'Document Title',
            docCodeLabel: 'Document Code / Version',
            publishedLabel: 'Published Date',
            urlLabel: 'Production URL',
            audienceLabel: 'Target Audience',
            viewportLabel: 'Reference Viewport',
            revisionTitle: 'Revision History',
            versionCol: 'Version',
            dateCol: 'Date',
            summaryCol: 'Summary',
            pdpaTitle: 'PDPA Notice:',
            prefaceKicker: 'Introduction',
            prefaceTitle: 'How to Use This Manual',
            symbolsTitle: 'Conventions & Visual Symbols',
            symbolCol: 'Element',
            symbolDescCol: 'Meaning',
            beginnerTipTitle: 'Beginner Tip:',
            tocKicker: 'Contents',
            tocTitle: 'Table of Contents',
          })
        : '{}'
    },
  });

  const ch1 = buildFoundationChapterHtml({
    id: 'ch-1',
    kicker: ${JSON.stringify(isEn ? 'Chapter 1 · System Overview' : 'บทที่ 1 · ความเข้าใจพื้นฐาน')},
    title: ${JSON.stringify(isEn ? `What is ${config.brand.name}?` : `${config.brand.name} คืออะไร และทำงานร่วมกันอย่างไร?`)},
    introHtml: ${JSON.stringify(
      isEn
        ? `<strong>${config.brand.name}</strong> unifies daily operations across user roles in one platform.`
        : `<strong>${config.brand.name}</strong> คือแพลตฟอร์มดิจิทัลที่ช่วยเชื่อมโยงการทำงานของทุกบทบาทเข้าด้วยกันอย่างเป็นระบบ`
    )},
    diagramTitle: ${JSON.stringify(isEn ? 'Role Ecosystem Diagram' : 'แผนภาพความเชื่อมโยงระหว่างบทบาทในระบบ')},
    diagramSvg: ECOSYSTEM_SVG,
    benefitsTitle: ${JSON.stringify(isEn ? 'Key Benefits for Your Role' : 'ประโยชน์หลักที่บทบาทของคุณได้รับ')},
    benefitsHtml: ${JSON.stringify(
      isEn
        ? '<li><strong>Guided Workflows:</strong> Complete tasks cleanly with fewer errors.</li><li><strong>Clear Tracking:</strong> Monitor statuses and history transparently.</li>'
        : '<li><strong>ปฏิบัติงานตามขั้นตอนได้รวดเร็ว:</strong> ลดความผิดพลาดและลดขั้นตอนซ้ำซ้อน</li><li><strong>ติดตามผลย้อนหลังได้โปร่งใส:</strong> ตรวจสอบข้อมูลและสถานะงานได้ตลอดเวลา</li>'
    )},
  });

  const ch2 = buildGlossaryChapterHtml({
    id: 'ch-2',
    kicker: ${JSON.stringify(isEn ? 'Chapter 2 · Key Terms' : 'บทที่ 2 · ความรู้ก่อนเริ่มใช้งาน')},
    title: ${JSON.stringify(isEn ? 'Glossary & Terminology' : 'คำศัพท์และสัญลักษณ์ที่ใช้บ่อยในระบบ')},
    intro: ${JSON.stringify(
      isEn
        ? 'Key terms you will encounter while using the application.'
        : 'คำศัพท์สำคัญที่พบบ่อยบนหน้าจอเพื่อให้ใช้งานได้อย่างเข้าใจตรงกัน'
    )},
    items: ${JSON.stringify(
      isEn
        ? [
            [config.brand.name, 'Core web platform described in this manual.'],
            ['Dashboard', 'Main landing workspace after signing in.'],
          ]
        : [
            [config.brand.name, 'ระบบหลักที่ใช้ปฏิบัติงานตามคู่มือฉบับนี้'],
            ['หน้าหลัก (Dashboard)', 'หน้าจอแรกหลังเข้าสู่ระบบที่รวมเมนูด่วนและสถานะสำคัญ'],
          ]
    )},
  });

  const loginIntro = buildLoginIntroHtml({
    productionUrl: BRAND.productionUrl,
    loginPath: ${JSON.stringify(role.loginPath)},
    title: ${JSON.stringify(isEn ? 'Account Preparation & Sign In' : 'การเตรียมบัญชีและเข้าสู่ระบบ')},
    roleAccountHint: ${JSON.stringify(isEn ? 'assigned account credentials' : 'บัญชีผู้ใช้งานที่ได้รับจากผู้ดูแลระบบ')},
    roleSubtitle: ${JSON.stringify(
      isEn
        ? 'Keep your credentials confidential and sign out after use on shared devices'
        : 'เก็บรักษารหัสผ่านเป็นความลับและออกจากระบบทุกครั้งเมื่อใช้อุปกรณ์ร่วมกัน'
    )},
    tips: ${JSON.stringify(
      isEn
        ? 'Bookmark the production URL for one-click access.'
        : 'แนะนำให้บันทึกหน้าเข้าสู่ระบบไว้ในหน้าจอหลักมือถือหรือบุ๊กมาร์กเบราว์เซอร์'
    )},
    tipsTitle: ${JSON.stringify(isEn ? 'Quick Access Tip:' : 'วิธีเพิ่มไอคอนเว็บไว้หน้าจอมือถือ:')},
    passwordWarningTitle: ${JSON.stringify(isEn ? 'Password Security:' : 'ความปลอดภัยด้านรหัสผ่าน:')},
  });

  const ch3 = \`
    <section class="chapter-start" id="ch-3">
      \${buildChapterBanner({
        kicker: ${JSON.stringify(isEn ? 'Chapter 3 · Getting Started' : 'บทที่ 3 · การเริ่มต้นใช้งาน')},
        title: ${JSON.stringify(isEn ? 'Sign In & Daily Workspace' : 'การเข้าสู่ระบบและหน้าจอหลัก')},
      })}
      \${loginIntro}
      \${s({
        id: ${JSON.stringify(`${role.key}-login`)},
        captureFile: ${JSON.stringify(`captures/${role.key}/01_login.png`)},
        title: ${JSON.stringify(isEn ? '3.1 Signing In' : '3.1 การเข้าสู่ระบบ')},
        displayUrl: ${JSON.stringify(`${prodBase}${role.loginPath}`)},
        caption: ${JSON.stringify(isEn ? 'Sign-in screen' : 'หน้าจอเข้าสู่ระบบ')},
        summary: ${JSON.stringify(
          isEn
            ? 'Enter your account credentials to open your workspace.'
            : 'กรอกบัญชีผู้ใช้และรหัสผ่านที่ได้รับเพื่อเข้าสู่หน้าจอทำงานหลัก'
        )},
        steps: ${JSON.stringify(
          isEn
            ? [
                { title: 'Enter account identifier', detail: 'Type your registered username, phone, or email.' },
                { title: 'Enter password', detail: 'Type your password accurately.' },
                { title: 'Click Sign In', detail: 'Wait briefly while your workspace loads.' },
              ]
            : [
                { title: 'กรอกบัญชีผู้ใช้งาน', detail: 'พิมพ์ชื่อผู้ใช้ เบอร์โทร หรืออีเมลที่ลงทะเบียนไว้' },
                { title: 'กรอกรหัสผ่าน', detail: 'พิมพ์รหัสผ่านให้ถูกต้อง' },
                { title: 'แตะปุ่ม "เข้าสู่ระบบ"', detail: 'รอสักครู่ ระบบจะนำเข้าสู่หน้าแรกของบทบาททันที' },
              ]
        )},
      })}
      \${s({
        id: ${JSON.stringify(`${role.key}-home`)},
        captureFile: ${JSON.stringify(`captures/${role.key}/02_home.png`)},
        title: ${JSON.stringify(isEn ? '3.2 Home Workspace' : '3.2 หน้าจอหลักและเมนูการทำงาน')},
        displayUrl: ${JSON.stringify(`${prodBase}/home`)},
        caption: ${JSON.stringify(isEn ? 'Main workspace screen' : 'หน้าจอหลักสำหรับเริ่มปฏิบัติงาน')},
        summary: ${JSON.stringify(
          isEn
            ? 'Use the main workspace cards to start daily operations.'
            : 'เลือกเมนูงานหลักจากหน้าแรกเพื่อเริ่มต้นปฏิบัติงานประจำวัน'
        )},
        steps: ${JSON.stringify(
          isEn
            ? [{ title: 'Select primary action', detail: 'Click the main card to start your daily workflow.' }]
            : [{ title: 'เลือกงานหลักที่ต้องการทำ', detail: 'แตะการ์ดเมนูหลักเพื่อเริ่มต้นขั้นตอนการทำงาน' }]
        )},
      })}
    </section>
  \`;

  const appendices = buildAppendicesHtml({
    brand: BRAND,
    faqs: ${JSON.stringify(
      isEn
        ? [{ q: 'What if I forget my password?', a: 'Contact your system administrator for a password reset.' }]
        : [{ q: 'หากลืมรหัสผ่านต้องทำอย่างไร?', a: 'ติดต่อผู้ดูแลระบบหรือศูนย์ช่วยเหลือเพื่อขอรีเซ็ตรหัสผ่านใหม่' }]
    )},
    quickUrls: ${JSON.stringify(
      isEn
        ? [
            { name: 'Sign In', path: role.loginPath, desc: 'Account authentication page' },
            { name: 'Home', path: '/home', desc: 'Main role workspace' },
          ]
        : [
            { name: 'เข้าสู่ระบบ', path: role.loginPath, desc: 'หน้าเข้าสู่ระบบ' },
            { name: 'หน้าหลัก', path: '/home', desc: 'หน้าจอหลักของบทบาท' },
          ]
    )},
    contactTitle: ${JSON.stringify(isEn ? 'Support & Contact Channels' : 'ช่องทางติดต่อผู้ดูแลระบบ')},
    contactLines: CONTACT_LINES,
    labels: ${
      isEn
        ? JSON.stringify({
            faqKicker: 'Appendix A',
            faqTitle: 'Frequently Asked Questions (FAQ)',
            faqQPrefix: 'Q:',
            faqAPrefix: 'A:',
            urlsKicker: 'Appendix B',
            urlsTitle: 'Quick URL Reference Table',
            urlsIntro: 'Direct production URLs for quick daily access.',
            urlsNameCol: 'Screen',
            urlsUrlCol: 'Production URL',
            urlsDescCol: 'Purpose',
            secKicker: 'Appendix C',
            secTitle: 'Security Guidelines & Support Contact',
            secHeading: 'Account Security Best Practices',
            contactCol: 'Channel',
            contactValueCol: 'Details',
          })
        : '{}'
    },
  });

  return frontMatter + ch1 + ch2 + ch3 + appendices;
}
`;
}

function renderIndexMjs({ config }) {
  const flowImports = config.roles.map((r) => `${toCamel(r.key)}Flow`).join(', ');
  const contentImports = config.roles
    .map((r) => {
      const u = toUpperSnake(r.key);
      const cap = toCamel(r.key)[0].toUpperCase() + toCamel(r.key).slice(1);
      return `import {
  ${u}_META,
  ${u}_THEME,
  ${u}_TOC_TEMPLATE,
  build${cap}BodyHtml,
} from './content-${r.key}.mjs';`;
    })
    .join('\n');

  const manualsArray = config.roles
    .map((r) => {
      const u = toUpperSnake(r.key);
      const cap = toCamel(r.key)[0].toUpperCase() + toCamel(r.key).slice(1);
      return `    {
      name: ${JSON.stringify(r.key)},
      layout: ${JSON.stringify(r.layout)},
      viewport: ${JSON.stringify(r.viewport)},
      meta: ${u}_META,
      theme: ${u}_THEME,
      tocTemplate: ${u}_TOC_TEMPLATE,
      buildBodyFn: build${cap}BodyHtml,
      outputFilename: ${JSON.stringify(r.outputFilename)},
      lang: ${JSON.stringify(config.language)},
    }`;
    })
    .join(',\n');

  return `import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ASSET_CONFIG,
  BRAND,
  CAPTURE_CONFIG,
  OUT_DIR,
  PLAYWRIGHT_PATH,
  ROOT_DIR,
} from './config.mjs';
import { ${flowImports} } from './flows.mjs';
${contentImports}

const SPEC_DIR = path.dirname(fileURLToPath(import.meta.url));

export default {
  rootDir: ROOT_DIR,
  outDir: OUT_DIR,
  capturesRoot: OUT_DIR,
  manifestPath: path.join(SPEC_DIR, 'annotations-manifest.json'),
  playwrightPath: PLAYWRIGHT_PATH || undefined,
  brand: BRAND,
  assets: ASSET_CONFIG,
  fontFamily: ${JSON.stringify(config.fontFamily)},
  lang: ${JSON.stringify(config.language)},
  capture: {
    ...CAPTURE_CONFIG,
    capturesDir: path.join(OUT_DIR, 'captures'),
    flows: [${flowImports}],
  },
  manuals: [
${manualsArray}
  ],
};
`;
}

/**
 * Generates a starter `manual-spec/` folder from a parsed `manual-config.md`.
 */
export async function scaffoldSpecFromConfig(
  parsedConfig,
  { outDir, configPath, engineDir = DEFAULT_ENGINE_DIR, force = false } = {}
) {
  const projectRoot = configPath ? path.dirname(path.resolve(configPath)) : process.cwd();
  const resolvedOutDir = path.resolve(outDir || path.join(projectRoot, 'manual-spec'));
  const resolvedEngineDir = path.resolve(engineDir);

  if (existsSync(resolvedOutDir) && !force) {
    const existing = await readdir(resolvedOutDir);
    if (existing.length > 0) {
      throw new Error(
        `Target spec directory "${resolvedOutDir}" is not empty. Pass \`--force\` to overwrite.`
      );
    }
  }

  await mkdir(resolvedOutDir, { recursive: true });
  const engineRel = toImportRel(resolvedOutDir, resolvedEngineDir);

  const files = [
    {
      path: path.join(resolvedOutDir, 'config.mjs'),
      content: renderConfigMjs({ config: parsedConfig, projectRoot, outDir: resolvedOutDir }),
    },
    {
      path: path.join(resolvedOutDir, 'flows.mjs'),
      content: renderFlowsMjs({ config: parsedConfig }),
    },
    ...parsedConfig.roles.map((role) => ({
      path: path.join(resolvedOutDir, `content-${role.key}.mjs`),
      content: renderRoleContentMjs({ role, config: parsedConfig, engineRel }),
    })),
    {
      path: path.join(resolvedOutDir, 'index.mjs'),
      content: renderIndexMjs({ config: parsedConfig }),
    },
  ];

  for (const f of files) {
    await writeFile(f.path, f.content, 'utf8');
  }

  return {
    outDir: resolvedOutDir,
    files: files.map((f) => f.path),
    resolvedPaths: {
      projectRoot,
      fontsDir: resolveFromProjectRoot(projectRoot, parsedConfig.assets.fontsDir),
    },
  };
}
