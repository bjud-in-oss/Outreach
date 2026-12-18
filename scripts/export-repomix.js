import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const OUT_DIR = path.resolve(ROOT_DIR, '..', `${path.basename(ROOT_DIR)}-repomix`);
const IGNORE = [
  '**/node_modules/**', '**/.git/**', '**/.env', '**/.env.*', '*serviceAccount*.json',
  '*.key', '*.pem', 'dist/**', 'build/**', 'coverage/**', 'outreach-*.xml',
  'doc/.TICKETS/**', 'doc/LAST_CYCLE/**', '**/*.legacy.ts', '**/transient_*',
].join(',');
const KNOWN = new Set([
  'motesbryggan_invite', 'a2ui', 'path', 'wal_logger',
  'gemini_live_swarm', 'google_drive_sync', 'mcp_bridge', 'telemetry',
]);
const PACKS = [
  { file: '01-docs-och-styrning.xml', include: 'AGENTS.md,README.md,package.json,vite.config.ts,tsconfig.json,scripts/tsconfig.json,doc/*.md,doc/*.json' },
  { file: '02-scripts-och-grindar.xml', include: 'scripts/**' },
  { file: '03-src-motesbryggan-och-skal.xml', include: 'src/features/motesbryggan_invite/**,src/features/a2ui/**,src/shared/**,src/App.tsx,src/main.tsx,src/index.css' },
  { file: '04-src-path-och-wal.xml', include: 'src/features/path/**,src/features/wal_logger/**' },
  { file: '05-src-swarm-drive-mcp.xml', include: 'src/features/gemini_live_swarm/**,src/features/google_drive_sync/**,src/features/mcp_bridge/**,src/features/telemetry/**' },
];
const fDir = path.join(ROOT_DIR, 'src', 'features');
if (fs.existsSync(fDir)) {
  const extra = fs.readdirSync(fDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !KNOWN.has(d.name))
    .map((d) => `src/features/${d.name}/**`);
  if (extra.length > 0) PACKS.push({ file: '06-src-ovriga-features.xml', include: extra.join(',') });
}
fs.mkdirSync(OUT_DIR, { recursive: true });
console.log(`\n📦 [REPOMIX] -> ${OUT_DIR}`);
for (const p of PACKS) {
  const out = path.join(OUT_DIR, p.file);
  execFileSync('npx', ['--yes', 'repomix', '--include', p.include, '--ignore', IGNORE, '-o', out], { cwd: ROOT_DIR, stdio: 'pipe' });
  const kb = (fs.statSync(out).size / 1024).toFixed(1);
  console.log(`   ✅ ${p.file} (${kb} KB)${Number(kb) > 150 ? ' ⚠️' : ''}`);
}
