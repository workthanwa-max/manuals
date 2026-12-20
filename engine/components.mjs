import { escapeHtml } from './layout-styles.mjs';
import { resolveStyleProfile } from './style-profile.mjs';

export function buildChapterBanner({ kicker, title, subtitle = '', leadSummary = '', styleProfile = null }) {
  const profile = resolveStyleProfile(styleProfile, { defaultPreset: 'classic-formal' });
  const isEditorial = profile.chapter.openerStyle === 'editorial-lead';

  if (isEditorial) {
    return `
      <div class="chapter-banner is-editorial">
        ${kicker ? `<p class="chapter-kicker">${escapeHtml(kicker)}</p>` : ''}
        <h1 class="chapter-title">${escapeHtml(title)}</h1>
        ${subtitle ? `<p class="chapter-subtitle">${escapeHtml(subtitle)}</p>` : ''}
        ${leadSummary ? `<p class="chapter-lead">${escapeHtml(leadSummary)}</p>` : ''}
      </div>
    `;
  }

  return `
    <div class="chapter-banner">
      ${kicker ? `<p class="chapter-kicker">${escapeHtml(kicker)}</p>` : ''}
      <h1 class="chapter-title">${escapeHtml(title)}</h1>
    </div>
  `;
}

export function buildChapterSectionHtml({
  id,
  kicker,
  title,
  subtitle = '',
  leadSummary = '',
  bodyHtml = '',
  pageBreak = true,
  styleProfile = null,
}) {
  const cls = pageBreak ? 'chapter-start' : 'no-page-break';
  const idAttr = id ? ` id="${escapeHtml(id)}"` : '';
  return `
    <section class="${cls}"${idAttr}>
      ${buildChapterBanner({ kicker, title, subtitle, leadSummary, styleProfile })}
      ${bodyHtml}
    </section>
  `;
}

/**
 * Renders a full-page editorial Part Divider (left accent swatch + bold/light display heading).
 * Tagged with `data-part-divider="true"` so sparse-page QA treats it as an intentional divider page.
 */
export function buildPartDividerHtml({ id = '', kicker = '', title, subtitle = '', accentColor = '' }) {
  const idAttr = id ? ` id="${escapeHtml(id)}"` : '';
  const swatchStyle = accentColor ? ` style="background: ${escapeHtml(accentColor)};"` : '';
  return `
    <section class="part-divider" data-part-divider="true"${idAttr}>
      <div class="part-divider-swatch"${swatchStyle}></div>
      <div>
        ${kicker ? `<p class="part-divider-kicker">${escapeHtml(kicker)}</p>` : ''}
        <h1 class="part-divider-title">${escapeHtml(title)}</h1>
        ${subtitle ? `<p class="part-divider-subtitle">${escapeHtml(subtitle)}</p>` : ''}
      </div>
    </section>
  `;
}

/**
 * Renders a color-coded Comparison / Role Matrix table (inspired by Office2016 GuideBook).
 * `columns`: array of `{ label, color? }` (excluding the first feature column)
 * `rows`: array of `{ feature, values: Array<boolean | string> }`
 */
export function buildComparisonMatrixHtml({
  title = '',
  subtitle = '',
  featureColLabel = 'คุณลักษณะ / สิทธิ์การใช้งาน',
  columns = [],
  rows = [],
  defaultHeaderColor = '#0F4C5C',
}) {
  const headerCells = [
    `<th style="background: ${escapeHtml(defaultHeaderColor)}; width: 40%;">${escapeHtml(featureColLabel)}</th>`,
    ...columns.map(
      (col) =>
        `<th style="background: ${escapeHtml(col.color || defaultHeaderColor)};">${escapeHtml(col.label)}</th>`
    ),
  ].join('');

  const bodyRows = rows
    .map((row) => {
      const cells = (row.values || []).map((val) => {
        if (val === true) return '<td><span class="matrix-dot" aria-label="Yes"></span></td>';
        if (val === false || val === null || val === undefined || val === '') return '<td>—</td>';
        return `<td>${escapeHtml(String(val))}</td>`;
      });
      return `<tr><td>${escapeHtml(row.feature)}</td>${cells.join('')}</tr>`;
    })
    .join('\n');

  return `
    <div class="comparison-matrix">
      ${title ? `<h2 class="comparison-matrix-title">${escapeHtml(title)}</h2>` : ''}
      ${subtitle ? `<p class="comparison-matrix-subtitle">${escapeHtml(subtitle)}</p>` : ''}
      <table class="matrix-table">
        <thead><tr>${headerCells}</tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
    </div>
  `;
}

function buildTocSectionHtml({ tocEntries, labels, profile, theme }) {
  const isEditorialToc = profile.toc.style === 'editorial-ruled';
  if (isEditorialToc) {
    const accentPrimary = theme?.primary || '#0F4C5C';
    const accentSecondary = theme?.accent || '#0E7490';
    const accentSoft = theme?.border || '#CBD5E1';
    const tocRows = tocEntries
      .map((entry) => {
        const isChapter = entry.level === 1;
        const marker = isChapter
          ? (profile.toc.showBulletSquare ? '<span class="toc-sq"></span>' : '')
          : '<span class="toc-bullet"></span>';
        return `
        <a class="toc-row ${isChapter ? 'is-chapter' : 'is-section'}" href="#${escapeHtml(entry.id)}">
          <span class="toc-label-wrap">${marker}<span class="toc-label">${escapeHtml(entry.label)}</span></span>
          <span class="toc-page">${entry.page ?? '00'}</span>
        </a>`;
      })
      .join('\n');

    return `
    <section class="chapter-start" id="toc">
      <div class="toc-editorial-head">
        <h1 class="toc-editorial-title">${escapeHtml(labels.tocTitleEditorial || labels.tocTitle)}</h1>
        ${
          profile.toc.showAccentStrip
            ? `<div class="toc-accent-strip" aria-hidden="true">
          <span style="background:${escapeHtml(accentPrimary)};"></span>
          <span style="background:${escapeHtml(accentSecondary)};"></span>
          <span style="background:${escapeHtml(accentSoft)};"></span>
        </div>`
            : ''
        }
      </div>
      <div class="toc-list is-editorial">
        ${tocRows}
      </div>
    </section>`;
  }

  const tocRows = tocEntries
    .map(
      (entry) => `
      <a class="toc-row ${entry.level === 1 ? 'is-chapter' : 'is-section'}" href="#${escapeHtml(entry.id)}">
        <span class="toc-label">${escapeHtml(entry.label)}</span>
        <span class="toc-dots"></span>
        <span class="toc-page">${entry.page ?? '00'}</span>
      </a>`
    )
    .join('\n');

  return `
    <section class="chapter-start" id="toc">
      ${buildChapterBanner({ kicker: labels.tocKicker, title: labels.tocTitle, styleProfile: profile })}
      <div class="toc-list">
        ${tocRows}
      </div>
    </section>`;
}

/**
 * Renders Document Control, Revision History, PDPA Notice, Preface, and Table of Contents.
 * Supports both `full-iso` (3 separate front-matter pages) and `compact-colophon` (sleek
 * 1-page Colophon & Reading Guide + Editorial Ruled TOC).
 */
export function buildFrontMatterHtml({
  brand = {},
  meta = {},
  tocEntries = [],
  revisionHistory = [],
  pdpaNotice = '',
  prefaceIntro = '',
  symbolsTable = [],
  beginnerTip = '',
  labels = {},
  styleProfile = null,
  theme = null,
}) {
  const profile = resolveStyleProfile(styleProfile, { defaultPreset: 'classic-formal' });
  const l = {
    docControlKicker: 'ข้อมูลควบคุมเอกสารและข้อกำหนดการใช้งาน',
    docControlTitle: 'รายละเอียดเอกสารและคำชี้แจงด้านข้อมูลส่วนบุคคล (PDPA)',
    colophonTitle: 'ข้อมูลเอกสารและแนวทางการอ่านคู่มือ',
    topicCol: 'หัวข้อ',
    detailCol: 'รายละเอียด',
    docTitleLabel: 'ชื่อเอกสาร',
    docCodeLabel: 'รหัสเอกสาร / รุ่น',
    publishedLabel: 'วันที่เผยแพร่',
    urlLabel: 'เว็บไซต์ระบบจริง',
    audienceLabel: 'กลุ่มเป้าหมาย',
    viewportLabel: 'ขนาดหน้าจออ้างอิง',
    revisionTitle: 'ประวัติการปรับปรุงเอกสาร (Revision History)',
    versionCol: 'เวอร์ชัน',
    dateCol: 'วันที่',
    summaryCol: 'สรุปการปรับปรุง',
    authorCol: 'ผู้แก้ไข',
    ownerLabel: 'ผู้จัดทำ / เจ้าของเอกสาร',
    reviewerLabel: 'ผู้ตรวจสอบ',
    approverLabel: 'ผู้อนุมัติ',
    statusLabel: 'สถานะเอกสาร',
    classificationLabel: 'ระดับชั้นความลับ',
    scopeTitle: 'วัตถุประสงค์และขอบเขตของคู่มือ',
    requirementsTitle: 'ข้อกำหนดก่อนเริ่มใช้งาน',
    pdpaTitle: 'คำชี้แจงตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA Notice):',
    prefaceKicker: 'บทนำและแนวทางการอ่านคู่มือ',
    prefaceTitle: 'คำนำและวิธีใช้งานคู่มือเล่มนี้ให้เข้าใจเร็ว',
    symbolsTitle: 'ความหมายของสัญลักษณ์และแถบข้อมูลในคู่มือ',
    symbolCol: 'สัญลักษณ์ / องค์ประกอบ',
    symbolDescCol: 'ความหมายและวิธีดูประกอบ',
    beginnerTipTitle: 'คำแนะนำสำหรับผู้เริ่มต้น:',
    tocKicker: 'สารบัญเนื้อหา',
    tocTitle: 'สารบัญ (Table of Contents)',
    tocTitleEditorial: 'สารบัญ',
    ...labels,
  };

  const hasAuthor = revisionHistory.some((r) => r.author);
  const revisionRows = revisionHistory
    .map(
      (r) =>
        `<tr><td><strong>${escapeHtml(r.version)}</strong></td><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.summary)}</td>${hasAuthor ? `<td>${escapeHtml(r.author || '')}</td>` : ''}</tr>`
    )
    .join('\n');

  const extraControlRows = [
    [l.ownerLabel, meta.owner],
    [l.reviewerLabel, meta.reviewer],
    [l.approverLabel, meta.approver],
    [l.statusLabel, meta.status],
    [l.classificationLabel, meta.classification],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td><strong>${escapeHtml(k)}</strong></td><td>${escapeHtml(v)}</td></tr>`)
    .join('\n');
  const requirementsList = Array.isArray(meta.requirements) ? meta.requirements.filter(Boolean) : [];
  const scopeHtml =
    meta.scope || requirementsList.length > 0
      ? `${meta.scope ? `<h2 class="section-title">${escapeHtml(l.scopeTitle)}</h2><p>${escapeHtml(meta.scope)}</p>` : ''}${
          requirementsList.length > 0
            ? `<h2 class="section-title">${escapeHtml(l.requirementsTitle)}</h2><ul class="clean-list">${requirementsList
                .map((r) => `<li>${escapeHtml(r)}</li>`)
                .join('')}</ul>`
            : ''
        }`
      : '';

  const symbolRows = symbolsTable
    .map(
      (s) =>
        `<tr><td>${s.symbolHtml ?? `<strong>${escapeHtml(s.symbol)}</strong>`}</td><td>${s.descHtml ?? escapeHtml(s.desc)}</td></tr>`
    )
    .join('\n');

  const tocSection = buildTocSectionHtml({ tocEntries, labels: l, profile, theme });

  if (profile.frontMatter.mode === 'compact-colophon') {
    return `
      <section id="doc-control" class="colophon-sheet">
        ${buildChapterBanner({
          kicker: l.docControlKicker,
          title: l.colophonTitle,
          leadSummary: prefaceIntro || '',
          styleProfile: profile,
        })}

        <div class="colophon-grid">
          <div class="colophon-block">
            <h2 class="section-title">${escapeHtml(l.docControlTitle)}</h2>
            <table class="doc-table">
              <tbody>
                <tr><td style="width:36%;"><strong>${escapeHtml(l.docTitleLabel)}</strong></td><td>${escapeHtml(meta.coverTitle)}${meta.coverSubtitle ? ` (${escapeHtml(meta.coverSubtitle)})` : ''}</td></tr>
                <tr><td><strong>${escapeHtml(l.docCodeLabel)}</strong></td><td><code>${escapeHtml(meta.docCode || 'DOC-01')}</code> · <strong>${escapeHtml(meta.versionCode || meta.version || 'v1.0')}</strong></td></tr>
                <tr><td><strong>${escapeHtml(l.publishedLabel)}</strong></td><td>${escapeHtml(meta.publishedDate || meta.date || '')}</td></tr>
                ${brand.productionUrl ? `<tr><td><strong>${escapeHtml(l.urlLabel)}</strong></td><td><code>${escapeHtml(brand.productionUrl)}</code></td></tr>` : ''}
                ${meta.targetAudience ? `<tr><td><strong>${escapeHtml(l.audienceLabel)}</strong></td><td>${escapeHtml(meta.targetAudience)}</td></tr>` : ''}
                ${meta.viewportNote ? `<tr><td><strong>${escapeHtml(l.viewportLabel)}</strong></td><td>${escapeHtml(meta.viewportNote)}</td></tr>` : ''}
                ${extraControlRows}
              </tbody>
            </table>
          </div>

          <div class="colophon-block" id="preface">
            ${
              symbolsTable.length > 0
                ? `<h2 class="section-title">${escapeHtml(l.symbolsTitle)}</h2>
            <table class="doc-table">
              <tbody>${symbolRows}</tbody>
            </table>`
                : ''
            }
            ${scopeHtml}
            ${
              revisionHistory.length > 0
                ? `<h2 class="section-title">${escapeHtml(l.revisionTitle)}</h2>
            <table class="doc-table">
              <thead><tr><th>${escapeHtml(l.versionCol)}</th><th>${escapeHtml(l.dateCol)}</th><th>${escapeHtml(l.summaryCol)}</th>${hasAuthor ? `<th>${escapeHtml(l.authorCol)}</th>` : ''}</tr></thead>
              <tbody>${revisionRows}</tbody>
            </table>`
                : ''
            }
          </div>
        </div>

        ${
          pdpaNotice
            ? `<div class="callout callout-pdpa">
          <strong>${escapeHtml(l.pdpaTitle)}</strong> ${pdpaNotice}
        </div>`
            : ''
        }
        ${
          beginnerTip
            ? `<div class="callout callout-tip">
          <strong>${escapeHtml(l.beginnerTipTitle)}</strong> ${beginnerTip}
        </div>`
            : ''
        }
      </section>

      ${tocSection}
    `;
  }

  return `
    <section id="doc-control">
      ${buildChapterBanner({ kicker: l.docControlKicker, title: l.docControlTitle, styleProfile: profile })}

      <table class="doc-table">
        <thead>
          <tr>
            <th style="width: 30%;">${escapeHtml(l.topicCol)}</th>
            <th>${escapeHtml(l.detailCol)}</th>
          </tr>
        </thead>
        <tbody>
          <tr><td><strong>${escapeHtml(l.docTitleLabel)}</strong></td><td>${escapeHtml(meta.coverTitle)}${meta.coverSubtitle ? ` (${escapeHtml(meta.coverSubtitle)})` : ''}</td></tr>
          <tr><td><strong>${escapeHtml(l.docCodeLabel)}</strong></td><td><code>${escapeHtml(meta.docCode || 'DOC-01')}</code> · เวอร์ชัน <strong>${escapeHtml(meta.versionCode || 'v1.0')}</strong></td></tr>
          <tr><td><strong>${escapeHtml(l.publishedLabel)}</strong></td><td>${escapeHtml(meta.publishedDate || meta.date || '')}</td></tr>
          ${brand.productionUrl ? `<tr><td><strong>${escapeHtml(l.urlLabel)}</strong></td><td><code>${escapeHtml(brand.productionUrl)}</code></td></tr>` : ''}
          ${meta.targetAudience ? `<tr><td><strong>${escapeHtml(l.audienceLabel)}</strong></td><td>${escapeHtml(meta.targetAudience)}</td></tr>` : ''}
          ${meta.viewportNote ? `<tr><td><strong>${escapeHtml(l.viewportLabel)}</strong></td><td>${escapeHtml(meta.viewportNote)}</td></tr>` : ''}
                ${extraControlRows}
        </tbody>
      </table>

      ${
        revisionHistory.length > 0
          ? `
      <h2 class="section-title">${escapeHtml(l.revisionTitle)}</h2>
      <table class="doc-table">
        <thead>
          <tr><th style="width: 16%;">${escapeHtml(l.versionCol)}</th><th style="width: 24%;">${escapeHtml(l.dateCol)}</th><th>${escapeHtml(l.summaryCol)}</th>${hasAuthor ? `<th>${escapeHtml(l.authorCol)}</th>` : ''}</tr>
        </thead>
        <tbody>
          ${revisionRows}
        </tbody>
      </table>`
          : ''
      }

      ${
        pdpaNotice
          ? `
      <div class="callout callout-pdpa">
        <strong>${escapeHtml(l.pdpaTitle)}</strong>
        ${pdpaNotice}
      </div>`
          : ''
      }
    </section>

    <section class="chapter-start" id="preface">
      ${buildChapterBanner({ kicker: l.prefaceKicker, title: l.prefaceTitle, styleProfile: profile })}
      ${prefaceIntro ? `<p>${prefaceIntro}</p>` : ''}
      ${scopeHtml}

      ${
        symbolsTable.length > 0
          ? `
      <h2 class="section-title">${escapeHtml(l.symbolsTitle)}</h2>
      <table class="doc-table">
        <thead>
          <tr><th style="width: 28%;">${escapeHtml(l.symbolCol)}</th><th>${escapeHtml(l.symbolDescCol)}</th></tr>
        </thead>
        <tbody>
          ${symbolRows}
        </tbody>
      </table>`
          : ''
      }

      ${
        beginnerTip
          ? `
      <div class="callout callout-tip">
        <strong>${escapeHtml(l.beginnerTipTitle)}</strong> ${beginnerTip}
      </div>`
          : ''
      }
    </section>

    ${tocSection}
  `;
}

export function buildFoundationChapterHtml({
  id = 'ch-1',
  kicker = 'บทที่ 1 · ความเข้าใจพื้นฐาน',
  title,
  subtitle = '',
  leadSummary = '',
  introHtml = '',
  diagramTitle = '',
  diagramSvg = '',
  benefitsTitle = '',
  benefitsHtml = '',
  styleProfile = null,
}) {
  return `
    <section class="chapter-start" id="${escapeHtml(id)}">
      ${buildChapterBanner({ kicker, title, subtitle, leadSummary, styleProfile })}
      ${introHtml ? `<p>${introHtml}</p>` : ''}
      ${
        diagramSvg
          ? `
      ${diagramTitle ? `<h2 class="section-title">${escapeHtml(diagramTitle)}</h2>` : ''}
      <div style="margin: 8px 0 12px 0; break-inside: avoid;">
        ${diagramSvg}
      </div>`
          : ''
      }
      ${benefitsTitle ? `<h2 class="section-title">${escapeHtml(benefitsTitle)}</h2>` : ''}
      ${benefitsHtml ? `<ul class="clean-list">${benefitsHtml}</ul>` : ''}
    </section>
  `;
}

export function buildGlossaryChapterHtml({
  id = 'ch-2',
  kicker = 'บทที่ 2 · ความรู้ก่อนเริ่มใช้งาน',
  title = 'คำศัพท์และสัญลักษณ์ที่ใช้บ่อยในระบบ',
  intro = 'ตารางด้านล่างนี้รวบรวมคำศัพท์ที่พบบ่อยบนหน้าจอ เพื่อให้ใช้งานร่วมกันได้อย่างถูกต้องและตรงกันทุกฝ่าย',
  items = [],
  styleProfile = null,
}) {
  return `
    <section class="chapter-start" id="${escapeHtml(id)}">
      ${buildChapterBanner({ kicker, title, leadSummary: styleProfile ? intro : '', styleProfile })}
      ${!styleProfile && intro ? `<p>${escapeHtml(intro)}</p>` : ''}
      <div class="glossary-grid">
        ${items
          .map(
            ([term, def]) => `
          <div class="glossary-card">
            <h3 class="glossary-term">${escapeHtml(term)}</h3>
            <p class="glossary-def">${escapeHtml(def)}</p>
          </div>`
          )
          .join('\n')}
      </div>
    </section>
  `;
}

export function buildLoginIntroHtml({
  productionUrl = '',
  loginPath = '/login',
  title = 'การเตรียมบัญชีและเข้าสู่ระบบ',
  roleAccountHint,
  roleSubtitle,
  tips,
  tipsTitle = 'วิธีเพิ่มไอคอนเว็บไว้หน้าจอมือถือ:',
  passwordWarningTitle = 'ความปลอดภัยด้านรหัสผ่าน:',
}) {
  const loginUrl = `${productionUrl.replace(/\/$/, '')}${loginPath}`;
  return `
    <h2 class="section-title">${escapeHtml(title)}</h2>
    <p>
      เปิดเบราว์เซอร์บนมือถือ (Chrome หรือ Safari) แล้วเข้าไปที่ <code>${escapeHtml(loginUrl)}</code>
      จากนั้นเข้าสู่ระบบด้วย <strong>${escapeHtml(roleAccountHint)}</strong> ที่ได้รับจากผู้ดูแลระบบ
    </p>
    <div class="callout callout-warn">
      <strong>${escapeHtml(passwordWarningTitle)}</strong> ${escapeHtml(roleSubtitle)} — แนะนำให้ตั้งรหัสผ่านที่มีความยาวอย่างน้อย
      8 ตัวอักษร เก็บรักษาเป็นความลับ และไม่ส่งต่อรหัสผ่านทางแชทสาธารณะ
    </div>
    ${tips ? `<div class="callout callout-tip"><strong>${escapeHtml(tipsTitle)}</strong> ${escapeHtml(tips)}</div>` : ''}
  `;
}

export function buildAppendicesHtml({
  brand = {},
  faqs = [],
  troubleshooting = [],
  quickUrls = [],
  securityRules = [],
  contactTitle = 'ช่องทางติดต่อผู้ดูแลระบบ',
  contactLines = [],
  labels = {},
  styleProfile = null,
}) {
  const baseUrl = (brand.productionUrl || '').replace(/\/$/, '');
  const l = {
    faqKicker: 'ส่วนเสริมเนื้อหา · ภาคผนวก ก',
    faqTitle: 'คำถามที่พบบ่อยและการแก้ปัญหาเบื้องต้น (FAQ)',
    troubleTitle: 'การแก้ปัญหาเบื้องต้น (Troubleshooting)',
    troubleSymptomCol: 'อาการ / ข้อความที่พบ',
    troubleCauseCol: 'สาเหตุที่เป็นไปได้',
    troubleFixCol: 'วิธีแก้ไข',
    faqQPrefix: 'ถาม:',
    faqAPrefix: 'ตอบ:',
    urlsKicker: 'ส่วนเสริมเนื้อหา · ภาคผนวก ข',
    urlsTitle: 'ตารางสรุปทางลัด URL ทั้งหมดของระบบ',
    urlsIntro: 'ตารางรวมลิงก์หน้าจอสำคัญทั้งหมด สามารถพิมพ์หน้านี้แยกออกมาติดโต๊ะทำงานเพื่อเปิดใช้งานได้ทันที',
    urlsNameCol: 'ชื่อหน้าจอ',
    urlsUrlCol: 'URL ระบบจริง',
    urlsDescCol: 'หน้าที่หลัก',
    secKicker: 'ส่วนเสริมเนื้อหา · ภาคผนวก ค',
    secTitle: 'แนวทางความปลอดภัยและช่องทางติดต่อผู้ดูแลระบบ',
    secHeading: 'หลักปฏิบัติเพื่อความปลอดภัยของบัญชี',
    contactCol: 'ช่องทาง',
    contactValueCol: 'ข้อมูลสำหรับติดต่อ',
    ...labels,
  };

  const faqHtml = faqs
    .map(
      (f) => `
      <div class="faq-item">
        <div class="faq-q">${escapeHtml(l.faqQPrefix)} ${escapeHtml(f.q)}</div>
        <div><strong>${escapeHtml(l.faqAPrefix)}</strong> ${escapeHtml(f.a)}</div>
      </div>`
    )
    .join('\n');

  const urlRows = quickUrls
    .map(
      (u) => `
      <tr>
        <td><strong>${escapeHtml(u.name)}</strong></td>
        <td><code>${escapeHtml(`${baseUrl}${u.path}`)}</code></td>
        <td>${escapeHtml(u.desc)}</td>
      </tr>`
    )
    .join('\n');

  const defaultSecurityRules = baseUrl
    ? [
        `เข้าใช้งานเฉพาะโดเมนทางการ <code>${escapeHtml(baseUrl)}</code> ที่มีเครื่องหมายแม่กุญแจความปลอดภัย (HTTPS) เท่านั้น`,
        'หลีกเลี่ยงการบันทึกรหัสผ่านบนอุปกรณ์สาธารณะหรืออุปกรณ์ที่ใช้ร่วมกันหลายคน และกด <strong>ออกจากระบบ</strong> เมื่อเลิกใช้งาน',
        'หากสงสัยว่ามีผู้อื่นทราบรหัสผ่าน ให้รีบแจ้งผู้ดูแลระบบหรือเปลี่ยนรหัสผ่านทันที',
      ]
    : [
        'หลีกเลี่ยงการบันทึกรหัสผ่านบนอุปกรณ์สาธารณะหรืออุปกรณ์ที่ใช้ร่วมกันหลายคน และกด <strong>ออกจากระบบ</strong> เมื่อเลิกใช้งาน',
        'หากสงสัยว่ามีผู้อื่นทราบรหัสผ่าน ให้รีบแจ้งผู้ดูแลระบบหรือเปลี่ยนรหัสผ่านทันที',
      ];

  const rulesHtml = (securityRules.length > 0 ? securityRules : defaultSecurityRules)
    .map((rule) => `<li>${rule}</li>`)
    .join('\n');

  return `
    <section class="chapter-start" id="app-a">
      ${buildChapterBanner({ kicker: l.faqKicker, title: l.faqTitle, styleProfile })}
      ${faqHtml}
      ${
        troubleshooting.length > 0
          ? `<h2 class="section-title">${escapeHtml(l.troubleTitle)}</h2>
      <table class="doc-table allow-break">
        <thead><tr><th style="width: 30%;">${escapeHtml(l.troubleSymptomCol)}</th><th style="width: 30%;">${escapeHtml(l.troubleCauseCol)}</th><th>${escapeHtml(l.troubleFixCol)}</th></tr></thead>
        <tbody>${troubleshooting
          .map((t) => `<tr><td>${escapeHtml(t.symptom)}</td><td>${escapeHtml(t.cause)}</td><td>${escapeHtml(t.fix)}</td></tr>`)
          .join('\n')}</tbody>
      </table>`
          : ''
      }
    </section>

    <section class="chapter-start" id="app-b">
      ${buildChapterBanner({ kicker: l.urlsKicker, title: l.urlsTitle, styleProfile })}
      ${l.urlsIntro ? `<p>${escapeHtml(l.urlsIntro)}</p>` : ''}
      <table class="doc-table allow-break url-table">
        <thead>
          <tr><th style="width: 24%;">${escapeHtml(l.urlsNameCol)}</th><th style="width: 42%;">${escapeHtml(l.urlsUrlCol)}</th><th>${escapeHtml(l.urlsDescCol)}</th></tr>
        </thead>
        <tbody>
          ${urlRows}
        </tbody>
      </table>
    </section>

    <section class="chapter-start" id="app-c">
      ${buildChapterBanner({ kicker: l.secKicker, title: l.secTitle, styleProfile })}
      <h2 class="section-title">${escapeHtml(l.secHeading)}</h2>
      <ul class="clean-list">
        ${rulesHtml}
      </ul>

      <h2 class="section-title">${escapeHtml(contactTitle)}</h2>
      <table class="doc-table">
        <thead>
          <tr><th style="width: 30%;">${escapeHtml(l.contactCol)}</th><th>${escapeHtml(l.contactValueCol)}</th></tr>
        </thead>
        <tbody>
          ${contactLines
            .map((c) => `<tr><td><strong>${escapeHtml(c.label)}</strong></td><td>${escapeHtml(c.value)}</td></tr>`)
            .join('\n')}
        </tbody>
      </table>
    </section>
  `;
}
