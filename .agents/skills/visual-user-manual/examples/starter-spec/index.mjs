import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_CONFIG, BRAND, CAPTURE_CONFIG, ROOT_DIR, USER_THEME } from './config.mjs';
import { USER_META, USER_TOC_TEMPLATE, buildUserBodyHtml } from './content.mjs';
import { userFlow } from './flows.mjs';

const SPEC_DIR = path.dirname(fileURLToPath(import.meta.url));

export default {
  rootDir: ROOT_DIR,
  outDir: ROOT_DIR,
  capturesRoot: ROOT_DIR,
  manifestPath: path.join(SPEC_DIR, 'annotations-manifest.json'),
  brand: BRAND,
  assets: ASSET_CONFIG,
  fontFamily: 'TH Sarabun New',
  lang: 'en',
  capture: {
    ...CAPTURE_CONFIG,
    capturesDir: path.join(ROOT_DIR, 'captures'),
    flows: [userFlow],
  },
  manuals: [
    {
      name: 'user',
      layout: 'auto',
      meta: USER_META,
      theme: USER_THEME,
      tocTemplate: USER_TOC_TEMPLATE,
      buildBodyFn: buildUserBodyHtml,
      outputFilename: 'Demo_App_User_Manual.pdf',
      lang: 'en',
      labels: { pageLabel: 'Page' },
    },
  ],
};
