#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildManuals,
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
  node engine/cli.mjs init    --config <manual-config.md> [--out ./manual-spec] [--force]
  node engine/cli.mjs capture --spec <path> [--only <flowKey>] [--out-dir <dir>] [--base-url <url>] [--audit-report <path>] [--playwright-path <path>]
  node engine/cli.mjs build   --spec <path> [--only <manualName>] [--out-dir <dir>] [--captures-root <dir>] [--manifest <path>] [--preview] [--preview-dir <dir>] [--dpi 150] [--playwright-path <path>]
  node engine/cli.mjs audit   --manifest <path> [--out <path>]
  node engine/cli.mjs preview --pdf <path> --out <dir> [--dpi 150]
  node engine/cli.mjs all     --spec <path> [--only <name>] [--out-dir <dir>] [--audit-report <path>] [--preview] [--preview-dir <dir>] [--dpi 150] [--playwright-path <path>]`);
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));
  if (!command || flags.help || command === '--help' || command === '-h') {
    printUsage();
    process.exit(0);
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
  const commonOpts = {
    only: flags.only ? String(flags.only).split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    outDir: flags['out-dir'] ? path.resolve(flags['out-dir']) : undefined,
    capturesRoot: flags['captures-root'] ? path.resolve(flags['captures-root']) : undefined,
    manifestPath: flags.manifest ? path.resolve(flags.manifest) : undefined,
    auditReportPath: flags['audit-report'] ? path.resolve(flags['audit-report']) : undefined,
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

  throw new Error(`Unknown command "${command}". Expected one of: init, capture, build, audit, preview, all.`);
}

main().catch((err) => {
  if (err?.overlapViolations) {
    console.error('Overlap violations:', JSON.stringify(err.overlapViolations, null, 2));
  }
  console.error(err?.message || err);
  process.exit(1);
});
