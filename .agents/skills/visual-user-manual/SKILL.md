---
name: visual-user-manual
description: >-
  Generate publication-grade Thai or English visual user manual PDFs with automated
  Playwright screen captures, DOM-driven red numbered annotations, dual-URL and PDPA/PII
  scrubbing, automated mobile/desktop UI bug auditing, and two-pass exact TOC pagination.
  Use when the user asks to create, update, plan, or automate user manuals, SOP guides,
  or annotated walkthrough PDFs for a web or mobile-first application.
---

# Visual User Manual Generator

Build maintainable, publication-grade user manuals directly from a live web application using the reusable `engine/` and a project-specific `manual-spec/`.

## Prerequisites

- **Node.js** 18+ (ESM `.mjs`)
- **Playwright** (`npm i -D playwright` in the target project, or pass `--playwright-path <path>` / `PLAYWRIGHT_PATH`)
- **OS PDF Utilities**: `pdftotext` (`poppler-utils`), `pdftoppm` (`poppler-utils`), and `gs` (Ghostscript)
- **Fonts**: TrueType `.ttf` files (e.g. `TH Sarabun New` Regular, Bold, Italic, BoldItalic) placed in `assets/fonts/`

## Mandatory Hard Rules (Zero Deviation — Fail-Closed)

Every manual build is governed by **strict P0 Hard-Stop Rules**. Both the automated `engine/qa-gate.mjs` (`exit 2` on failure) and the AI executing this skill **MUST** enforce every rule below before delivering any PDF:

1. **NEVER Skip `--preview` or Visual Inspection:**
   - Every final build **MUST** run with `--preview` and generate `reports/pdf-qa-report.md`.
   - The AI **MUST** visually inspect the rendered `preview-pages/<manual>/page-*.png` images (at minimum: Cover Page, TOC Page, every Chapter start page, and every Screen card page) before reporting completion. **NEVER** claim a manual is ready without inspecting rendered PNGs.
2. **Formal Publication Styling Only (Anti-Slop Layout Rules):**
   - **NEVER** use thick single-side left accent bars (`border-left: >= 4px`) on cover pages or chapter banners.
   - **NEVER** render a floating role badge/box (`.role-pill`, `.role-badge`) on the cover page — integrate the role name directly inside the cover title (`<h1>`) as a subordinate title line (handled automatically by `resolveCoverHeadingParts` in `engine/cover-template.mjs`).
   - **MUST** start every Level-1 chapter on its own page (`class="chapter-start"` or `buildChapterSectionHtml(...)`). Zero chapter-to-chapter collisions or `0px` touching borders.
   - **NEVER** allow orphaned headings (`break-after: avoid`), split screen cards (`break-inside: avoid`), or blank pages in the final PDF.
3. **1-to-1 Annotation & Content Integrity:**
   - **MUST** match red annotation boxes (`targets`) **1-to-1** with numbered `steps` on every screen block (max **4** boxes per screen, safe-area gated, zero overlap).
   - **NEVER** ship a PDF containing `localhost` / `127.0.0.1` / `0.0.0.0`, `@@TOC:...@@` markers, `TODO`/`TBD`/`FIXME`, `Lorem ipsum`, `undefined`, `NaN`, or broken images.
   - **MUST** verify zero PII / real personal phones / real emails / identifiable real human faces / test garbage strings inside captured screenshots (3-Layer PDPA Hygiene).
4. **Hard-Stop Exit Gate (`exit 2`):**
   - Both `capture` and `build` run with **Strict QA Gate ON by default**. Any P0 violation (`runtimeErrors`, `overlapViolations`, `overflowX`, `brokenImages`, `COVER_LEFT_ACCENT_BORDER`, `COVER_FLOATING_ROLE_BOX_DISALLOWED`, `COVER_EMOJI_DISALLOWED`, `BODY_EMOJI_DISALLOWED`, `COVER_FORMAL_FONT_NOT_LOADED`, `BODY_FORMAL_FONT_NOT_LOADED`, `FORMAL_MISSING_FRONT_MATTER`, `BANNER_LEFT_ACCENT_BORDER`, `CHAPTER_MISSING_PAGE_BREAK`, `CHAPTER_PAGE_COLLISION`, `SCREEN_BOX_STEP_MISMATCH`, `LOCALHOST_LEAK`, `PDF_BLANK_PAGE`, `TOC_PAGE_DRIFT`) **MUST** block delivery (`exit 2`) and be fixed at root cause before re-building.
   - **NEVER** pass `--no-strict` to hide a P0 bug in a deliverable build. (`--no-strict` is strictly limited to diagnostic capture runs when logging pre-existing app bugs for the user.)
5. **Sync Latest Engine Before Building:**
   - If the target project already has an older copy of `engine/`, **MUST** sync the latest engine with `install --force` before building so layout and QA gate fixes are active.

## Formal Publication Export Discipline (มาตรฐานการส่งออกเอกสารระดับทางการ)

Every deliverable PDF must meet **enterprise / government / ISO-ready publication standards**:

1. **Formal Language & Zero Emojis:**
   - Write in clear, polite, formal Thai or English throughout the entire document. **NEVER** use emojis, chat slang, casual exclamations, or developer jargon (`API`, `endpoint`, `JWT`, `payload`, `schema`, `null`, `404`) in end-user manuals (unless explicitly explained in Chapter 2 Glossary for admin roles).
   - Every UI button, tab, menu, or field name referenced in instructions **MUST** match the exact on-screen label character-for-character (formatted in **bold** or quotes, e.g., กดปุ่ม **"บันทึกข้อมูล"**).
2. **ISO-Ready Document Control & Traceability:**
   - Every manual **MUST** include complete Front Matter (`#doc-control`, Revision History, PDPA Notice, Preface & Visual Legend, Two-Pass `#toc`) plus all 6 standard parts.
   - **MUST** populate real `docCode`, `versionCode`, `publishedDate`, `targetAudience`, `productionUrl`, and official support contact details — **NEVER** ship demo placeholders (`demo.example.com`, `example.com`, `MAN-DEMO-01`) in a deliverable PDF.
3. **Print-Ready Formal Typography & Binding Margins:**
   - **MUST** embed a licensed formal font (`TH Sarabun New` or bundled OFL `Sarabun`) across all 4 weights (Regular, Bold, Italic, BoldItalic) and pass the `FORMAL_FONT_NOT_LOADED` check — never fall back to system fonts.
   - Maintain A4 print-binding margins (`left: 22mm`, `right: 18mm`, `top: 22mm`, `bottom: 21mm`), full-bleed Cover Page with zero header/footer, and consistent Running Header + Running Footer (`หน้า X / Y`) on every body page.
4. **Zero Visual Defects (Print-House Proofing):**
   - Every screenshot must be crisp, high-resolution, free of overlapping callouts, free of horizontal overflow, and aligned 1-to-1 with its numbered steps.
   - Before handing off any final PDF, the AI **MUST** open and proofread the rendered `preview-pages/<manual>/page-*.png` pages as a formal print proof (Cover, Document Control, TOC, every Chapter start, and Screen blocks) and confirm both `reports/ui-audit-report.md` and `reports/pdf-qa-report.md` are **PASS**.

## Core Principles (Always Enforce)

1. **Reference-Driven Style Intake (Phase 0 First):** Always check `reference-manuals/` before designing a manual. If the user placed favorite sample manuals (`.pdf`, `.png`, `.jpg`, `.md`), inspect them via `node engine/cli.mjs inspect-ref`, visually review the rendered sample PNGs, and synthesize `manual-spec/style-profile.json` so the exported PDF adopts the reference's layout DNA (cover archetype, full-bleed brand footer band, ruled TOC, editorial chapter openers, frameless screenshots, comparison matrices, back cover) while **strictly using only the user's own system screens, branding, and content (NEVER copy third-party logos, copyrighted photos, or text)**.
2. **Consultative Mode First:** Users who rarely author formal documentation need clear explanations. Before building, present the extracted Reference Style Summary (if any), color strategy (`brand` colors by default vs `reference` palette), page size (`A4` default or `A5` booklet), proposed role split, 6-part document blueprint, annotation style, and PDPA hygiene plan in plain language.
3. **One Manual Per Role:** Separate user manuals cleanly by role (e.g., Customer, Staff/Merchant, Admin/Officer), giving each role its own PDF file, theme accent, and user-journey ordering.
4. **Built-in Publication Presets (`engine/style-profile.mjs`):**
   - **`editorial-guidebook` (New Default for Fresh Projects):** Publication-grade magazine/guidebook layout inspired by flagship software guidebooks — Split-Band Cover (`editorial-split`), Full-Bleed Brand Footer Band (`brand-band`, zero noisy top header), Editorial Ruled TOC (`editorial-ruled` with square color bullets & bold right-aligned page numbers), Compact Colophon Front Matter, Editorial Lead Chapter Openers, Clean Frameless Screen Blocks + 2-Column Editorial Flow, Color-Coded Comparison Matrices, and Full-Bleed Brand Back Cover.
   - **`classic-formal`:** Traditional ISO/government SOP layout (3-page Front Matter, dotted TOC, classic top/bottom hairline header/footer, bordered screen cards) preserved 100% for strict formal compliance.
5. **Standard 6-Part Document Blueprint:**
   1. **Role-Specific Cover Page** (`editorial-split`, `minimal-band`, or `classic-formal`)
   2. **Front Matter** (`compact-colophon` or `full-iso` Document Control, Revision History, PDPA Notice, Reading Guide, and Two-Pass Exact `#toc`)
   3. **System Overview** (What is this system? + Role Ecosystem SVG diagram + Role/Permission Comparison Matrix)
   4. **Glossary & Key Symbols** (plain everyday terms, zero developer jargon)
   5. **User-Journey Core Chapters** (optional Part Dividers + Editorial Lead Openers + Annotated Screenshots matched 1-to-1 with steps, Tips/Warnings)
   6. **Appendices & Back Cover** (FAQ, Printable Quick-URL Reference Table, Security & Support Contact, plus Full-Bleed Brand Back Cover)
   - See [./references/document-standards.md](./references/document-standards.md) for typography scales and layout rules.
6. **3-Layer Legal / PDPA Hygiene Protocol:**
   1. *Pre-capture Data Audit:* Scan demo accounts and seed data for real human faces, personal phone/emails, and test garbage names; back up DB before sanitizing if DB edits are needed.
   2. *Automatic Dual-URL & DOM Scrubbing:* Map `capture.baseUrl` (e.g. `http://localhost:5173`) to `brand.productionUrl` automatically (`autoUrlHygiene: true`) and scrub remaining PII in DOM text/inputs immediately before screenshot capture.
   3. *Document-Level PDPA Notice:* Include an explicit PDPA notice in Front Matter stating that screenshots use sanitized sample data.
7. **Annotation & Layout Discipline:**
   - Use DOM-derived red rounded rectangles + numbered circular badges (max 4 per screen, dynamic fixed/sticky safe-area detection, smart per-side padding, 4-corner badge-and-box anti-collision). Never hand-draw freehand circles/arrows.
   - Keep `showAnnotationLegend: false` and red `#DC2626` `.step-badge` circles by default so chapter openings stay compact, and watch for `P1: PDF_SPARSE_PAGE` warnings (< 25% printable height) in `reports/pdf-qa-report.md`.
   - Use `scrollToSelector` (with `scrollMarginTop: 'auto'`) instead of brittle pixel guesses, and use `flow.setup` / `flow.mocks` (`mockApi`, `mockImage`, `relativeIso`) to simulate demo catalog data safely without mutating the local database.
   - Support both Mobile Portrait (`390×844`, side-by-side) and Desktop Web (`1280×800`, stacked frame or 2-column editorial flow), and both `A4` (default) and `A5` page sizes.
   - Prevent split screen blocks, orphaned headings, and clipped tables (`break-inside: avoid` / `break-after: avoid`).

## 6-Phase Execution Workflow (Reference-Driven + Strict Dual-Verification QA Gate)

Coordinate with any installed testing or security skills in the target workspace when available.

### Phase 0: Reference Style Intake (`reference-manuals/`)
1. Check whether `reference-manuals/` contains any user-provided sample files (`.pdf`, `.png`, `.jpg`, `.webp`, `.md`, ignoring `README.md`).
2. If sample files exist, run the automated Reference Inspector:
   ```bash
   node engine/cli.mjs inspect-ref --dir ./reference-manuals --out ./.tmp-ref-inspect
   ```
3. Read `.tmp-ref-inspect/reference-summary.md` and **visually inspect** the rendered sample PNGs (`sample-p*.png`) or reference images.
4. Extract ONLY the **visual grammar** (Cover variant, Page size `A4`/`A5`, Footer band vs classic rules, TOC style, Chapter opener style, Screen block style, Back Cover) — **NEVER copy third-party logos, copyrighted photos, or text**.
5. Confirm with the user whether to keep their own system brand colors (`colorMode: "brand"`, recommended default) or adopt the reference palette, then save the agreed profile to `manual-spec/style-profile.json` (which `build` loads automatically).
6. If `reference-manuals/` is empty, proceed with the default `editorial-guidebook` preset (or `classic-formal` if the user prefers strict ISO SOP styling).

### Phase 1: Explore App & Present Consultative Plan
1. Check if `manual-config.md` already exists in the workspace; if not, copy [./examples/manual-config.template.md](./examples/manual-config.template.md) to `manual-config.md` and ask the user to fill in (or confirm) core fields: `production_url`, `local_url`, `brand_name`, `logo_png`/`logo_svg`, `roles`, demo login credentials, and PDPA terms.
2. Inspect frontend routes, navigation menus, role permissions, login flows, and demo credentials.
3. Identify database side effects created during walkthroughs (e.g., draft orders/records) so `cleanup(state)` hooks can remove them.
4. Decide target viewport(s) (`mobile` `390×844` and/or `desktop` `1280×800`) and safe-area bounds (`top`, `bottom`).
5. Explain the proposed 6-part structure and role split clearly to the user before editing/capturing.

### Phase 2: Scaffold `manual-spec/` & PDPA Audit
1. Generate `manual-spec/` directly from `manual-config.md` (or copy [./examples/starter-spec/](./examples/starter-spec/)):
   ```bash
   node engine/cli.mjs init --config ./manual-config.md --out ./manual-spec
   ```
2. Review generated `manual-spec/config.mjs` (`BRAND`, `ASSET_CONFIG`, `THEMES`, `CAPTURE_CONFIG`, `CONTACT_LINES`).
3. Verify test data contains no real personal identities or identifiable faces; refine `hygieneReplacements` / `hygieneFn`.

### Phase 3: Automated Capture & UI Bug Audit
1. Author resilient Playwright flows (`capture(filename, urlPath, targets, options)`) and `cleanup(state)` hooks in `manual-spec/flows.mjs`.
2. Run capture:
   ```bash
   node engine/cli.mjs capture --spec ./manual-spec/index.mjs
   ```
3. Inspect the generated `annotations-manifest.json` and `reports/ui-audit-report.md`:
   - Verify `runtimeErrors` = 0 and `overlapViolations` = 0.
   - Verify `overflowX` = false, `brokenImages` = 0, `clippedElements` = 0, `bottomNavWrapped` = 0.
   - Visually inspect captured PNGs for PII leaks, `localhost` leaks, or layout defects.
   - Log or fix any UI bugs before proceeding to PDF generation.

### Phase 4: Author Content & Build Two-Pass PDF
1. Build content modules using `engine/components.mjs` and `renderScreenBlock` from `engine/layout-styles.mjs`.
2. Align every `steps` array **1-to-1** with `targets` in `flows.mjs`.
3. Ensure every `id` in `tocTemplate` exists in the rendered HTML body.
4. Build PDFs and render preview PNGs:
   ```bash
   node engine/cli.mjs build --spec ./manual-spec/index.mjs --preview
   ```

### Phase 5: Mandatory Hard-Stop QA & Dual Visual Review Gate (No Bypass)
1. **Automated Hard-Stop Gate (`exit 2` on P0):**
   - Confirm `reports/ui-audit-report.md` has **0 P0 failures** (`overflowX` = 0, `brokenImages` = 0, `runtimeErrors` = 0, `overlapViolations` = 0).
   - Confirm `reports/pdf-qa-report.md` reports **`Overall Gate Status: PASS`** (0 P0 violations across Cover DOM, Body DOM, and Final Merged PDF).
2. **Mandatory AI Visual Inspection:** Open and inspect rendered `preview-pages/<manual>/page-*.png`:
   - Cover page: clean full-bleed layout, no thick left accent border, no floating role box (role name integrated directly into the cover `<h1>` title), balanced metadata, and crisp logo.
   - TOC page: exact page numbers matching real body pages, no text wrapping or overflow.
   - Every chapter start: clean new page with bottom rule, zero collision with previous chapter cards/tables.
   - Every screen block: zero split cards, zero orphaned headings, readable red numbered callouts matching steps 1-to-1, zero badge collisions, zero PII or `localhost` leaks.
3. **Human Verification & Sign-Off:** Present the generated PDFs alongside `reports/ui-audit-report.md` and `reports/pdf-qa-report.md` (with its Dual-Verification Checklist) so the user can review findings, verify domain accuracy, and sign off. **NEVER** declare final approval before both automated P0 gate and visual inspection pass.

## Reusing in Another Project

Copy or symlink `.agents/skills/visual-user-manual/` into the target repository's `.agents/skills/` (or `~/.gemini/config/` for global use), keep `engine/` and `assets/fonts/` accessible, create a new `manual-spec/`, and run:
```bash
node engine/cli.mjs all --spec ./manual-spec/index.mjs --preview
```

## References

- Markdown config template: [./examples/manual-config.template.md](./examples/manual-config.template.md)
- Document standards & typography guide: [./references/document-standards.md](./references/document-standards.md)
- Specification & CLI schema: [./references/spec-schema.md](./references/spec-schema.md)
- Complete 6-part starter template: [./examples/starter-spec/index.mjs](./examples/starter-spec/index.mjs)
