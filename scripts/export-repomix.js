import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const OUT_DIR = path.resolve(ROOT_DIR, '..', `${path.basename(ROOT_DIR)}-repomix`);
const MAX_RAW_BYTES = 105 * 1024;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.agents']);
const isSkipped = (rel) =>
  /(^|\/)\.env($|\.)|serviceAccount.*\.json$|\.(key|pem|png|jpe?g|webp|ico|woff2?|pdf|zip|gz)$/i.test(rel) ||
  /^(doc\/\.TICKETS\/|doc\/LAST_CYCLE\/|outreach-.*\.xml$|PROMPT\.md$|REPLY\.md$)/.test(rel) ||
  /\.legacy\.ts$|transient_|pnpm-lock\.yaml$|package-lock\.json$/.test(rel);
function walk(relDir, skipSub = new Set()) {
  const abs = path.join(ROOT_DIR, relDir);
  if (!fs.existsSync(abs)) return [];
  const out = [];
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.posix.join(relDir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name) && !skipSub.has(e.name)) out.push(...walk(rel));
    } else if (e.isFile() && !isSkipped(rel)) {
      out.push(rel);
    }
  }
  return out.sort();
}
function chunkFiles(files) {
  const chunks = [];
  let cur = [], bytes = 0;
  for (const f of files) {
    const sz = fs.statSync(path.join(ROOT_DIR, f)).size;
    if (cur.length > 0 && bytes + sz > MAX_RAW_BYTES) { chunks.push(cur); cur = []; bytes = 0; }
    cur.push(f); bytes += sz;
  }
  if (cur.length > 0) chunks.push(cur);
  return chunks;
}
const rootFiles = fs.readdirSync(ROOT_DIR, { withFileTypes: true })
  .filter((e) => e.isFile() && /\.(md|json|ts|js|mjs|cjs|ya?ml|html)$/i.test(e.name) && !isSkipped(e.name))
  .map((e) => e.name).sort();
const groups = [
  { name: '01-docs-och-konfig', files: [...rootFiles, ...walk('doc')] },
  { name: '02-scripts', files: walk('scripts') },
  { name: '03-src-skal-och-shared', files: walk('src', new Set(['features'])) },
];
const fDir = path.join(ROOT_DIR, 'src', 'features');
if (fs.existsSync(fDir)) {
  for (const d of fs.readdirSync(fDir, { withFileTypes: true }).filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    groups.push({ name: `feature-${d.name}`, files: walk(`src/features/${d.name}`) });
  }
}
fs.mkdirSync(OUT_DIR, { recursive: true });
for (const old of fs.readdirSync(OUT_DIR).filter((f) => f.endsWith('.xml'))) fs.unlinkSync(path.join(OUT_DIR, old));
console.log(`\n📦 [REPOMIX] -> ${OUT_DIR}`);
for (const g of groups) {
  const chunks = chunkFiles(g.files);
  chunks.forEach((ch, i) => {
    const file = chunks.length === 1 ? `${g.name}.xml` : `${g.name}-del${i + 1}.xml`;
    const out = path.join(OUT_DIR, file);
    execFileSync('npx', ['--yes', 'repomix', '--include', ch.join(','), '--ignore', '**/node_modules/**,**/.env*', '-o', out], { cwd: ROOT_DIR, stdio: 'pipe' });
    console.log(`   ✅ ${file} (${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
  });
}
