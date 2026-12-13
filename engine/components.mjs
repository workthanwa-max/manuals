import { escapeHtml } from './layout-styles.mjs';

export function buildChapterBanner({ kicker, title }) {
  return `
    <div class="chapter-banner">
      ${kicker ? `<p class="chapter-kicker">${escapeHtml(kicker)}</p>` : ''}
      <h1 class="chapter-title">${escapeHtml(title)}</h1>
    </div>
  `;
}

export function buildChapterSectionHtml({ id, kicker, title, bodyHtml = '', pageBreak = true }) {
  const cls = pageBreak ? 'chapter-start' : 'no-page-break';
  const idAttr = id ? ` id="${escapeHtml(id)}"` : '';
  return `
    <section class="${cls}"${idAttr}>
      ${buildChapterBanner({ kicker, title })}
      ${bodyHtml}
    </section>
  `;
}

/**
 * Renders Document Control, Revision History, PDPA Notice, Preface, and Table of Contents.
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
}) {
  const l = {
    docControlKicker: 'ข้อมูลควบคุมเอกสารและข้อกำหนดการใช้งาน',
    docControlTitle: 'รายละเอียดเอกสารและคำชี้แจงด้านข้อมูลส่วนบุคคล (PDPA)',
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
    pdpaTitle: 'คำชี้แจงตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA Notice):',
    prefaceKicker: 'บทนำและแนวทางการอ่านคู่มือ',
    prefaceTitle: 'คำนำและวิธีใช้งานคู่มือเล่มนี้ให้เข้าใจเร็ว',
    symbolsTitle: 'ความหมายของสัญลักษณ์และแถบข้อมูลในคู่มือ',
    symbolCol: 'สัญลักษณ์ / องค์ประกอบ',
    symbolDescCol: 'ความหมายและวิธีดูประกอบ',
    beginnerTipTitle: 'คำแนะนำสำหรับผู้เริ่มต้น:',
    tocKicker: 'สารบัญเนื้อหา',
    tocTitle: 'สารบัญ (Table of Contents)',
    ...labels,
  };

  const tocRows = tocEntries
    .map(
      (entry) => `
      <div class="toc-row ${entry.level === 1 ? 'is-chapter' : 'is-section'}">
        <span class="toc-label">${escapeHtml(entry.label)}</span>
        <span class="toc-dots"></span>
        <span class="toc-page">${entry.page ?? '00'}</span>
      </div>`
    )
    .join('\n');

  const revisionRows = revisionHistory
    .map(
      (r) =>
        `<tr><td><strong>${escapeHtml(r.version)}</strong></td><td>${escapeHtml(r.date)}</td><td>${escapeHtml(r.summary)}</td></tr>`
    )
    .join('\n');

  const symbolRows = symbolsTable
    .map(
      (s) =>
        `<tr><td>${s.symbolHtml ?? `<strong>${escapeHtml(s.symbol)}</strong>`}</td><td>${s.descHtml ?? escapeHtml(s.desc)}</td></tr>`
    )
    .join('\n');

  return `
    <section id="doc-control">
      ${buildChapterBanner({ kicker: l.docControlKicker, title: l.docControlTitle })}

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
        </tbody>
      </table>

      ${
        revisionHistory.length > 0
          ? `
      <h2 class="section-title">${escapeHtml(l.revisionTitle)}</h2>
      <table class="doc-table">
        <thead>
          <tr><th style="width: 16%;">${escapeHtml(l.versionCol)}</th><th style="width: 24%;">${escapeHtml(l.dateCol)}</th><th>${escapeHtml(l.summaryCol)}</th></tr>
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
      ${buildChapterBanner({ kicker: l.prefaceKicker, title: l.prefaceTitle })}
      ${prefaceIntro ? `<p>${prefaceIntro}</p>` : ''}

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

    <section class="chapter-start" id="toc">
      ${buildChapterBanner({ kicker: l.tocKicker, title: l.tocTitle })}
      <div class="toc-list">
        ${tocRows}
      </div>
    </section>
  `;
}

export function buildFoundationChapterHtml({
  id = 'ch-1',
  kicker = 'บทที่ 1 · ความเข้าใจพื้นฐาน',
  title,
  introHtml = '',
  diagramTitle = '',
  diagramSvg = '',
  benefitsTitle = '',
  benefitsHtml = '',
}) {
  return `
    <section class="chapter-start" id="${escapeHtml(id)}">
      ${buildChapterBanner({ kicker, title })}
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
}) {
  return `
    <section class="chapter-start" id="${escapeHtml(id)}">
      ${buildChapterBanner({ kicker, title })}
      ${intro ? `<p>${escapeHtml(intro)}</p>` : ''}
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
  quickUrls = [],
  securityRules = [],
  contactTitle = 'ช่องทางติดต่อผู้ดูแลระบบ',
  contactLines = [],
  labels = {},
}) {
  const baseUrl = (brand.productionUrl || '').replace(/\/$/, '');
  const l = {
    faqKicker: 'ส่วนเสริมเนื้อหา · ภาคผนวก ก',
    faqTitle: 'คำถามที่พบบ่อยและการแก้ปัญหาเบื้องต้น (FAQ)',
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
      ${buildChapterBanner({ kicker: l.faqKicker, title: l.faqTitle })}
      ${faqHtml}
    </section>

    <section class="chapter-start" id="app-b">
      ${buildChapterBanner({ kicker: l.urlsKicker, title: l.urlsTitle })}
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
      ${buildChapterBanner({ kicker: l.secKicker, title: l.secTitle })}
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
