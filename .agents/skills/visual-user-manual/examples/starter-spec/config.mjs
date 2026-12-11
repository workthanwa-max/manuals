import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SPEC_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(SPEC_DIR, '..');

export const BRAND = {
  name: 'Demo App',
  tagline: 'Sample Mobile-First Web Application',
  eyebrow: 'USER MANUAL & OPERATIONS GUIDE',
  productionUrl: 'https://demo.example.com',
  urlCaption: 'Production URL:',
};

export const ASSET_CONFIG = {
  fontsDir: path.join(ROOT_DIR, 'assets', 'fonts'),
  // Optional brand logos:
  // logoPngPath: path.join(ROOT_DIR, 'assets', 'brand', 'icon-192.png'),
};

export const USER_THEME = {
  primary: '#1D4ED8',
  accent: '#0F766E',
  soft: '#EFF6FF',
  border: '#BFDBFE',
  phoneBorder: '#94A3B8',
};

export const CAPTURE_CONFIG = {
  baseUrl: process.env.MANUAL_BASE_URL || 'http://127.0.0.1:3000',
  viewport: { width: 390, height: 844 },
  safeArea: { top: 64, bottom: 766 },
  deviceScaleFactor: 2,
  reducedMotion: 'reduce',
  // Dual-URL scrubbing (baseUrl -> brand.productionUrl) runs automatically when autoUrlHygiene !== false.
  // Add project-specific PII replacements (test names, sample phone numbers, etc.) below:
  hygieneReplacements: [
    ['0812345678', '08X-XXX-5678'],
    ['test-user@example.com', 'sample.user@example.com'],
  ],
  audit: {
    bottomNavSelector: 'nav[data-bottom-nav]',
    maxBottomNavLabelHeight: 24,
  },
};
