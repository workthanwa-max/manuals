# Visual User Manual Toolkit & Agent Skill

ชุดเครื่องมือกลางสำหรับสร้าง **คู่มือการใช้งานเว็บแอปพลิเคชันระดับมืออาชีพ (PDF)** แบบอัตโนมัติ โดยถอดแนวคิดจากระบบสร้างคู่มือจริงและแยกออกจากตัวโปรเจกต์อย่างสมบูรณ์ พร้อมนำไปใช้กับโปรเจกต์ใหม่ได้ทันที

## จุดเด่นของชุดเครื่องมือนี้

- **Reference-Driven Publication Styling (`reference-manuals/`):** วางไฟล์ตัวอย่างคู่มือที่ชอบ (PDF/PNG/Markdown) ลงในโฟลเดอร์ `reference-manuals/` แล้วรัน `inspect-ref` เพื่อให้ระบบและ AI ถอดโครงสร้าง Layout (ปกแบบ Split-Band, แถบ Brand Footer เต็มขอบล่าง, สารบัญเส้นคั่นคม, หน้าขึ้นบทแบบมี Lead Summary, ภาพไร้กรอบซ้อน, ตารางเปรียบเทียบแบบแบ่งสี และปกหลัง) มาประยุกต์กับระบบของคุณเองโดยไม่คัดลอกเนื้อหาหรือโลโก้บุคคลภายนอก
- **Built-in Style Presets (`A4` & `A5`):** มาพร้อม `editorial-guidebook` (ระดับสื่อสิ่งพิมพ์เป็นค่าเริ่มต้นใหม่) และ `classic-formal` (มาตรฐาน ISO/ราชการเดิม) สลับได้ใน 1 บรรทัด
- **Auto-Annotated Screenshots:** ใช้ Playwright ดึงพิกัดปุ่ม/ฟอร์มจาก DOM จริง แล้ววาดกรอบแดง + ตัวเลขขั้นตอน (`1 2 3`) พร้อมระบบกันป้ายทับซ้อนและตรวจ safe-area
- **Mobile & Desktop Support:** รองรับทั้งหน้าจอมือถือแนวตั้ง (`390×844` แบบวางซ้าย-ขวา) และหน้าจอเว็บเดสก์ท็อป (`1280×800` แบบกรอบเบราว์เซอร์ด้านบน + ขั้นตอนด้านล่าง)
- **Dual-URL & PDPA Scrubbing:** แปลง URL ท้องถิ่น (`localhost` / `127.0.0.1`) เป็นโดเมนจริงของระบบอัตโนมัติ พร้อมมาสก์เบอร์โทร/ชื่อทดสอบบน DOM ก่อนบันทึกภาพ
- **UI & PDPA Audit Report (`reports/ui-audit-report.md`):** ตรวจ `overflowX`, รูปเสีย, element ล้นจอ, console/page errors และออกรายงานพร้อม Checklist สำหรับ AI + มนุษย์ตรวจร่วมกัน
- **Two-Pass Thai PDF:** ฝังฟอนต์ `TH Sarabun New` (รองรับทั้งไทยและอังกฤษ) คำนวณเลขหน้าสารบัญจริงอัตโนมัติใน Pass 1 แล้วประกอบปกเต็มหน้ากับเนื้อหาใน Pass 2

---

## โครงสร้างโฟลเดอร์

```text
.
├── manual-config.md                         # ไฟล์ตั้งค่าแบบ Markdown สำหรับกรอกข้อมูลโปรเจกต์
├── reference-manuals/                       # โฟลเดอร์วางตัวอย่างคู่มือที่ชอบ (PDF/PNG/MD) เพื่อใช้เป็นต้นแบบสไตล์
├── engine/                                  # Core Engine กลาง (ใช้ซ้ำข้ามโปรเจกต์)
│   ├── cli.mjs                              # CLI: install, inspect-ref, init, capture, build, audit, preview, all
│   ├── style-profile.mjs                    # Style Profile Schema + Presets (editorial-guidebook / classic-formal, A4/A5)
│   ├── reference-inspector.mjs              # ตัวสแกน reference-manuals/ สกัดสัดส่วนหน้า ฟอนต์ สี และภาพตัวอย่าง PNG
│   ├── cover-template.mjs                   # หน้าปกหลายรูปแบบ (editorial-split, minimal-band, classic-formal)
│   ├── back-cover-template.mjs              # ปกหลังเต็มหน้าแบบแถบแบรนด์ (brand-bands)
│   ├── config-loader.mjs                    # ตัวอ่านและแปลงค่าจาก manual-config.md
│   ├── scaffolder.mjs                       # ตัวสร้างโครงสร้าง manual-spec/ อัตโนมัติ
│   ├── capture-runner.mjs                   # Playwright capture + Dynamic Safe-Area + scrollToSelector + setup/cleanup
│   ├── mock-fixtures.mjs                    # ตัวช่วย mockApi / mockImage / relativeIso โดยไม่ต้องแก้ DB จริง
│   ├── annotation-layout.mjs                # Smart Padding + 4-Corner Badge & Box Anti-Collision
│   ├── audit-report.mjs                     # ตัวสร้างรายงาน reports/ui-audit-report.md
│   ├── layout-styles.mjs                    # CSS, Auto Font-Metric Normalization (Sarabun 74%), ปก และการ์ดหน้าจอ
│   ├── components.mjs                       # ตัวสร้าง Front Matter, บทนำ, Glossary, Appendices
│   ├── pdf-builder.mjs                      # Two-pass Monospace TOC resolver + Ghostscript merge + preview PNG
│   ├── qa-gate.mjs                          # Hard-Stop QA Gate + Sparse-Page Check (< 25% A4)
│   └── playwright-loader.mjs                # ตัวโหลด Playwright แบบยืดหยุ่น
├── assets/fonts/                            # ฟอนต์ Sarabun (SIL OFL 1.1) พร้อมใช้งานทันที (หรือวาง THSarabunNew เพิ่มได้)
└── .agents/skills/visual-user-manual/       # Antigravity Agent Skill พร้อมใช้งาน
    ├── SKILL.md                             # ขั้นตอนการทำงาน 5 เฟสสำหรับ AI Agent
    ├── references/
    │   ├── document-standards.md            # มาตรฐานโครงสร้างเอกสาร 6 ส่วน & typography
    │   └── spec-schema.md                   # คู่มือ schema ของ spec และ CLI
    └── examples/
        ├── manual-config.template.md        # เทมเพลตไฟล์ตั้งค่า .md
        └── starter-spec/                    # เทมเพลตเริ่มต้นสำหรับโปรเจกต์ใหม่
```

---

## ความต้องการของระบบ (Prerequisites)

- **Node.js** 18 ขึ้นไป
- **Playwright** (`npm i -D playwright` ในโปรเจกต์เป้าหมาย หรือระบุผ่าน `--playwright-path` / `PLAYWRIGHT_PATH`)
- **เครื่องมือ PDF ระดับ OS:** `pdftotext` และ `pdftoppm` (`poppler-utils`) + `gs` (`ghostscript`)

ชุดเครื่องมือมาพร้อมฟอนต์ภาษาไทย/อังกฤษ **Sarabun** (`assets/fonts/Sarabun-*.ttf` ภายใต้สัญญาอนุญาต SIL Open Font License 1.1 ใน `assets/fonts/OFL.txt`) ใช้งานได้ทันทีโดยไม่ต้องหาฟอนต์เพิ่ม (และหากต้องการใช้ `TH Sarabun New` สามารถวางไฟล์ `THSarabunNew*.ttf` เพิ่มใน `assets/fonts/` ได้)

---

## วิธีนำไปใช้กับโปรเจกต์ใหม่ (ติดตั้งในคำสั่งเดียว ไม่ผูกกับ Repo)

เข้าไปในโฟลเดอร์โปรเจกต์เป้าหมายแล้วรันคำสั่งเดียว:

```bash
npx github:workthanwa-max/manuals install
```

คำสั่งนี้จะคัดลอกโปรแกรม (`manuals/engine/`), ไฟล์ตั้งค่า (`manuals/manual-config.md`), และ AI Skill (`.agents/skills/visual-user-manual/`) เข้าไปในโปรเจกต์ของคุณแบบ **อิสระ 100% ไม่ผูกกับ Git Repo และไม่เพิ่ม dependency ใน `package.json`** พร้อมเพิ่มคำสั่งลัดให้ใน `package.json` อัตโนมัติ

> ตัวเลือกเสริม: `--dir <path>` (เปลี่ยนโฟลเดอร์ปลายทาง เช่น `--dir ./docs/manual`), `--no-skill`, `--no-scripts`, `--force`

### ขั้นตอนใช้งานหลังติดตั้ง

1. *(ทางเลือกแนะนำ)* วางไฟล์ตัวอย่างคู่มือที่ชอบ (`.pdf`, `.png`, `.md`) ลงใน `manuals/reference-manuals/` แล้วรัน `npm run manual:inspect-ref` เพื่อให้ระบบและ AI ถอดสไตล์เป็น `manuals/manual-spec/style-profile.json`
2. กรอกข้อมูลโปรเจกต์ใน `manuals/manual-config.md` *(ฟอนต์ภาษาไทย `Sarabun` ถูกติดตั้งลง `manuals/assets/fonts/` ให้พร้อมใช้งานทันที)*
3. สั่งสร้างโครงสร้าง `manuals/manual-spec/` อัตโนมัติ:

```bash
npm run manual:init
# หรือหากไม่มี package.json:
# node manuals/engine/cli.mjs init --config manuals/manual-config.md --out manuals/manual-spec
```

3. ปรับ selector ใน `manuals/manual-spec/flows.mjs` และเพิ่มหน้าจอ/คำอธิบายใน `manuals/manual-spec/content-*.mjs` แล้วรันครบวงจร:

```bash
# รันถ่ายภาพหน้าจอ + ออกรายงาน ui-audit-report.md + สร้าง PDF พร้อมภาพ preview
npm run manual:all

# หรือรันแยกทีละขั้น
npm run manual:capture
npm run manual:build
npm run manual -- audit --manifest ./manuals/manual-spec/annotations-manifest.json
```

ค่าบัญชีใน `manual-config.md` เป็นช่องว่างสำหรับตัวอย่าง ให้ใส่เฉพาะบัญชีทดสอบก่อนสร้าง spec ห้ามใส่รหัสผ่านหรือข้อมูลส่วนบุคคลจริงในไฟล์ที่จะ commit
# manuals
