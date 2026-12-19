import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const OUT_DIR = path.resolve(ROOT, '..', `${path.basename(ROOT)}-repomix`);
fs.mkdirSync(OUT_DIR, { recursive: true });
const logPath = path.join(OUT_DIR, 'korning.md');
let raw = '';
const sanitize = (txt) =>
  txt
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/~{2,}/g, '')
    .replace(/([?&]key=)[^&'"\s]+/gi, '$1[MASKERAD]')
    .replace(/(AIza[0-9A-Za-z_-]{20,}|AQ\.[0-9A-Za-z_-]{20,})/g, '[MASKERAD_NYCKEL]');
const flushLog = () => fs.writeFileSync(logPath, sanitize(raw), 'utf-8');
const tsxBin = path.join(ROOT, 'node_modules', '.bin', 'tsx');
const child = spawn(tsxBin, ['--env-file=.env', 'scripts/run-planera-live.ts', ...process.argv.slice(2)], {
  cwd: ROOT, env: process.env, stdio: ['inherit', 'pipe', 'pipe'],
});
const tap = (s) => (b) => {
  s.write(b);
  const chunk = b.toString('utf-8');
  raw += chunk;
  if (chunk.includes('❓ [')) flushLog();
};
child.stdout.on('data', tap(process.stdout));
child.stderr.on('data', tap(process.stderr));
['SIGINT', 'SIGTERM'].forEach((sig) => process.on(sig, () => { flushLog(); process.exit(130); }));
child.on('close', (code) => {
  flushLog();
  const kb = (Buffer.byteLength(fs.readFileSync(logPath, 'utf-8')) / 1024).toFixed(1);
  console.log(`\n📄 [LOGG SPARAD]: ${logPath} (${kb} KB)`);
  process.exit(code ?? 1);
});
