import {
  buildAppendicesHtml,
  buildChapterBanner,
  buildFoundationChapterHtml,
  buildFrontMatterHtml,
  buildGlossaryChapterHtml,
  buildLoginIntroHtml,
} from '../../../../../engine/components.mjs';
import { renderScreenBlock } from '../../../../../engine/layout-styles.mjs';
import { BRAND, USER_THEME } from './config.mjs';

export const USER_META = {
  docCode: 'MAN-DEMO-01',
  versionCode: 'v1.0',
  version: 'v1.0',
  date: '2026-12-11',
  publishedDate: '2026-12-11',
  viewportNote: 'Mobile Portrait (390x844)',
  roleBadge: 'Role: Standard User',
  coverTitle: 'Demo App User Manual',
  coverSubtitle: 'Quick-Start & Daily Operations Guide',
  coverDescription: 'Step-by-step visual guide covering sign-in and core daily workflows.',
  targetAudience: 'All registered application users',
  coverHighlights: [
    { title: 'Fast Onboarding', text: 'Sign in and configure your profile in under 2 minutes.' },
    { title: 'Visual Callouts', text: 'Every screen highlights exact buttons with numbered badges.' },
    { title: 'Built-in FAQ', text: 'Quick answers and direct URL shortcuts at the back.' },
  ],
};

export const USER_TOC_TEMPLATE = [
  { id: 'doc-control', label: 'Document Control & PDPA Notice', level: 1 },
  { id: 'preface', label: 'Preface & Symbols', level: 1 },
  { id: 'toc', label: 'Table of Contents', level: 1 },
  { id: 'ch-1', label: 'Chapter 1: What is Demo App?', level: 1 },
  { id: 'ch-2', label: 'Chapter 2: Glossary & Key Symbols', level: 1 },
  { id: 'ch-3', label: 'Chapter 3: Getting Started & Daily Workflow', level: 1 },
  { id: 'user-login', label: '3.1 Signing In', level: 2 },
  { id: 'user-home', label: '3.2 Home Dashboard', level: 2 },
  { id: 'app-a', label: 'Appendix A: FAQ', level: 1 },
  { id: 'app-b', label: 'Appendix B: Quick URLs', level: 1 },
  { id: 'app-c', label: 'Appendix C: Security & Contact', level: 1 },
];

const GENERIC_ECOSYSTEM_SVG = `
  <svg viewBox="0 0 720 175" style="width:100%; height:auto; border:1px solid #CBD5E1; border-radius:10px; background:#F8FAFC;">
    <rect x="28" y="28" width="195" height="118" rx="12" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2"/>
    <text x="125" y="66" text-anchor="middle" font-family="TH Sarabun New, sans-serif" font-size="22" font-weight="700" fill="#1E3A8A">End User</text>
    <text x="125" y="96" text-anchor="middle" font-family="TH Sarabun New, sans-serif" font-size="16" fill="#334155">Submit requests</text>
    <text x="125" y="120" text-anchor="middle" font-family="TH Sarabun New, sans-serif" font-size="16" fill="#334155">Track live status</text>

    <rect x="262" y="28" width="195" height="118" rx="12" fill="#ECFDF5" stroke="#059669" stroke-width="2"/>
    <text x="360" y="66" text-anchor="middle" font-family="TH Sarabun New, sans-serif" font-size="22" font-weight="700" fill="#064E3B">Operator</text>
    <text x="360" y="96" text-anchor="middle" font-family="TH Sarabun New, sans-serif" font-size="16" fill="#334155">Process daily tasks</text>
    <text x="360" y="120" text-anchor="middle" font-family="TH Sarabun New, sans-serif" font-size="16" fill="#334155">Verify submissions</text>

    <rect x="496" y="28" width="195" height="118" rx="12" fill="#F8FAFC" stroke="#475569" stroke-width="2"/>
    <text x="593" y="66" text-anchor="middle" font-family="TH Sarabun New, sans-serif" font-size="22" font-weight="700" fill="#0F172A">Administrator</text>
    <text x="593" y="96" text-anchor="middle" font-family="TH Sarabun New, sans-serif" font-size="16" fill="#334155">Manage accounts</text>
    <text x="593" y="120" text-anchor="middle" font-family="TH Sarabun New, sans-serif" font-size="16" fill="#334155">Review audit reports</text>

    <line x1="224" y1="87" x2="258" y2="87" stroke="#475569" stroke-width="2.2" />
    <line x1="458" y1="87" x2="492" y2="87" stroke="#475569" stroke-width="2.2" />
    <polygon points="254,81 263,87 254,93" fill="#475569" />
    <polygon points="488,81 497,87 488,93" fill="#475569" />
  </svg>
`;

export function buildUserBodyHtml({ manifestMap, tocWithPages, capturesRoot, viewport, layout, lang }) {
  const s = (opts) =>
    renderScreenBlock(opts, manifestMap, USER_THEME, {
      capturesRoot,
      viewport,
      layout,
      lang,
      labels: {
        urlLabel: 'Screen URL:',
        captionPrefix: 'Figure: ',
        tipLabel: 'Tip:',
        warningLabel: 'Warning:',
      },
    });

  const frontMatter = buildFrontMatterHtml({
    brand: BRAND,
    meta: USER_META,
    tocEntries: tocWithPages,
    revisionHistory: [{ version: 'v1.0', date: '2026-12-11', summary: 'Initial release' }],
    pdpaNotice: 'All screenshots use sanitized sample data for training purposes only.',
    prefaceIntro: 'Follow each numbered callout from top to bottom for fast onboarding.',
    symbolsTable: [
      { symbol: 'Red Box [1..N]', desc: 'Exact interactive control highlighted on the screen.' },
      { symbol: 'Screen URL', desc: 'Direct route path in the live web application.' },
    ],
    beginnerTip: 'Keep the Quick URL table in Appendix B handy for direct navigation.',
    labels: {
      docControlKicker: 'Document Control',
      docControlTitle: 'Document Details & Privacy Notice',
      topicCol: 'Field',
      detailCol: 'Details',
      revisionTitle: 'Revision History',
      prefaceKicker: 'Introduction',
      prefaceTitle: 'How to Read This Manual',
      symbolsTitle: 'Conventions Used',
      tocKicker: 'Contents',
      tocTitle: 'Table of Contents',
    },
  });

  const ch1 = buildFoundationChapterHtml({
    id: 'ch-1',
    kicker: 'Chapter 1 · System Overview',
    title: 'What is Demo App and How Do Roles Work Together?',
    introHtml:
      '<strong>Demo App</strong> streamlines daily mobile and web operations into a unified workflow connecting end users, operators, and administrators.',
    diagramTitle: 'Role Ecosystem Overview',
    diagramSvg: GENERIC_ECOSYSTEM_SVG,
    benefitsTitle: 'Key Benefits for Your Role',
    benefitsHtml: `
      <li><strong>Fast Daily Actions:</strong> Complete core workflows in a few taps from mobile or desktop.</li>
      <li><strong>Clear Status Tracking:</strong> Always see real-time progress without manual follow-ups.</li>
    `,
  });

  const ch2 = buildGlossaryChapterHtml({
    id: 'ch-2',
    kicker: 'Chapter 2 · Terminology',
    title: 'Glossary & Key Terms',
    intro: 'Common terms displayed throughout the user interface.',
    items: [
      ['Dashboard', 'The main home screen showing primary actions and summary metrics.'],
      ['Session', 'Your active authenticated login state in the browser.'],
    ],
  });

  const loginIntro = buildLoginIntroHtml({
    productionUrl: BRAND.productionUrl,
    loginPath: '/login',
    title: 'Preparing Your Account & Signing In',
    roleAccountHint: 'registered phone number or email',
    roleSubtitle: 'Keep your password confidential and sign out on shared devices',
    tips: 'Add this web app to your mobile home screen for one-tap access.',
    tipsTitle: 'Mobile Shortcut Tip:',
    passwordWarningTitle: 'Password Security:',
  });

  const ch3 = `
    <section class="chapter-start" id="ch-3">
      ${buildChapterBanner({ kicker: 'Chapter 3 · Getting Started', title: 'Sign In and Navigate the Home Screen' })}
      ${loginIntro}
      ${s({
        id: 'user-login',
        captureFile: 'captures/user/01_login.png',
        title: '3.1 Signing In',
        displayUrl: 'https://demo.example.com/login',
        caption: 'Application sign-in screen',
        summary: 'Enter your registered account credentials to access your dashboard.',
        steps: [
          { title: 'Enter phone or email', detail: 'Type your registered identifier.' },
          { title: 'Enter password', detail: 'Type your account password.' },
          { title: 'Tap Sign In', detail: 'Wait briefly while your session loads.' },
        ],
      })}
      ${s({
        id: 'user-home',
        captureFile: 'captures/user/02_home.png',
        title: '3.2 Home Dashboard',
        displayUrl: 'https://demo.example.com/home',
        caption: 'Main mobile workspace',
        summary: 'Access primary daily actions and switch tabs using the bottom navigation bar.',
        steps: [
          { title: 'Tap Primary Action', detail: 'Start the main daily workflow.' },
          { title: 'Use Bottom Navigation', detail: 'Switch between core sections anytime.' },
        ],
      })}
    </section>
  `;

  const appendices = buildAppendicesHtml({
    brand: BRAND,
    faqs: [{ q: 'What if I forget my password?', a: 'Contact your system administrator to reset your credentials.' }],
    quickUrls: [
      { name: 'Sign In', path: '/login', desc: 'Account login page' },
      { name: 'Home', path: '/home', desc: 'Main dashboard' },
    ],
    contactTitle: 'Support Contact',
    contactLines: [{ label: 'Support Portal', value: 'https://demo.example.com/support' }],
    labels: {
      faqKicker: 'Appendix A',
      faqTitle: 'Frequently Asked Questions (FAQ)',
      faqQPrefix: 'Q:',
      faqAPrefix: 'A:',
      urlsKicker: 'Appendix B',
      urlsTitle: 'Quick URL Reference Table',
      urlsIntro: 'Bookmark or print these direct application links for quick access.',
      urlsNameCol: 'Screen',
      urlsUrlCol: 'Production URL',
      urlsDescCol: 'Purpose',
      secKicker: 'Appendix C',
      secTitle: 'Security Guidelines & Support Contact',
      secHeading: 'Account Security Best Practices',
      contactCol: 'Channel',
      contactValueCol: 'Details',
    },
  });

  return frontMatter + ch1 + ch2 + ch3 + appendices;
}
