import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const MODULE_CANDIDATES = ['playwright', 'playwright-core'];

function tryRequire(req, target) {
  try {
    return req(target);
  } catch (err) {
    if (err && err.code === 'MODULE_NOT_FOUND') {
      return null;
    }
    throw err;
  }
}

function tryRequireFromContext(contextPath) {
  if (!contextPath) return null;
  const resolved = path.resolve(contextPath);
  const anchor = existsSync(resolved) && !resolved.endsWith('.json') && !resolved.endsWith('.js') && !resolved.endsWith('.mjs')
    ? path.join(resolved, 'package.json')
    : resolved;
  let req;
  try {
    req = createRequire(anchor);
  } catch {
    return null;
  }
  for (const mod of MODULE_CANDIDATES) {
    const loaded = tryRequire(req, mod);
    if (loaded) return loaded;
  }
  return null;
}

/**
 * Dynamically resolves Playwright without hardcoding project-specific paths.
 * Resolution order:
 * 1. Explicit `playwrightPath` argument
 * 2. `process.env.PLAYWRIGHT_PATH`
 * 3. `specPath` directory/node_modules
 * 4. `process.cwd()` node_modules
 * 5. Engine module's own node_modules
 */
export function loadPlaywright({ playwrightPath, specPath } = {}) {
  const localReq = createRequire(import.meta.url);
  const explicitPath = playwrightPath || process.env.PLAYWRIGHT_PATH;

  if (explicitPath) {
    const resolved = path.resolve(explicitPath);
    const loaded = tryRequire(localReq, resolved);
    if (loaded) return loaded;
    throw new Error(
      `Could not load Playwright from explicit path "${resolved}". Check that the path points to an installed playwright package.`
    );
  }

  const fromSpec = tryRequireFromContext(specPath);
  if (fromSpec) return fromSpec;

  const fromCwd = tryRequireFromContext(path.join(process.cwd(), 'package.json'));
  if (fromCwd) return fromCwd;

  for (const mod of MODULE_CANDIDATES) {
    const loaded = tryRequire(localReq, mod);
    if (loaded) return loaded;
  }

  throw new Error(
    'Playwright could not be resolved. Install it in your project (`npm i -D playwright`) or pass `--playwright-path <path>` / `PLAYWRIGHT_PATH`.'
  );
}
