import { existsSync } from 'node:fs';
import { copyFile, cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_ENGINE_DIR = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_ROOT = path.resolve(SOURCE_ENGINE_DIR, '..');

function toPosixRel(fromDir, toTarget) {
  const rel = path.relative(fromDir, toTarget).replace(/\\/g, '/');
  return rel || '.';
}

/**
 * Installs a completely self-contained, repo-independent copy of the
 * Visual User Manual engine, config template, and optional AI skill
 * directly into a target project.
 */
export async function installIntoProject({
  projectRoot = process.cwd(),
  dir = 'manuals',
  force = false,
  includeSkill = true,
  addScripts = true,
} = {}) {
  const resolvedProjectRoot = path.resolve(projectRoot);
  const resolvedTargetDir = path.resolve(resolvedProjectRoot, dir);

  if (resolvedTargetDir === SOURCE_ROOT) {
    throw new Error(
      `Target directory "${resolvedTargetDir}" is the toolkit source repository itself. Run this command inside your target project or specify \`--dir <path>\`.`
    );
  }

  const targetEngineDir = path.join(resolvedTargetDir, 'engine');
  if (existsSync(targetEngineDir) && !force) {
    throw new Error(
      `Target engine directory "${targetEngineDir}" already exists. Pass \`--force\` to overwrite.`
    );
  }

  await mkdir(resolvedTargetDir, { recursive: true });
  await mkdir(targetEngineDir, { recursive: true });

  // 1. Copy standalone engine/*.mjs files
  const copiedFiles = [];
  const engineEntries = await readdir(SOURCE_ENGINE_DIR, { withFileTypes: true });
  for (const entry of engineEntries) {
    if (!entry.isFile() || !entry.name.endsWith('.mjs')) continue;
    const src = path.join(SOURCE_ENGINE_DIR, entry.name);
    const dst = path.join(targetEngineDir, entry.name);
    await copyFile(src, dst);
    copiedFiles.push(dst);
  }

  // 2. Copy manual-config.md template if absent (or --force)
  const sourceSkillDir = path.join(SOURCE_ROOT, '.agents', 'skills', 'visual-user-manual');
  const templateCandidate = path.join(sourceSkillDir, 'examples', 'manual-config.template.md');
  const sourceConfig = existsSync(templateCandidate)
    ? templateCandidate
    : path.join(SOURCE_ROOT, 'manual-config.md');
  const targetConfig = path.join(resolvedTargetDir, 'manual-config.md');

  let configCopied = false;
  if (existsSync(sourceConfig) && (!existsSync(targetConfig) || force)) {
    await copyFile(sourceConfig, targetConfig);
    copiedFiles.push(targetConfig);
    configCopied = true;
  }

  // 3. Prepare assets/fonts directory and copy bundled .ttf fonts + license file
  const targetFontsDir = path.join(resolvedTargetDir, 'assets', 'fonts');
  await mkdir(targetFontsDir, { recursive: true });
  let copiedFontCount = 0;
  const sourceFontsDir = path.join(SOURCE_ROOT, 'assets', 'fonts');
  if (existsSync(sourceFontsDir)) {
    const fontEntries = await readdir(sourceFontsDir, { withFileTypes: true });
    for (const entry of fontEntries) {
      if (!entry.isFile()) continue;
      const lower = entry.name.toLowerCase();
      const isFont = lower.endsWith('.ttf');
      const isLicense = lower === 'ofl.txt' || lower.startsWith('license');
      if (!isFont && !isLicense) continue;
      const dst = path.join(targetFontsDir, entry.name);
      if (!existsSync(dst) || force) {
        await copyFile(path.join(sourceFontsDir, entry.name), dst);
        if (isFont) copiedFontCount++;
      }
    }
  }

  // 3b. Prepare reference-manuals drop-in folder for Reference-Driven Style Intake
  const targetReferenceDir = path.join(resolvedTargetDir, 'reference-manuals');
  await mkdir(targetReferenceDir, { recursive: true });
  const sourceRefReadme = path.join(SOURCE_ROOT, 'reference-manuals', 'README.md');
  const targetRefReadme = path.join(targetReferenceDir, 'README.md');
  if (!existsSync(targetRefReadme) || force) {
    if (existsSync(sourceRefReadme)) {
      await copyFile(sourceRefReadme, targetRefReadme);
    } else {
      await writeFile(
        targetRefReadme,
        '# Reference Manuals\n\nPlace sample PDF / PNG / Markdown manuals here to guide the layout & style of your generated manual.\n',
        'utf8'
      );
    }
    copiedFiles.push(targetRefReadme);
  }

  // 4. Copy Antigravity AI skill into <projectRoot>/.agents/skills/visual-user-manual
  let skillDir = null;
  if (includeSkill && existsSync(sourceSkillDir)) {
    const targetSkillDir = path.join(resolvedProjectRoot, '.agents', 'skills', 'visual-user-manual');
    if (targetSkillDir !== sourceSkillDir && (!existsSync(targetSkillDir) || force)) {
      await mkdir(path.dirname(targetSkillDir), { recursive: true });
      await cp(sourceSkillDir, targetSkillDir, { recursive: true, force: true });
      skillDir = targetSkillDir;
    }
  }

  // 5. Optionally register convenience npm scripts in <projectRoot>/package.json
  //    without adding any package dependency to the source repository.
  const addedScripts = [];
  const pkgPath = path.join(resolvedProjectRoot, 'package.json');
  if (addScripts && existsSync(pkgPath)) {
    const rawPkg = await readFile(pkgPath, 'utf8');
    const pkg = JSON.parse(rawPkg);
    pkg.scripts = pkg.scripts || {};

    const relTarget = toPosixRel(resolvedProjectRoot, resolvedTargetDir);
    const prefix = relTarget === '.' ? '' : `${relTarget}/`;
    const cliRel = `${prefix}engine/cli.mjs`;
    const configRel = `${prefix}manual-config.md`;
    const specDirRel = `${prefix}manual-spec`;
    const specEntryRel = `${specDirRel}/index.mjs`;

    const refDirRel = `${prefix}reference-manuals`;

    const desiredScripts = {
      manual: `node ${cliRel}`,
      'manual:inspect-ref': `node ${cliRel} inspect-ref --dir ${refDirRel}`,
      'manual:init': `node ${cliRel} init --config ${configRel} --out ${specDirRel}`,
      'manual:capture': `node ${cliRel} capture --spec ${specEntryRel}`,
      'manual:build': `node ${cliRel} build --spec ${specEntryRel} --preview`,
      'manual:all': `node ${cliRel} all --spec ${specEntryRel} --preview`,
    };

    for (const [key, cmd] of Object.entries(desiredScripts)) {
      if (!pkg.scripts[key] || force) {
        pkg.scripts[key] = cmd;
        addedScripts.push(key);
      }
    }

    if (addedScripts.length > 0) {
      await writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
    }
  }

  return {
    projectRoot: resolvedProjectRoot,
    targetDir: resolvedTargetDir,
    engineDir: targetEngineDir,
    configPath: targetConfig,
    configCopied,
    fontsDir: targetFontsDir,
    copiedFontCount,
    referenceDir: targetReferenceDir,
    skillDir,
    addedScripts,
    copiedFiles,
  };
}
