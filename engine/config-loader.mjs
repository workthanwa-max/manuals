import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveStyleProfile } from './style-profile.mjs';

/**
 * Mixes a #RRGGBB hex color toward white (#FFFFFF) by `ratio` (0..1)
 * to generate harmonious soft backgrounds and borders automatically.
 */
export function mixHexWithWhite(hex, ratio = 0.9) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return '#F8FAFC';
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const mix = (c) => Math.round(c + (255 - c) * ratio);
  const toHex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}

export function parseViewport(str, fallback = { width: 390, height: 844 }) {
  const m = String(str || '').trim().match(/^(\d+)\s*[xX×]\s*(\d+)$/);
  if (!m) return { ...fallback };
  return { width: Number(m[1]), height: Number(m[2]) };
}

function parseBool(val, fallback = true) {
  if (val === undefined || val === null || val === '') return fallback;
  const norm = String(val).trim().toLowerCase();
  if (['true', 'yes', '1', 'on'].includes(norm)) return true;
  if (['false', 'no', '0', 'off'].includes(norm)) return false;
  return fallback;
}

function parseNum(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(String(val).trim());
  return Number.isFinite(n) ? n : fallback;
}

function splitMarkdownRow(line) {
  const raw = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let cur = '';
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '\\' && raw[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (raw[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += raw[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isSeparatorRow(line) {
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
}

function extractTables(lines) {
  const tables = [];
  let i = 0;
  let inFence = false;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      i++;
      continue;
    }
    if (inFence) {
      i++;
      continue;
    }

    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isSeparatorRow(lines[i + 1])
    ) {
      const headers = splitMarkdownRow(trimmed).map((h) => h.toLowerCase());
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|') && !lines[i].trim().startsWith('```')) {
        const vals = splitMarkdownRow(lines[i]);
        const rowObj = {};
        headers.forEach((h, idx) => {
          rowObj[h] = vals[idx] !== undefined ? vals[idx] : '';
        });
        rows.push(rowObj);
        i++;
      }
      tables.push({ headers, rows });
      continue;
    }
    i++;
  }
  return tables;
}

function buildRoleTheme(primaryColor, accentColor) {
  const primary = /^#[0-9a-fA-F]{6}$/.test(String(primaryColor || '').trim())
    ? String(primaryColor).trim()
    : '#0F4C5C';
  const accent = /^#[0-9a-fA-F]{6}$/.test(String(accentColor || '').trim())
    ? String(accentColor).trim()
    : primary;
  return {
    primary,
    accent,
    soft: mixHexWithWhite(primary, 0.93),
    border: mixHexWithWhite(primary, 0.72),
    phoneBorder: '#94A3B8',
  };
}

/**
 * Parses a `manual-config.md` Markdown string into a structured configuration object.
 */
export function parseManualConfigMd(markdownText) {
  const lines = String(markdownText || '').split(/\r?\n/);
  const kv = {};
  let inFence = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('>') || trimmed.startsWith('|')) {
      continue;
    }

    const m = trimmed.match(/^(?:[-*]\s+)?`?([a-zA-Z_][a-zA-Z0-9_]*)`?\s*=\s*(.*)$/);
    if (m) {
      const key = m[1].trim().toLowerCase();
      const val = m[2].trim();
      kv[key] = val;
    }
  }

  // Apply convenient shorthand aliases
  if (!kv.production_url && kv.url) kv.production_url = kv.url;
  if (!kv.brand_name && kv.brand) kv.brand_name = kv.brand;
  if (!kv.language && kv.lang) kv.language = kv.lang;
  if (!kv.font_family && kv.font) kv.font_family = kv.font;
  if (kv.logo) {
    if (kv.logo.toLowerCase().endsWith('.svg')) {
      if (!kv.logo_svg) kv.logo_svg = kv.logo;
    } else if (!kv.logo_png) {
      kv.logo_png = kv.logo;
    }
  }

  const language = ['en', 'th'].includes((kv.language || '').toLowerCase())
    ? kv.language.toLowerCase()
    : 'th';
  const isEn = language === 'en';

  const brandName = kv.brand_name || 'My Application';
  const defaultLayout = ['auto', 'mobile', 'desktop'].includes((kv.default_layout || '').toLowerCase())
    ? kv.default_layout.toLowerCase()
    : 'auto';
  const defaultViewport = parseViewport(kv.default_viewport, { width: 390, height: 844 });
  const safeAreaTop = parseNum(kv.safe_area_top, 64);
  const safeAreaBottom = parseNum(kv.safe_area_bottom, 766);

  const tables = extractTables(lines);
  const roles = [];
  const hygieneReplacements = [];
  const contactLines = [];

  for (const tbl of tables) {
    const hSet = new Set(tbl.headers);
    if (hSet.has('key') && (hSet.has('cover_title') || hSet.has('role_badge') || hSet.has('role_label') || hSet.has('role_name'))) {
      for (const r of tbl.rows) {
        const cleanKey = String(r.key || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
        if (!cleanKey) continue;
        const layout = ['auto', 'mobile', 'desktop'].includes((r.layout || '').toLowerCase())
          ? r.layout.toLowerCase()
          : defaultLayout;
        const vpFallback = layout === 'desktop' ? { width: 1280, height: 800 } : defaultViewport;
        const viewport = r.viewport ? parseViewport(r.viewport, vpFallback) : vpFallback;
        const primaryColor = r.primary_color || '#0F4C5C';
        const accentColor = r.accent_color || primaryColor;
        const safeFileKey = cleanKey.replace(/[^a-zA-Z0-9_-]/g, '_');

        const roleValue = r.role_label || r.role_name || r.role_badge || '';
        roles.push({
          key: cleanKey,
          roleBadge: roleValue || (isEn ? `Role: ${cleanKey}` : `บทบาท: ${cleanKey}`),
          coverTitle: r.cover_title || (isEn ? `${brandName} User Manual` : `คู่มือการใช้งานระบบ ${brandName}`),
          coverSubtitle: r.cover_subtitle || '',
          targetAudience: r.target_audience || '',
          theme: buildRoleTheme(primaryColor, accentColor),
          layout,
          viewport,
          safeArea:
            layout === 'desktop' || viewport.width > viewport.height
              ? { top: 40, bottom: viewport.height - 48 }
              : { top: safeAreaTop, bottom: safeAreaBottom },
          loginPath: r.login_path || '/login',
          loginUser: r.login_user || '',
          loginPass: r.login_pass || '',
          outputFilename:
            r.output_filename ||
            (isEn ? `${brandName.replace(/\s+/g, '_')}_Manual_${safeFileKey}.pdf` : `คู่มือการใช้งาน_${safeFileKey}.pdf`),
        });
      }
    } else if (hSet.has('find') && hSet.has('replace_with')) {
      for (const r of tbl.rows) {
        if (r.find) {
          hygieneReplacements.push([r.find, r.replace_with ?? '']);
        }
      }
    } else if (hSet.has('channel') && hSet.has('value')) {
      for (const r of tbl.rows) {
        if (r.channel || r.value) {
          contactLines.push({ label: r.channel || '', value: r.value || '' });
        }
      }
    }
  }

  if (roles.length === 0) {
    roles.push({
      key: 'user',
      roleBadge: isEn ? 'Role: User' : 'บทบาท: ผู้ใช้งาน',
      coverTitle: isEn ? `${brandName} User Manual` : `คู่มือการใช้งานระบบ ${brandName}`,
      coverSubtitle: isEn ? 'Standard Operations Guide' : 'ฉบับคู่มือปฏิบัติงานมาตรฐาน',
      targetAudience: isEn ? 'Application users' : 'ผู้ใช้งานระบบ',
      theme: buildRoleTheme('#0F4C5C', '#0E7490'),
      layout: defaultLayout,
      viewport: defaultViewport,
      safeArea: { top: safeAreaTop, bottom: safeAreaBottom },
      loginPath: '/login',
      loginUser: '',
      loginPass: '',
      outputFilename: isEn ? `${brandName.replace(/\s+/g, '_')}_Manual_user.pdf` : 'คู่มือการใช้งาน_user.pdf',
    });
  }

  const stylePresetRaw = (kv.style_preset || 'editorial-guidebook').trim().toLowerCase();
  const pageSizeRaw = (kv.page_size || 'A4').trim().toUpperCase();
  const colorModeRaw = (kv.color_mode || 'brand').trim().toLowerCase();
  const hasBackCoverKey = Object.prototype.hasOwnProperty.call(kv, 'back_cover') && kv.back_cover !== '';
  const styleProfile = resolveStyleProfile(
    {
      preset: stylePresetRaw,
      colorMode: colorModeRaw,
      page: { format: pageSizeRaw },
      ...(hasBackCoverKey ? { backCover: { enabled: parseBool(kv.back_cover, true) } } : {}),
    },
    { defaultPreset: 'editorial-guidebook' }
  );

  return {
    brand: {
      name: brandName,
      tagline: kv.brand_tagline || '',
      eyebrow: kv.eyebrow || 'USER MANUAL & STANDARD OPERATING GUIDE',
      productionUrl: kv.production_url || 'https://app.example.com',
      urlCaption: kv.url_caption || (isEn ? 'Production URL:' : 'เว็บไซต์ระบบจริง (Production URL):'),
    },
    assets: {
      fontsDir: kv.fonts_dir || 'assets/fonts',
      logoPngPath: kv.logo_png || '',
      logoSvgPath: kv.logo_svg || '',
    },
    styleProfile,
    styleProfilePath: kv.style_profile || '',
    referenceDir: kv.reference_dir || 'reference-manuals',
    language,
    fontFamily: kv.font_family || 'TH Sarabun New',
    docCodePrefix: kv.doc_code_prefix || 'MAN-APP',
    version: kv.version || 'v1.0',
    versionLabel: kv.version_label || (isEn ? 'Document Version:' : 'เวอร์ชันเอกสาร:'),
    date: kv.date || new Date().toISOString().slice(0, 10),
    docControl: {
      owner: kv.doc_owner || '',
      reviewer: kv.doc_reviewer || '',
      approver: kv.doc_approver || '',
      status: kv.doc_status || '',
      classification: kv.doc_classification || '',
      scope: kv.doc_scope || '',
      requirements: (kv.doc_requirements || '').split(/[;；]/).map((x) => x.trim()).filter(Boolean),
    },
    outputDir: kv.output_dir || '.',
    playwrightPath: kv.playwright_path || '',
    capture: {
      baseUrl: kv.local_url || 'http://localhost:5173',
      defaultLayout,
      viewport: defaultViewport,
      safeArea: { top: safeAreaTop, bottom: safeAreaBottom },
      deviceScaleFactor: parseNum(kv.device_scale_factor, 2),
      autoUrlHygiene: parseBool(kv.auto_url_hygiene, true),
      strictOverlapGate: parseBool(kv.strict_overlap_gate, true),
      writeAuditReport: parseBool(kv.write_audit_report, true),
      bottomNavSelector: kv.bottom_nav_selector || 'nav[data-bottom-nav]',
      previewDpi: parseNum(kv.preview_dpi, 150),
      hygieneReplacements,
    },
    roles,
    contactLines:
      contactLines.length > 0
        ? contactLines
        : [{ label: isEn ? 'Production URL' : 'เว็บไซต์ระบบจริง', value: kv.production_url || 'https://app.example.com' }],
    notes: {
      dbCleanupNote: kv.db_cleanup_note || '',
      pdpaDbCheckNote: kv.pdpa_db_check_note || '',
      specialInstructions: kv.special_instructions || '',
    },
  };
}

/**
 * Reads and parses a `manual-config.md` file from disk.
 */
export async function loadManualConfigMd(filePath) {
  const resolved = path.resolve(filePath);
  const raw = await readFile(resolved, 'utf8');
  return { config: parseManualConfigMd(raw), configPath: resolved };
}
