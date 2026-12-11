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

## Core Principles (Always Enforce)

1. **Consultative Mode First:** Users who rarely author formal documentation need clear explanations. Before building, present the proposed role split, 6-part document blueprint, typography hierarchy, annotation style, and PDPA hygiene plan in plain language.
2. **One Manual Per Role:** Separate user manuals cleanly by role (e.g., Customer, Staff/Merchant, Admin/Officer), giving each role its own PDF file, theme accent, and user-journey ordering.
3. **Standard 6-Part Document Blueprint:**
   1. **Role-Specific Cover Page** (brand lockup, role pill, highlights, production URL, version, date)
   2. **Standard Front Matter** (Document Control table, Revision History, PDPA Notice, Preface & Visual Legend, Two-Pass Exact TOC)
   3. **System Overview** (What is this system? + Role Ecosystem SVG diagram + Role Benefits)
   4. **Glossary & Key Symbols** (plain everyday terms, zero developer jargon)
   5. **User-Journey Core Chapters** (Onboarding → First-Time Setup → Daily Core Flows → Supporting Flows → Reports & Account; every screen card includes `URL หน้าจอ`, annotated screenshot, 1-to-1 numbered steps, Tips/Warnings)
   6. **Appendices** (FAQ, Printable Quick-URL Reference Table, Security & Support Contact)
   - See [./references/document-standards.md](./references/document-standards.md) for typography scales and layout rules.
4. **3-Layer Legal / PDPA Hygiene Protocol:**
   1. *Pre-capture Data Audit:* Scan demo accounts and seed data for real human faces, personal phone/emails, and test garbage names; back up DB before sanitizing if DB edits are needed.
   2. *Automatic Dual-URL & DOM Scrubbing:* Map `capture.baseUrl` (e.g. `http://localhost:5173`) to `brand.productionUrl` automatically (`autoUrlHygiene: true`) and scrub remaining PII in DOM text/inputs immediately before screenshot capture.
   3. *Document-Level PDPA Notice:* Include an explicit PDPA notice in Front Matter stating that screenshots use sanitized sample data.
5. **Annotation & Layout Discipline:**
   - Use DOM-derived red rounded rectangles + numbered circular badges (max 4 per screen, safe-area gated, anti-collision). Never hand-draw freehand circles/arrows.
   - Support both Mobile Portrait (`390×844`, side-by-side) and Desktop Web (`1280×800`, stacked browser frame).
   - Prevent split screen blocks, orphaned headings, and clipped tables (`break-inside: avoid` / `break-after: avoid`).

## 5-Phase Execution Workflow (Strict Dual-Verification QA Gate)

Coordinate with any installed testing or security skills in the target workspace when available.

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

### Phase 5: Dual Visual QA (AI + Human Review Gate)
1. **AI Verification:** Inspect rendered `preview-pages/<manual>/page-*.png`:
   - Cover page balance and metadata.
   - Exact TOC page numbers matching real body pages.
   - Zero split screen blocks, zero orphaned headings, readable red numbered callouts, no badge collisions.
2. **Human Verification:** Present the generated PDFs alongside `reports/ui-audit-report.md` (with its Dual-Verification Checklist) so the user can review UI findings, verify domain accuracy, and sign off.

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
