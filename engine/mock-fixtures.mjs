import { readFile } from 'node:fs/promises';
import path from 'node:path';

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

function escapeSvgText(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a crisp, self-contained SVG placeholder image that renders with
 * naturalWidth > 0 without external network dependencies.
 */
export function buildPlaceholderSvg({
  width = 400,
  height = 300,
  label = 'Sample Preview',
  sublabel = '',
  bgColor = '#F1F5F9',
  accentColor = '#0F4C5C',
  fgColor = '#334155',
} = {}) {
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);
  const titleSize = Math.max(14, Math.min(28, Math.round(Math.min(width, height) * 0.08)));
  const subSize = Math.max(11, Math.round(titleSize * 0.65));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${bgColor}" />
  <rect x="12" y="12" width="${Math.max(10, width - 24)}" height="${Math.max(10, height - 24)}" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2" />
  <circle cx="${cx}" cy="${Math.round(cy - titleSize * 1.1)}" r="${Math.round(titleSize * 0.9)}" fill="${accentColor}" opacity="0.14" />
  <rect x="${Math.round(cx - titleSize * 0.45)}" y="${Math.round(cy - titleSize * 1.55)}" width="${Math.round(titleSize * 0.9)}" height="${Math.round(titleSize * 0.9)}" rx="4" fill="${accentColor}" />
  <text x="${cx}" y="${Math.round(cy + titleSize * 0.8)}" text-anchor="middle" font-family="sans-serif" font-size="${titleSize}" font-weight="700" fill="${fgColor}">${escapeSvgText(label)}</text>
  ${sublabel ? `<text x="${cx}" y="${Math.round(cy + titleSize * 1.8)}" text-anchor="middle" font-family="sans-serif" font-size="${subSize}" fill="#64748B">${escapeSvgText(sublabel)}</text>` : ''}
</svg>`;
}

/**
 * Returns an ISO-8601 timestamp shifted by `offsetMs` from now (useful for
 * realistic countdown timers in mocked API payloads).
 */
export function relativeIso(offsetMs = 3600_000) {
  return new Date(Date.now() + offsetMs).toISOString();
}

function methodMatches(expected, actual) {
  if (!expected) return true;
  const list = Array.isArray(expected) ? expected : [expected];
  const norm = String(actual || 'GET').toUpperCase();
  return list.some((m) => String(m).toUpperCase() === norm);
}

/**
 * Creates a safe Playwright route-mocking toolkit scoped to a BrowserContext (or Page)
 * so capture flows can simulate demo data, images, and countdowns without mutating a DB.
 */
export function createMockToolkit(target) {
  const registered = [];

  async function mockApi(urlPattern, responseOrHandler, options = {}) {
    const { status = 200, method, headers = {} } = options;
    const routeHandler = async (route) => {
      const request = route.request();
      if (!methodMatches(method, request.method())) {
        await route.fallback();
        return;
      }

      if (typeof responseOrHandler === 'function') {
        const result = await responseOrHandler(route, request);
        if (result !== undefined) {
          await route.fulfill({
            status,
            contentType: 'application/json; charset=utf-8',
            headers,
            body: JSON.stringify(result),
          });
        }
        return;
      }

      await route.fulfill({
        status,
        contentType: 'application/json; charset=utf-8',
        headers,
        body: JSON.stringify(responseOrHandler),
      });
    };

    await target.route(urlPattern, routeHandler);
    registered.push({ urlPattern, routeHandler });
  }

  async function mockImage(urlPattern, options = {}) {
    let cachedBody = null;
    let contentType = options.contentType || null;

    if (options.buffer) {
      cachedBody = options.buffer;
      contentType = contentType || 'image/png';
    } else if (options.filePath) {
      cachedBody = await readFile(options.filePath);
      const ext = path.extname(options.filePath).toLowerCase();
      contentType = contentType || MIME_BY_EXT[ext] || 'application/octet-stream';
    } else {
      const svg = typeof options.svg === 'string' ? options.svg : buildPlaceholderSvg(options);
      cachedBody = Buffer.from(svg, 'utf8');
      contentType = contentType || 'image/svg+xml; charset=utf-8';
    }

    const routeHandler = async (route) => {
      await route.fulfill({
        status: options.status ?? 200,
        contentType,
        headers: options.headers || {},
        body: cachedBody,
      });
    };

    await target.route(urlPattern, routeHandler);
    registered.push({ urlPattern, routeHandler });
  }

  async function registerRawBodyMock(item) {
    const routeHandler = async (route) => {
      if (!methodMatches(item.method, route.request().method())) {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: item.status ?? 200,
        contentType: item.contentType || 'text/plain; charset=utf-8',
        headers: item.headers || {},
        body: item.body,
      });
    };
    await target.route(item.url, routeHandler);
    registered.push({ urlPattern: item.url, routeHandler });
  }

  async function applyMocks(mocks = []) {
    if (!Array.isArray(mocks)) return;
    for (const item of mocks) {
      if (!item || !item.url) continue;
      if (item.image) {
        await mockImage(item.url, item.image === true ? {} : item.image);
      } else if (typeof item.handler === 'function') {
        await mockApi(item.url, item.handler, item);
      } else if (Object.prototype.hasOwnProperty.call(item, 'json')) {
        await mockApi(item.url, item.json, item);
      } else if (Object.prototype.hasOwnProperty.call(item, 'body')) {
        await registerRawBodyMock(item);
      }
    }
  }

  async function clearMocks() {
    while (registered.length > 0) {
      const { urlPattern, routeHandler } = registered.pop();
      await target.unroute(urlPattern, routeHandler).catch(() => {});
    }
  }

  return { mockApi, mockImage, applyMocks, clearMocks, relativeIso, buildPlaceholderSvg };
}
