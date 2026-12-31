import * as fs from 'fs';
import * as path from 'path';
import { execSync, execFileSync } from 'child_process';

const ROOT_DIR = process.cwd();
const CYCLE_LOG_DIR = path.join(ROOT_DIR, 'doc', 'LAST_CYCLE');

const ERROR_LOG_PATH = path.join(CYCLE_LOG_DIR, 'LAST_ERROR.log');

export function formatCapturedError(combined: string): string {
  const lines = combined.split('\n');
  if (lines.length <= 35) return combined;
  const rx = /FAIL|AssertionError|TypeError|ReferenceError|SyntaxError|Expected:|Received:|TestingLibraryElementError|Unable to find|error TS|GATE 2c|RADGRÄNSBROTT|❯/;
  const mid = lines.slice(12, -12).filter((l) => rx.test(l)).slice(0, 25);
  return [...lines.slice(0, 12), ...(mid.length ? ['--- EXTRAHERADE FELRADER ---', ...mid] : ['... (trunkerad) ...']), ...lines.slice(-12)].join('\n');
}

export function execCaptured(cmd: string): string {
  try {
    const out = execSync(cmd, { encoding: 'utf-8', stdio: 'pipe', cwd: ROOT_DIR });
    if (out) process.stdout.write(out);
    return out;
  } catch (err: any) {
    const combined = [err?.stdout, err?.stderr].filter(Boolean).join('\n').trim() || err?.message || String(err);
    fs.mkdirSync(CYCLE_LOG_DIR, { recursive: true });
    
    const logOutput = formatCapturedError(combined);
    if (logOutput !== combined) fs.writeFileSync(ERROR_LOG_PATH, combined, 'utf-8');
    
    process.stderr.write(logOutput + '\n');
    throw new Error(logOutput);
  }
}

export function createVerifiedScriptsBackup() {
  const backupDir = path.join(CYCLE_LOG_DIR, "scripts_backup");
  console.log("🛡️ [MAINT-SÄKERHETSNÄT]: Förbereder och validerar scripts/ för backup...");
  
  try {
    execSync('git reset HEAD -- src/ scripts/ 2>/dev/null || true', { cwd: ROOT_DIR });
    execSync('git clean -fd src/ scripts/', { cwd: ROOT_DIR });

    execSync('node scripts/verify-architecture.js', { stdio: 'inherit', cwd: ROOT_DIR });
    execSync('npx esbuild scripts/run-planera-live.ts scripts/run-path.ts --bundle --platform=node --packages=external --outdir=/tmp/outreach-script-check', { stdio: 'inherit', cwd: ROOT_DIR });

    fs.rmSync(backupDir, { recursive: true, force: true });
    fs.mkdirSync(backupDir, { recursive: true });
    fs.cpSync(path.join(ROOT_DIR, "scripts"), backupDir, { recursive: true });
    console.log("🛡️ [MAINT-SÄKERHETSNÄT]: Säkerhetskopia av scripts/ skapad och validerad i doc/LAST_CYCLE/scripts_backup/\n");
  } catch (e: any) {
    console.error("❌ [MAINT-SÄKERHETSNÄT]: Backup misslyckades. Källkod eller arkitektur är trasig:", e.message);
    throw e;
  }
}

export function restoreScriptsBackup() {
  const isMaintRun = process.argv.some(a => a.toUpperCase().includes("MAINT"));
  if (isMaintRun) {
    try {
      execSync('git reset HEAD -- src/ scripts/ 2>/dev/null || true', { cwd: ROOT_DIR });
      execSync('git clean -fd src/ scripts/', { cwd: ROOT_DIR });
    } catch (err: any) {
       console.warn("⚠️ [MAINT-ÅTERSTÄLLNING]: Kunde inte städa git:", err?.message || err);
    }
    
    const backupDir = path.join(CYCLE_LOG_DIR, "scripts_backup");
    if (fs.existsSync(backupDir)) {
      try {
        fs.cpSync(backupDir, path.join(ROOT_DIR, "scripts"), { recursive: true });
        console.log("🛡️ [MAINT-ÅTERSTÄLLNING]: scripts/ har automatiskt återställts från säkerhetskopian.");
      } catch (err: any) {
        console.warn("⚠️ [MAINT-ÅTERSTÄLLNING]: Kunde inte återställa scripts/:", err?.message || err);
      }
    }
  }
}

export function dumpCrashDiff(rootDir = ROOT_DIR) {
  const logDir = path.join(rootDir, 'doc', 'LAST_CYCLE');
  try {
    const dirs = ['src', 'scripts'].filter((d) => fs.existsSync(path.join(rootDir, d))).join(' ');
    if (!dirs) return;
    execSync(`git add -N -- ${dirs} 2>/dev/null || true`, { cwd: rootDir });
    const diff = execSync(`git diff -- ${dirs}`, { encoding: 'utf-8', cwd: rootDir });
    execSync(`git reset -q HEAD -- ${dirs} 2>/dev/null || true`, { cwd: rootDir });
    if (diff && diff.trim()) {
      fs.mkdirSync(logDir, { recursive: true });
      fs.writeFileSync(path.join(logDir, "CRASH_DIFF.patch"), diff, "utf-8");
      console.log("\n📄 [KRASCH-DIFF SPARAD]: doc/LAST_CYCLE/CRASH_DIFF.patch");
      console.log("────────────────── FYSISK KÄLLKODSDIFF (src/ & scripts/) ──────────────────");
      console.log(diff.slice(0, 2500) + (diff.length > 2500 ? "\n... (trunkerad vid 2500 tecken)" : ""));
      console.log("───────────────────────────────────────────────────────────────────────────\n");
    }
  } catch (err: any) {
    console.warn("⚠️ [KRASCH-DIFF]: Kunde inte spara diff:", err?.message || err);
  }
}

export function restoreProdFilesBeforeTestReopen(modifiedFiles: string[], rootDir = ROOT_DIR): { restored: string[]; removed: string[] } {
  const restored: string[] = [];
  const removed: string[] = [];
  for (const rel of modifiedFiles) {
    const norm = String(rel || '').replace(/\\/g, '/').replace(/^\.\//, '');
    if (!norm || norm.startsWith('..') || path.isAbsolute(norm) || norm.includes('__tests__') || /\.(test|spec)\./.test(norm) || norm.startsWith('doc/')) continue;
    const full = path.resolve(rootDir, norm);
    let tracked = false;
    try { execFileSync('git', ['ls-files', '--error-unmatch', '--', norm], { cwd: rootDir, stdio: 'pipe' }); tracked = true; } catch { tracked = false; }
    if (tracked) { execFileSync('git', ['checkout', '--', norm], { cwd: rootDir, stdio: 'pipe' }); restored.push(norm); }
    else if (fs.existsSync(full)) { fs.unlinkSync(full); removed.push(norm); }
  }
  return { restored, removed };
}

export function assertReopenedTestFailsFirst(
  transientTestFile: string,
  isInvalidFailFirst: (out: string) => boolean = () => false,
  runTest?: (file: string) => { passed: boolean; output: string }
): void {
  let passed = false, output = '';
  if (runTest) { const r = runTest(transientTestFile); passed = r.passed; output = r.output; }
  else {
    try { execFileSync('npx', ['vitest', 'run', transientTestFile], { cwd: ROOT_DIR, stdio: 'pipe', encoding: 'utf-8' }); passed = true; }
    catch (err: any) { output = [err?.stdout, err?.stderr].filter(Boolean).join('\n'); }
  }
  if (passed) throw new Error(`TESTBUGG_REOPEN_FAILFIRST_ABORT: Återöppnat test '${transientTestFile}' passerade grönt mot orörd källkod.`);
  if (isInvalidFailFirst(output)) throw new Error(`TESTBUGG_REOPEN_FAILFIRST_ABORT: Ogiltigt Fail-First-fel i återöppnat test:\n${output.slice(0, 600)}`);
}

export function rollbackFailedDomainBuild(
  targetDomain: string,
  ticketId: string,
  rootDir = ROOT_DIR
): { rolledBack: boolean; removedTransient: string[] } {
  const dom = String(targetDomain || "").trim();
  if (!/^[a-zA-Z0-9_-]+$/.test(dom)) return { rolledBack: false, removedTransient: [] };
  const relDom = `src/features/${dom}`;
  const fullDom = path.resolve(rootDir, relDom);
  const removedTransient: string[] = [];
  try { execFileSync("git", ["reset", "-q", "HEAD", "--", relDom], { cwd: rootDir, stdio: "pipe" }); } catch (e) { void e; }
  try { execFileSync("git", ["checkout", "--", relDom], { cwd: rootDir, stdio: "pipe" }); } catch (e) { void e; }
  if (fs.existsSync(fullDom)) {
    try { execFileSync("git", ["clean", "-fd", "--", relDom], { cwd: rootDir, stdio: "pipe" }); } catch (e) { void e; }
  }
  const safeId = String(ticketId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (safeId) {
    for (const ext of ["ts", "tsx"]) {
      const relT = `src/__tests__/transient_${safeId}.test.${ext}`;
      const fullT = path.resolve(rootDir, relT);
      if (fs.existsSync(fullT)) { fs.unlinkSync(fullT); removedTransient.push(relT); }
    }
  }
  return { rolledBack: true, removedTransient };
}
