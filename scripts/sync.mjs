#!/usr/bin/env node
/**
 * antigravity-ui-sync — Cross-platform installer, update checker, and upgrader
 * for Anarcadia/chuanban-antigravity-theme-patch + ghang/ghang-antigravity-local-ui
 * (with bundled embedded multi-pool sidebar quota card customization).
 *
 * Subcommands:
 *   node sync.mjs check        [--dir <reposDir>] [--json]
 *   node sync.mjs install      [--dir <reposDir>] [--install-fonts] [--allow-relaunch]
 *   node sync.mjs upgrade      [--dir <reposDir>] [--allow-relaunch]
 *   node sync.mjs export-patch [--dir <reposDir>]
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const SKILL_ROOT = resolve(__dirname, '..');
const PATCH_FILE = join(SKILL_ROOT, 'resources', 'ghang-embedded-card.patch');
const CUSTOMIZATION_DOC = join(SKILL_ROOT, 'references', 'local-customization.md');

const CHUANBAN_REPO = 'https://github.com/Anarcadia/chuanban-antigravity-theme-patch.git';
const GHANG_REPO = 'https://github.com/ghang/ghang-antigravity-local-ui.git';
const CHUANBAN_DIR_NAME = 'chuanban-antigravity-theme-patch';
const GHANG_DIR_NAME = 'ghang-antigravity-local-ui';
const RUNTIME_DIR = join(homedir(), '.gemini', 'antigravity', 'theme-patch');

const args = process.argv.slice(2);
const subcommand = args.find((a) => !a.startsWith('-')) || 'help';
const hasFlag = (f) => args.some((a) => a === f || a.startsWith(`${f}=`));
function getArg(flag, fallback = null) {
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === flag && i + 1 < args.length) return args[i + 1];
    if (args[i].startsWith(`${flag}=`)) return args[i].slice(flag.length + 1);
  }
  return fallback;
}

function run(cmd, cmdArgs, opts = {}) {
  const res = spawnSync(cmd, cmdArgs, {
    cwd: opts.cwd || process.cwd(),
    encoding: 'utf8',
    stdio: opts.stdio || 'pipe',
    shell: false,
    timeout: opts.timeout || 120000,
  });
  return res;
}

function runOrThrow(cmd, cmdArgs, opts = {}) {
  const res = run(cmd, cmdArgs, opts);
  if (res.status !== 0) {
    const detail = [res.stderr, res.stdout].filter(Boolean).join('\n').trim();
    throw new Error(`${cmd} ${cmdArgs.join(' ')} failed (exit ${res.status})${detail ? `:\n${detail}` : ''}`);
  }
  return res;
}

function checkPrereqs() {
  const [major, minor] = process.versions.node.split('.').map((n) => parseInt(n, 10));
  if (major < 22) {
    throw new Error(`Node.js >= 22.0.0 is required (current: ${process.versions.node}).`);
  }
  const gitRes = run('git', ['--version']);
  if (gitRes.status !== 0) {
    throw new Error('git is required on PATH.');
  }
  return {
    nodeVersion: process.versions.node,
    sqliteFullTier: major > 22 || (major === 22 && minor >= 13),
    gitVersion: String(gitRes.stdout || '').trim(),
  };
}

function resolveReposDir() {
  const explicit = getArg('--dir', null) || process.env.ANTIGRAVITY_UI_DIR || null;
  if (explicit) return resolve(explicit);

  const candidates = [
    resolve(SKILL_ROOT, '..', '..', '..'),
    process.cwd(),
    join(homedir(), 'Documents', 'Antigravity Config'),
    join(homedir(), '.gemini', 'antigravity', 'ui-repos'),
  ];

  for (const dir of candidates) {
    if (
      existsSync(join(dir, CHUANBAN_DIR_NAME, 'install.mjs')) ||
      existsSync(join(dir, GHANG_DIR_NAME, 'install.mjs'))
    ) {
      return dir;
    }
  }
  return join(homedir(), '.gemini', 'antigravity', 'ui-repos');
}

function isGhangCustomized(ghangDir) {
  const jsPath = join(ghangDir, 'quota-bar.js');
  if (!existsSync(jsPath)) return false;
  const txt = readFileSync(jsPath, 'utf8');
  return txt.includes('populateQuotaCardContent') && txt.includes('data-embedded-card');
}

function hasConflictMarkers(ghangDir) {
  for (const file of ['quota-bar.js', 'quota-bar.css', 'quota-bar.test.mjs']) {
    const p = join(ghangDir, file);
    if (!existsSync(p)) continue;
    const txt = readFileSync(p, 'utf8');
    if (/^(<<<<<<<|=======|>>>>>>>)/m.test(txt)) return file;
  }
  return null;
}

function getLocalCommit(repoDir) {
  if (!existsSync(join(repoDir, '.git'))) return null;
  const r = run('git', ['-C', repoDir, 'log', '-1', '--format=%H|%ci|%s']);
  if (r.status !== 0) return null;
  const [sha, date, ...msgParts] = String(r.stdout || '').trim().split('|');
  return sha ? { sha, shortSha: sha.slice(0, 8), date, subject: msgParts.join('|') } : null;
}

function getRemoteHead(url) {
  const r = run('git', ['ls-remote', url, 'HEAD'], { timeout: 20000 });
  if (r.status !== 0) {
    return { reachable: false, sha: null, error: String(r.stderr || '').trim() };
  }
  const line = String(r.stdout || '').trim().split(/\s+/)[0] || '';
  return line ? { reachable: true, sha: line, shortSha: line.slice(0, 8) } : { reachable: false, sha: null };
}

function readChuanbanVersion(chuanbanDir) {
  for (const base of [chuanbanDir, RUNTIME_DIR]) {
    const p = join(base, 'core', 'manifest.json');
    if (existsSync(p)) {
      try {
        const m = JSON.parse(readFileSync(p, 'utf8'));
        if (m.version) return m.version;
      } catch {}
    }
  }
  return null;
}

function runCheck() {
  const prereqs = checkPrereqs();
  const reposDir = resolveReposDir();
  const chuanbanDir = join(reposDir, CHUANBAN_DIR_NAME);
  const ghangDir = join(reposDir, GHANG_DIR_NAME);

  const chuanbanLocal = getLocalCommit(chuanbanDir);
  const ghangLocal = getLocalCommit(ghangDir);
  const chuanbanRemote = getRemoteHead(CHUANBAN_REPO);
  const ghangRemote = getRemoteHead(GHANG_REPO);

  const report = {
    ok: true,
    platform: process.platform,
    prereqs,
    reposDir,
    runtimeInstalled: existsSync(join(RUNTIME_DIR, 'install.mjs')),
    patchBundled: existsSync(PATCH_FILE),
    chuanban: {
      dir: chuanbanDir,
      exists: existsSync(join(chuanbanDir, 'install.mjs')),
      version: readChuanbanVersion(chuanbanDir),
      local: chuanbanLocal,
      remote: chuanbanRemote,
      upToDate: Boolean(chuanbanLocal && chuanbanRemote.sha && chuanbanLocal.sha === chuanbanRemote.sha),
    },
    ghang: {
      dir: ghangDir,
      exists: existsSync(join(ghangDir, 'install.mjs')),
      customized: isGhangCustomized(ghangDir),
      dirty: existsSync(join(ghangDir, '.git'))
        ? Boolean(String(run('git', ['-C', ghangDir, 'status', '--porcelain']).stdout || '').trim())
        : false,
      local: ghangLocal,
      remote: ghangRemote,
      upToDate: Boolean(ghangLocal && ghangRemote.sha && ghangLocal.sha === ghangRemote.sha),
    },
  };

  console.log(JSON.stringify(report, null, 2));
}

function applyBundledPatchIfNeeded(ghangDir) {
  if (isGhangCustomized(ghangDir)) {
    return { applied: false, reason: 'already_customized' };
  }
  if (!existsSync(PATCH_FILE)) {
    throw new Error(`Bundled patch not found: ${PATCH_FILE}`);
  }
  const res = run('git', ['-C', ghangDir, 'apply', '--3way', PATCH_FILE]);
  const conflictFile = hasConflictMarkers(ghangDir);
  if (res.status !== 0 || conflictFile) {
    console.error(
      `[Conflict] Applying ${PATCH_FILE} to ${ghangDir} failed or left conflict markers${conflictFile ? ` (${conflictFile})` : ''}.\n` +
        `Please resolve using: ${CUSTOMIZATION_DOC}`,
    );
    if (res.stderr) console.error(res.stderr.trim());
    process.exit(3);
  }
  return { applied: true };
}

function runGhangTests(ghangDir) {
  const testFiles = ['install.test.mjs', 'quota-bar.test.mjs', 'remote-metrics.test.mjs'].filter((f) =>
    existsSync(join(ghangDir, f)),
  );
  if (testFiles.length === 0) return;
  console.log(`\n[Test] Running ghang unit tests (${testFiles.join(', ')})...`);
  runOrThrow(process.execPath, ['--test', ...testFiles], { cwd: ghangDir, stdio: 'inherit' });
}

function deployAndVerify(chuanbanDir, ghangDir) {
  console.log('\n[Deploy] Installing ghang-antigravity-local-ui (--all)...');
  runOrThrow(process.execPath, [join(ghangDir, 'install.mjs'), 'install', '--all', '--json'], {
    cwd: ghangDir,
    stdio: 'inherit',
  });
  runOrThrow(process.execPath, [join(ghangDir, 'install.mjs'), 'status', '--json'], {
    cwd: ghangDir,
    stdio: 'inherit',
  });

  const verifyScript = existsSync(join(RUNTIME_DIR, 'install.mjs'))
    ? join(RUNTIME_DIR, 'install.mjs')
    : join(chuanbanDir, 'install.mjs');
  console.log('\n[Verify] Running chuanban verify...');
  const vRes = run(process.execPath, [verifyScript, 'verify'], {
    cwd: dirname(verifyScript),
    stdio: 'inherit',
  });
  if (vRes.status !== 0) {
    console.warn(
      '\n[Note] verify exited non-zero (often expected if Antigravity was started without --remote-debugging-port=0 or fonts are missing). ' +
        'Restart Antigravity manually when idle, then re-run verify.',
    );
  }
}

function runInstall() {
  checkPrereqs();
  const reposDir = resolveReposDir();
  mkdirSync(reposDir, { recursive: true });
  const chuanbanDir = join(reposDir, CHUANBAN_DIR_NAME);
  const ghangDir = join(reposDir, GHANG_DIR_NAME);

  if (!existsSync(join(chuanbanDir, '.git'))) {
    console.log(`[Clone] Cloning chuanban-antigravity-theme-patch into ${chuanbanDir}...`);
    runOrThrow('git', ['clone', '--depth=20', CHUANBAN_REPO, chuanbanDir], { stdio: 'inherit', timeout: 300000 });
  }
  if (!existsSync(join(ghangDir, '.git'))) {
    console.log(`[Clone] Cloning ghang-antigravity-local-ui into ${ghangDir}...`);
    runOrThrow('git', ['clone', '--depth=10', GHANG_REPO, ghangDir], { stdio: 'inherit', timeout: 180000 });
  }

  const chuanbanArgs = [join(chuanbanDir, 'install.mjs'), 'install'];
  if (!hasFlag('--allow-relaunch')) chuanbanArgs.push('--no-auto-relaunch');
  console.log('\n[Install] Running chuanban install...');
  runOrThrow(process.execPath, chuanbanArgs, { cwd: chuanbanDir, stdio: 'inherit', timeout: 180000 });

  if (hasFlag('--install-fonts')) {
    console.log('\n[Fonts] Running chuanban install-fonts --auto-download...');
    const fRes = run(process.execPath, [join(chuanbanDir, 'install.mjs'), 'install-fonts', '--auto-download'], {
      cwd: chuanbanDir,
      stdio: 'inherit',
      timeout: 600000,
    });
    if (fRes.status !== 0) {
      console.warn('[Warn] Font auto-download failed; you can retry manually or download from the Feishu mirror in chuanban README.');
    }
  }

  const patchRes = applyBundledPatchIfNeeded(ghangDir);
  console.log(`\n[Patch] ghang embedded-card patch: ${patchRes.applied ? 'applied' : patchRes.reason}`);

  runGhangTests(ghangDir);
  deployAndVerify(chuanbanDir, ghangDir);
}

function runUpgrade() {
  checkPrereqs();
  const reposDir = resolveReposDir();
  const chuanbanDir = join(reposDir, CHUANBAN_DIR_NAME);
  const ghangDir = join(reposDir, GHANG_DIR_NAME);

  if (!existsSync(join(chuanbanDir, '.git')) || !existsSync(join(ghangDir, '.git'))) {
    console.log('[Upgrade] Missing local repo(s); falling back to install...');
    return runInstall();
  }

  console.log(`[Pull] Updating chuanban-antigravity-theme-patch in ${chuanbanDir}...`);
  runOrThrow('git', ['-C', chuanbanDir, 'fetch', '--depth=20', 'origin', 'main'], { stdio: 'inherit' });
  runOrThrow('git', ['-C', chuanbanDir, 'reset', '--hard', 'FETCH_HEAD'], { stdio: 'inherit' });

  const chuanbanArgs = [join(chuanbanDir, 'install.mjs'), 'install'];
  if (!hasFlag('--allow-relaunch')) chuanbanArgs.push('--no-auto-relaunch');
  console.log('\n[Upgrade] Running chuanban install...');
  runOrThrow(process.execPath, chuanbanArgs, { cwd: chuanbanDir, stdio: 'inherit', timeout: 180000 });

  console.log(`\n[Pull] Updating ghang-antigravity-local-ui in ${ghangDir}...`);
  const dirtyOut = String(run('git', ['-C', ghangDir, 'status', '--porcelain']).stdout || '').trim();
  let stashed = false;
  if (dirtyOut) {
    const backupPath = join(tmpdir(), `ghang-embedded-card-backup-${Date.now()}.patch`);
    const diffOut = String(run('git', ['-C', ghangDir, 'diff', 'HEAD']).stdout || '');
    if (diffOut) writeFileSync(backupPath, diffOut, 'utf8');
    const stashRes = runOrThrow('git', ['-C', ghangDir, 'stash', 'push', '-m', 'antigravity-ui-sync-upgrade']);
    stashed = !String(stashRes.stdout || '').includes('No local changes to save');
  }

  runOrThrow('git', ['-C', ghangDir, 'fetch', '--depth=10', 'origin', 'main'], { stdio: 'inherit' });
  runOrThrow('git', ['-C', ghangDir, 'reset', '--hard', 'origin/main'], { stdio: 'inherit' });

  if (stashed) {
    const popRes = run('git', ['-C', ghangDir, 'stash', 'pop'], { stdio: 'inherit' });
    const conflictFile = hasConflictMarkers(ghangDir);
    if (popRes.status !== 0 || conflictFile) {
      console.error(
        `\n[Conflict] Merge conflict while re-applying local customization${conflictFile ? ` (${conflictFile})` : ''}.\n` +
          `Resolve conflicts following: ${CUSTOMIZATION_DOC}\n` +
          `Then run tests & deploy: node ${JSON.stringify(__filename)} install --dir ${JSON.stringify(reposDir)}`,
      );
      process.exit(3);
    }
  }

  if (!isGhangCustomized(ghangDir)) {
    applyBundledPatchIfNeeded(ghangDir);
  } else {
    const refreshed = String(run('git', ['-C', ghangDir, 'diff', 'HEAD']).stdout || '');
    if (refreshed.trim()) {
      mkdirSync(dirname(PATCH_FILE), { recursive: true });
      writeFileSync(PATCH_FILE, refreshed, 'utf8');
    }
  }

  runGhangTests(ghangDir);
  deployAndVerify(chuanbanDir, ghangDir);
}

function runExportPatch() {
  checkPrereqs();
  const reposDir = resolveReposDir();
  const ghangDir = join(reposDir, GHANG_DIR_NAME);
  if (!existsSync(join(ghangDir, '.git'))) {
    throw new Error(`ghang repo not found at ${ghangDir}`);
  }
  const conflictFile = hasConflictMarkers(ghangDir);
  if (conflictFile) {
    throw new Error(`Refusing to export patch with conflict markers in ${conflictFile}`);
  }
  const diffOut = String(runOrThrow('git', ['-C', ghangDir, 'diff', 'HEAD']).stdout || '');
  if (!diffOut.trim()) {
    throw new Error(`No local diff in ${ghangDir} to export.`);
  }
  mkdirSync(dirname(PATCH_FILE), { recursive: true });
  writeFileSync(PATCH_FILE, diffOut, 'utf8');
  console.log(`Exported patch (${Buffer.byteLength(diffOut, 'utf8')} bytes) -> ${PATCH_FILE}`);
}

try {
  if (subcommand === 'check') {
    runCheck();
  } else if (subcommand === 'install') {
    runInstall();
  } else if (subcommand === 'upgrade') {
    runUpgrade();
  } else if (subcommand === 'export-patch') {
    runExportPatch();
  } else {
    console.log(`antigravity-ui-sync CLI

Usage:
  node scripts/sync.mjs check        [--dir <reposDir>]
  node scripts/sync.mjs install      [--dir <reposDir>] [--install-fonts] [--allow-relaunch]
  node scripts/sync.mjs upgrade      [--dir <reposDir>] [--allow-relaunch]
  node scripts/sync.mjs export-patch [--dir <reposDir>]`);
  }
} catch (err) {
  console.error(`[Error] ${err?.message || err}`);
  process.exit(1);
}
