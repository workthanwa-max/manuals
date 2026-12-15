import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderRoleContentMjs } from './scaffold-content.mjs';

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
  dynamicSafeArea: true,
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

export const STYLE_PROFILE = ${JSON.stringify(config.styleProfile || { preset: 'editorial-guidebook' }, null, 2)};

export const REFERENCE_DIR = ${makeRootExpr(config.referenceDir || 'reference-manuals')};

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
    // Optional: Authenticate before capturing protected screens if needed.`;

      return `export const ${fnName} = {
  key: ${JSON.stringify(r.key)},
  viewport: ${JSON.stringify(r.viewport)},
  safeArea: ${JSON.stringify(r.safeArea)},
  async setup({ mockApi, mockImage, relativeIso, state }) {
    // Optional: register route mocks (mockApi / mockImage) or demo fixtures without mutating the local DB.
    return state;
  },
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
  CONTACT_LINES,
  OUT_DIR,
  PLAYWRIGHT_PATH,
  REFERENCE_DIR,
  ROOT_DIR,
  STYLE_PROFILE,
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
  styleProfile: STYLE_PROFILE,
  styleProfilePath: path.join(SPEC_DIR, 'style-profile.json'),
  referenceDir: REFERENCE_DIR,
  contactLines: CONTACT_LINES,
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
