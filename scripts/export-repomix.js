import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const OUT_DIR = path.resolve(ROOT_DIR, '..', `${path.basename(ROOT_DIR)}-repomix`);
const CHANGED_DIR = path.join(OUT_DIR, 'andrade');
const UNCHANGED_DIR = path.join(OUT_DIR, 'oforandrade');
const MANIFEST = path.join(OUT_DIR, '.repomix-manifest.json');
const MAX_RAW_BYTES = 105 * 1024;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.agents']);
const isSkipped = (rel) =>
  /(^|\/)\.env($|\.)|serviceAccount.*\.json$|\.(key|pem|png|jpe?g|webp|ico|woff2?|pdf|zip|gz)$/i.test(rel) ||
  /^(doc\/\.TICKETS\/|doc\/LAST_CYCLE\/|doc\/FARDPLAN\.md$|outreach-.*\.xml$|PROMPT\.md$|REPLY\.md$)/.test(rel) ||
  /\.legacy\.ts$|transient_|pnpm-lock\.yaml$|package-lock\.json$/.test(rel);
function walk(relDir, skipSub = new Set()) {
  const abs = path.join(ROOT_DIR, relDir);
  if (!fs.existsSync(abs)) return [];
  const out = [];
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = path.posix.join(relDir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name) && !skipSub.has(e.name)) out.push(...walk(rel));
    } else if (e.isFile() && !isSkipped(rel)) out.push(rel);
  }
  return out.sort();
}
function snapFile(rel) {
  const buf = fs.readFileSync(path.join(ROOT_DIR, rel));
  const sha = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
  return { size: buf.length, lines: buf.toString('utf-8').split('\n').length, sha };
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
  { name: '01-docs-och-konfig', files: [...rootFiles, ...walk('doc')], single: true, ext: '.md' },
  { name: '02-scripts', files: walk('scripts') },
  { name: '03-src-skal-och-shared', files: [...walk('src', new Set(['features'])), ...walk('public')] },
];
const fDir = path.join(ROOT_DIR, 'src', 'features');
if (fs.existsSync(fDir)) {
  for (const d of fs.readdirSync(fDir, { withFileTypes: true }).filter((e) => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    groups.push({ name: `feature-${d.name}`, files: walk(`src/features/${d.name}`) });
  }
}
for (const d of [OUT_DIR, CHANGED_DIR, UNCHANGED_DIR]) fs.mkdirSync(d, { recursive: true });
const hadPrev = fs.existsSync(MANIFEST);
const rawPrev = hadPrev ? JSON.parse(fs.readFileSync(MANIFEST, 'utf-8')) : {};
const prevFiles = rawPrev.files || rawPrev;
const prevPacks = rawPrev.packs || {};
const currFiles = {}, currPacks = {}, changed = [];
for (const g of groups) {
  for (const f of g.files) {
    const s = snapFile(f); currFiles[f] = { ...s, pack: g.name };
    if (!hadPrev) continue;
    const p = prevFiles[f];
    if (!p) changed.push({ f, pack: g.name, tag: 'NY', dL: s.lines, dB: s.size });
    else if (p.sha !== s.sha) changed.push({ f, pack: g.name, tag: 'ÄNDRAD', dL: s.lines - p.lines, dB: s.size - p.size });
  }
}
if (hadPrev) {
  for (const [f, p] of Object.entries(prevFiles)) {
    if (!currFiles[f] && p?.lines !== undefined) changed.push({ f, pack: p.pack || 'okänd', tag: 'RADERAD', dL: -p.lines, dB: -p.size });
  }
}
const touched = new Set(changed.map((c) => c.pack));
const findXml = (file) => [CHANGED_DIR, UNCHANGED_DIR, OUT_DIR].map((d) => path.join(d, file)).find((p) => fs.existsSync(p));
const keepC = new Set(), keepU = new Set();
console.log(`\n📦 [REPOMIX] -> ${OUT_DIR}`);
for (const g of groups) {
  const chunks = g.single ? [g.files] : chunkFiles(g.files);
  const xmls = chunks.map((_, i) => (chunks.length === 1 ? `${g.name}${g.ext || '.xml'}` : `${g.name}-del${i + 1}${g.ext || '.xml'}`));
  currPacks[g.name] = xmls;
  const dirty = !hadPrev || touched.has(g.name) || JSON.stringify(prevPacks[g.name] || []) !== JSON.stringify(xmls) || xmls.some((f) => !findXml(f));
  chunks.forEach((ch, i) => {
    const file = xmls[i];
    if (dirty) {
      const dst = path.join(CHANGED_DIR, file);
      execFileSync('npx', ['--yes', 'repomix', '--include', ch.join(','), '--ignore', '**/node_modules/**,**/.env*', '-o', dst], { cwd: ROOT_DIR, stdio: 'pipe' });
      keepC.add(file); console.log(`   ✏️ andrade/${file} (${(fs.statSync(dst).size / 1024).toFixed(1)} KB)`);
    } else {
      const src = findXml(file), dst = path.join(UNCHANGED_DIR, file);
      if (src && src !== dst) fs.renameSync(src, dst);
      keepU.add(file); console.log(`   · oforandrade/${file} (cachad)`);
    }
  });
}
for (const [dir, keep] of [[CHANGED_DIR, keepC], [UNCHANGED_DIR, keepU], [OUT_DIR, new Set()]]) {
  for (const f of fs.readdirSync(dir).filter((n) => (n.endsWith('.xml') || (n.endsWith('.md') && n !== '00-ANDRINGAR.md' && n !== 'korning.md')) && !keep.has(n))) fs.unlinkSync(path.join(dir, f));
}
const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);
const rows = !hadPrev ? [`Baslinje sparad (${Object.keys(currFiles).length} filer).`]
  : changed.length === 0 ? ['Inga ändrade filer sedan föregående export.']
  : changed.map((c) => `- [${c.tag}] \`${c.f}\` (${fmt(c.dL)} rader, ${fmt(c.dB)} B) -> \`andrade/${c.pack}.xml\``);
fs.writeFileSync(path.join(OUT_DIR, '00-ANDRINGAR.md'), `# Senaste ändringar (${new Date().toISOString()})\n\n${rows.join('\n')}\n`, 'utf-8');
fs.writeFileSync(MANIFEST, JSON.stringify({ files: currFiles, packs: currPacks }, null, 2), 'utf-8');
console.log(`\n📝 [ÄNDRINGAR] (${changed.length} filer):`);
for (const r of rows.slice(0, 20)) console.log(`   ${r}`);
