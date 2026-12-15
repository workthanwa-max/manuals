#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildManuals,
  inspectReferenceDirectory,
  installIntoProject,
  loadManualConfigMd,
  renderPreviewPages,
  runCapture,
  scaffoldSpecFromConfig,
  writeAuditReport,
} from './index.mjs';

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = rest[i + 1];
    if (next && !next.startsWith('--')) {
      flags[key] = next;
      i++;
    } else {
      flags[key] = true;
    }
  }
  return { command, flags };
}

async function loadSpec(specArg) {
  if (!specArg) {
    throw new Error('Missing required flag `--spec <path-to-spec.mjs>`');
  }
  const resolved = path.resolve(specArg);
  const mod = await import(pathToFileURL(resolved).href);
  const spec = mod.default || mod.spec || mod;
  return { spec: { ...spec, specPath: resolved }, resolved };
}

function printUsage() {
  console.log(`Usage:
  node engine/cli.mjs install     [--dir ./manuals] [--no-skill] [--no-scripts] [--force]
  node engine/cli.mjs inspect-ref [--dir ./reference-manuals] [--out ./.tmp-ref-inspect] [--dpi 110] [--max-pages 8]
  node engine/cli.mjs init        --config <manual-config.md> [--out ./manual-spec] [--force]
  node engine/cli.mjs capture     --spec <path> [--only <flowKey>] [--out-dir <dir>] [--base-url <url>] [--audit-report <path>] [--no-strict] [--playwright-path <path>]
  node engine/cli.mjs build       --spec <path> [--only <manualName>] [--style <preset|json>] [--out-dir <dir>] [--captures-root <dir>] [--manifest <path>] [--qa-report <path>] [--no-strict] [--preview] [--preview-dir <dir>] [--dpi 150] [--playwright-path <path>]
  node engine/cli.mjs audit       --manifest <path> [--out <path>]
  node engine/cli.mjs preview     --pdf <path> --out <dir> [--dpi 150]
  node engine/cli.mjs all         --spec <path> [--only <name>] [--style <preset|json>] [--out-dir <dir>] [--audit-report <path>] [--qa-report <path>] [--no-strict] [--preview] [--preview-dir <dir>] [--dpi 150] [--playwright-path <path>]`);
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));
  if (!command || flags.help || command === '--help' || command === '-h') {
    printUsage();
    process.exit(0);
  }

  if (command === 'install') {
    const res = await installIntoProject({
      projectRoot: process.cwd(),
      dir: typeof flags.dir === 'string' ? flags.dir : 'manuals',
      force: Boolean(flags.force),
      includeSkill: !flags['no-skill'],
      addScripts: !flags['no-scripts'],
    });
    const relTarget = path.relative(process.cwd(), res.targetDir) || '.';
    console.log(`Installed standalone Visual User Manual toolkit into: ${relTarget}`);
    console.log(`  - Engine: ${path.relative(process.cwd(), res.engineDir)}`);
    if (res.configCopied) {
      console.log(`  - Config: ${path.relative(process.cwd(), res.configPath)}`);
    }
    if (res.skillDir) {
      console.log(`  - Skill:  ${path.relative(process.cwd(), res.skillDir)}`);
    }
    if (res.copiedFontCount > 0) {
      console.log(`  - Fonts:  copied ${res.copiedFontCount} .ttf file(s) into ${path.relative(process.cwd(), res.fontsDir)}`);
    } else {
      console.log(`  - Fonts:  place licensed .ttf font files into ${path.relative(process.cwd(), res.fontsDir)}`);
    }
    if (res.referenceDir) {
      console.log(`  - Reference samples folder: ${path.relative(process.cwd(), res.referenceDir)} (drop favorite PDF/PNG manuals here!)`);
    }
    if (res.addedScripts.length > 0) {
      console.log(`  - package.json scripts added: ${res.addedScripts.join(', ')}`);
      console.log('\nNext steps:');
      console.log(`  1. (Optional) Drop sample manuals into ${path.relative(process.cwd(), res.referenceDir)} and run: npm run manual:inspect-ref`);
      console.log(`  2. Edit ${path.relative(process.cwd(), res.configPath)}`);
      console.log('  3. npm run manual:init');
      console.log('  4. npm run manual:all');
    } else {
      const cliRel = path.relative(process.cwd(), path.join(res.engineDir, 'cli.mjs'));
      const cfgRel = path.relative(process.cwd(), res.configPath);
      const specRel = path.join(relTarget, 'manual-spec');
      console.log('\nNext steps:');
      console.log(`  1. Edit ${cfgRel}`);
      console.log(`  2. node ${cliRel} init --config ${cfgRel} --out ${specRel}`);
      console.log(`  3. node ${cliRel} all --spec ${path.join(specRel, 'index.mjs')} --preview`);
    }
    return;
  }

  if (command === 'inspect-ref') {
    const res = await inspectReferenceDirectory({
      referenceDir: typeof flags.dir === 'string' ? flags.dir : 'reference-manuals',
      outDir: typeof flags.out === 'string' ? flags.out : '.tmp-ref-inspect',
      dpi: flags.dpi ? Number(flags.dpi) : 110,
      maxSamplePages: flags['max-pages'] ? Number(flags['max-pages']) : 8,
    });
    if (!res.found) {
      console.log(`No reference manual files found in: ${res.referenceDir}`);
      console.log('Drop .pdf, .png, .jpg, or .md sample manuals there and re-run inspect-ref.');
      return;
    }
    console.log(`Inspected reference manuals in: ${res.referenceDir}`);
    console.log(`  - PDFs: ${res.pdfs.length}, Images: ${res.images.length}, Docs: ${res.docs.length}`);
    console.log(`  - Suggested preset: ${res.suggestedStyleProfile?.preset}`);
    console.log(`  - Analysis JSON:    ${res.jsonPath}`);
    console.log(`  - Summary Markdown: ${res.summaryPath}`);
    return;
  }

  if (command === 'init') {
    const configFile = flags.config || 'manual-config.md';
    const { config, configPath } = await loadManualConfigMd(configFile);
    const res = await scaffoldSpecFromConfig(config, {
      outDir: flags.out ? path.resolve(flags.out) : undefined,
      configPath,
      force: Boolean(flags.force),
    });
    console.log(`Scaffolded manual-spec in: ${res.outDir}`);
    for (const f of res.files) {
      console.log(`  - ${path.relative(process.cwd(), f) || f}`);
    }
    return;
  }

  if (command === 'preview') {
    if (!flags.pdf || !flags.out) {
      throw new Error('`preview` requires `--pdf <path>` and `--out <dir>`');
    }
    const out = await renderPreviewPages(
      path.resolve(flags.pdf),
      path.resolve(flags.out),
      flags.dpi ? Number(flags.dpi) : 150
    );
    console.log(`Rendered preview pages to: ${out}`);
    return;
  }

  if (command === 'audit') {
    if (!flags.manifest) {
      throw new Error('`audit` requires `--manifest <path>`');
    }
    const manifestPath = path.resolve(flags.manifest);
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    const outPath = flags.out
      ? path.resolve(flags.out)
      : path.join(path.dirname(manifestPath), 'reports', 'ui-audit-report.md');
    await writeAuditReport(manifest, outPath);
    console.log(`Generated audit report: ${outPath}`);
    return;
  }

  const { spec, resolved } = await loadSpec(flags.spec);
  const styleFlag = typeof flags.style === 'string' ? flags.style.trim() : '';
  const styleIsJsonFile = styleFlag && styleFlag.toLowerCase().endsWith('.json');
  const commonOpts = {
    only: flags.only ? String(flags.only).split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    outDir: flags['out-dir'] ? path.resolve(flags['out-dir']) : undefined,
    capturesRoot: flags['captures-root'] ? path.resolve(flags['captures-root']) : undefined,
    manifestPath: flags.manifest ? path.resolve(flags.manifest) : undefined,
    auditReportPath: flags['audit-report'] ? path.resolve(flags['audit-report']) : undefined,
    qaReportPath: flags['qa-report'] ? path.resolve(flags['qa-report']) : undefined,
    styleProfile: styleFlag && !styleIsJsonFile ? styleFlag : undefined,
    styleProfilePath: styleIsJsonFile ? path.resolve(styleFlag) : undefined,
    strict: !flags['no-strict'],
    baseUrl: flags['base-url'],
    playwrightPath: flags['playwright-path'],
    specPath: resolved,
    preview: Boolean(flags.preview),
    previewDir: flags['preview-dir'] ? path.resolve(flags['preview-dir']) : undefined,
    dpi: flags.dpi ? Number(flags.dpi) : 150,
  };

  if (command === 'capture') {
    await runCapture(spec, commonOpts);
    return;
  }

  if (command === 'build') {
    await buildManuals(spec, commonOpts);
    return;
  }

  if (command === 'all') {
    const { manifestPath } = await runCapture(spec, commonOpts);
    await buildManuals(spec, {
      ...commonOpts,
      capturesRoot: commonOpts.capturesRoot || commonOpts.outDir,
      manifestPath,
    });
    return;
  }

  throw new Error(`Unknown command "${command}". Expected one of: install, init, capture, build, audit, preview, all.`);
}

main().catch((err) => {
  if (err?.overlapViolations && !err?.qaIssues) {
    console.error('Overlap violations:', JSON.stringify(err.overlapViolations, null, 2));
  }
  console.error(err?.message || err);
  process.exit(typeof err?.exitCode === 'number' ? err.exitCode : 1);
});
