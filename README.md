# Visual User Manual Toolkit & Agent Skill

ชุดเครื่องมือกลางสำหรับสร้าง **คู่มือการใช้งานเว็บแอปพลิเคชันระดับมืออาชีพ (PDF)** แบบอัตโนมัติ โดยถอดแนวคิดจากระบบสร้างคู่มือจริงและแยกออกจากตัวโปรเจกต์อย่างสมบูรณ์ พร้อมนำไปใช้กับโปรเจกต์ใหม่ได้ทันที

## จุดเด่นของชุดเครื่องมือนี้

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
├── engine/                                  # Core Engine กลาง (ใช้ซ้ำข้ามโปรเจกต์)
│   ├── cli.mjs                              # CLI: init, capture, build, audit, preview, all
│   ├── config-loader.mjs                    # ตัวอ่านและแปลงค่าจาก manual-config.md
│   ├── scaffolder.mjs                       # ตัวสร้างโครงสร้าง manual-spec/ อัตโนมัติ
│   ├── capture-runner.mjs                   # Playwright capture + Dual-URL/PDPA hygiene + overlap gate
│   ├── audit-report.mjs                     # ตัวสร้างรายงาน reports/ui-audit-report.md
│   ├── layout-styles.mjs                    # CSS, ปก, กรอบมือถือ/เดสก์ท็อป และ SVG annotation
│   ├── components.mjs                       # ตัวสร้าง Front Matter, บทนำ, Glossary, Appendices
│   ├── pdf-builder.mjs                      # Two-pass TOC resolver + Ghostscript merge + preview PNG
│   └── playwright-loader.mjs                # ตัวโหลด Playwright แบบยืดหยุ่น
├── assets/fonts/                            # วางไฟล์ฟอนต์ที่มีสิทธิ์ใช้งานไว้ที่นี่ (ไม่รวมใน Git)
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

วางไฟล์ฟอนต์ `.ttf` ที่ได้รับอนุญาตให้ใช้งานใน `assets/fonts/` ก่อนสร้าง PDF ไฟล์ฟอนต์ถูกแยกออกจาก Git จนกว่าจะระบุและแนบเงื่อนไขการแจกจ่ายที่ถูกต้อง

---

## วิธีนำไปใช้กับโปรเจกต์ใหม่

1. กรอกข้อมูลโปรเจกต์ (เช่น `production_url`, `brand_name`, `logo_png`, บทบาท, ข้อมูล PDPA) ลงใน [manual-config.md](./manual-config.md)
2. สั่งสร้างโครงสร้าง `manual-spec/` อัตโนมัติจากไฟล์ `.md`:

```bash
node engine/cli.mjs init --config ./manual-config.md --out ./manual-spec
```

3. ปรับ selector ใน `manual-spec/flows.mjs` และเพิ่มหน้าจอ/คำอธิบายใน `manual-spec/content-*.mjs` แล้วรันครบวงจร:

```bash
# รันถ่ายภาพหน้าจอ + ออกรายงาน ui-audit-report.md + สร้าง PDF พร้อมภาพ preview
node engine/cli.mjs all --spec ./manual-spec/index.mjs --preview

# หรือรันแยกทีละขั้น
node engine/cli.mjs capture --spec ./manual-spec/index.mjs
node engine/cli.mjs build   --spec ./manual-spec/index.mjs --preview
node engine/cli.mjs audit   --manifest ./manual-spec/annotations-manifest.json
```

หากต้องการให้ AI Agent ในโปรเจกต์อื่นเรียกใช้สกิลนี้ได้อัตโนมัติ ให้คัดลอกหรือ symlink โฟลเดอร์ `.agents/skills/visual-user-manual/` ไปไว้ใน `.agents/skills/` ของโปรเจกต์นั้น (หรือ `~/.gemini/config/skills/`)

ค่าบัญชีใน `manual-config.md` เป็นช่องว่างสำหรับตัวอย่าง ให้ใส่เฉพาะบัญชีทดสอบก่อนสร้าง spec ห้ามใส่รหัสผ่านหรือข้อมูลส่วนบุคคลจริงในไฟล์ที่จะ commit
# manuals
