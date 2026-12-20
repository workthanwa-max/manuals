# Manual Configuration (`manual-config.md`)

> กรอกข้อมูลโปรเจกต์ลงในไฟล์นี้ (รองรับทั้งรูปแบบ `- key = value`, `key = value` และตาราง Markdown)  
> จากนั้นรันคำสั่งสร้างโครงสร้าง `manual-spec/` อัตโนมัติ:
> ```bash
> node engine/cli.mjs init --config ./manual-config.md --out ./manual-spec
> ```
>
> *หมายเหตุ:* ค่าที่เว้นว่างไว้หลัง `=` ระบบจะใช้ค่าเริ่มต้นมาตรฐานให้โดยอัตโนมัติ (รองรับชื่อย่อ `url=`, `brand=`, `logo=`, `lang=`, `font=`)

---

## 1. Brand & URLs (ข้อมูลแบรนด์และลิงก์ระบบ)

- `brand_name` = My Application
- `brand_tagline` = แพลตฟอร์มบริหารจัดการงานดิจิทัลสำหรับองค์กร
- `eyebrow` = USER MANUAL & STANDARD OPERATING GUIDE
- `production_url` = https://app.example.com
- `local_url` = http://localhost:5173
- `url_caption` = เว็บไซต์ระบบจริง (Production URL):
- `logo_png` = assets/brand/icon-192.png
- `logo_svg` = assets/brand/logo.svg

---

## 2. Document, Style & Typography (ตั้งค่าสไตล์เอกสาร ขนาดหน้า และฟอนต์)

- `style_preset` = editorial-guidebook
- `style_profile` =
- `reference_dir` = reference-manuals
- `page_size` = A4
- `color_mode` = brand
- `back_cover` = true
- `language` = th
- `font_family` = TH Sarabun New
- `fonts_dir` = assets/fonts
- `doc_code_prefix` = MAN-APP
- `doc_owner` =
- `doc_reviewer` =
- `doc_approver` =
- `doc_status` = ประกาศใช้
- `doc_classification` = เอกสารใช้ภายในองค์กร
- `doc_scope` = อธิบายวัตถุประสงค์และขอบเขตการใช้งานของคู่มือฉบับนี้
- `doc_requirements` = อุปกรณ์ที่รองรับ; เบราว์เซอร์ Chrome หรือ Safari เวอร์ชันล่าสุด; บัญชีผู้ใช้ที่ได้รับจากผู้ดูแลระบบ
- `version` = v1.0
- `version_label` = เวอร์ชันเอกสาร:
- `date` = 2026-12-11
- `output_dir` = .
- `playwright_path` =

---

## 3. Capture & UI Audit (ตั้งค่าการถ่ายภาพและตรวจบั๊ก UI)

- `default_layout` = auto
- `default_viewport` = 390x844
- `safe_area_top` = 64
- `safe_area_bottom` = 766
- `device_scale_factor` = 2
- `auto_url_hygiene` = true
- `strict_overlap_gate` = true
- `write_audit_report` = true
- `bottom_nav_selector` = nav[data-bottom-nav]
- `preview_dpi` = 150

---

## 4. Roles & Manuals (รายชื่อบทบาทและคู่มือที่ต้องการสร้าง — 1 แถว = 1 เล่ม PDF)

> ปรับเพิ่ม/ลดแถวได้ตามบทบาทในระบบจริง:
> - `role_badge` (หรือ `role_label`): ชื่อบทบาทจะถูกนำไปรวมไว้ในหัวข้อหลัก (`<h1>`) บนหน้าปกอัตโนมัติ (ไม่มีกล่องลอย) และใช้แสดงบนหัว/ท้ายกระดาษและปกหลัง
> - `layout`: `auto` | `mobile` | `desktop`
> - `viewport`: เช่น `390x844` (มือถือแนวตั้ง) หรือ `1280x800` (หน้าจอเว็บเดสก์ท็อป)
> - ค่าที่เว้นว่างจะสืบทอดจากส่วนที่ 1–3 โดยอัตโนมัติ

| key | role_badge | cover_title | cover_subtitle | target_audience | primary_color | accent_color | layout | viewport | login_path | login_user | login_pass | output_filename |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| user | ผู้ใช้งานทั่วไป | คู่มือการใช้งานระบบ | ฉบับคู่มือปฏิบัติงานมาตรฐาน (User Guide) | ผู้ใช้งานทั่วไปและลูกค้าสมาชิก | #065F46 | #B45309 | mobile | 390x844 | /login |  |  | คู่มือการใช้งาน_สำหรับผู้ใช้งาน.pdf |
| admin | ผู้ดูแลระบบ | คู่มือการใช้งานระบบ | ฉบับบริหารจัดการระบบ (Admin Guide) | เจ้าหน้าที่ดูแลระบบและผู้จัดการ | #0F4C5C | #0E7490 | desktop | 1280x800 | /login |  |  | คู่มือการใช้งาน_สำหรับผู้ดูแลระบบ.pdf |

---

## 5. PDPA / PII Scrubbing (คำที่ต้องปกปิดบนหน้าจอก่อนบันทึกภาพ)

> เพิ่มจากระบบ Dual-URL (`local_url` → `production_url`) ที่ทำงานให้อัตโนมัติแล้ว  
> ใส่เบอร์โทรทดสอบ อีเมล ชื่อคนจริง หรือชื่อร้านทดสอบที่ต้องการให้แทนที่ก่อนถ่ายภาพ

| find | replace_with | note |
| :--- | :--- | :--- |
| 0812345678 | 08X-XXX-5678 | เบอร์โทรตัวอย่างในฟอร์มเข้าสู่ระบบ |
| test-user@example.com | sample.user@example.com | อีเมลทดสอบ |
| บัญชีทดสอบ | บัญชีตัวอย่าง #01 | ชื่อบัญชีทดสอบ |

---

## 6. Support Contact (ช่องทางติดต่อท้ายเล่ม — ภาคผนวก ค)

| channel | value |
| :--- | :--- |
| เว็บไซต์ระบบจริง | https://app.example.com |
| ศูนย์ช่วยเหลือ / ฝ่ายสนับสนุน | support@example.com |
| ช่วงเวลาให้บริการ | วันจันทร์ – ศุกร์ เวลา 08:30 – 17:30 น. |

---

## 7. Workflow & Special Notes (ข้อกำหนดพิเศษสำหรับ AI Agent)

- `db_cleanup_note` = หาก Flow การถ่ายภาพมีการสร้างรายการทดสอบชั่วคราว (เช่น บิล/คำสั่งซื้อ) ให้เพิ่มคำสั่งลบกลับใน hook cleanup(state) ของ flows.mjs
- `pdpa_db_check_note` = ตรวจสอบข้อมูลในฐานข้อมูลทดสอบก่อนเริ่มแคป ห้ามมีภาพใบหน้าบุคคลจริงหรือข้อมูลส่วนบุคคลที่ไม่ได้รับอนุญาต
- `special_instructions` = อธิบายโครงสร้างเอกสารและผลตรวจ UI Audit Report ให้ผู้ใช้เข้าใจเป็นภาษาไทยก่อนส่งมอบ PDF ฉบับสมบูรณ์
