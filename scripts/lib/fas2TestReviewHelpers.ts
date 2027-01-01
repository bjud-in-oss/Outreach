import * as fs from 'fs';
import * as path from 'path';

export interface TestTscFilterResult {
  hardErrors: string[];
  advisoryWarnings: string[];
}

function normPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

function specifierMatchesAny(specifier: string, files: string[]): boolean {
  const clean = normPath(specifier).replace(/^(\.\.\/)+/, '').replace(/\.(ts|tsx|js|jsx)$/, '');
  if (!clean) return false;
  return files.some((f) => {
    const nf = normPath(f).replace(/\.(ts|tsx|js|jsx)$/, '');
    return nf === clean || nf.endsWith('/' + clean);
  });
}

function collectReadOnlyImportedTypes(testCode: string, allTargetFiles: string[]): Set<string> {
  const ro = new Set<string>();
  const rx = /import\s+(?:type\s+)?(?:\{([\s\S]*?)\}|([a-zA-Z_$][a-zA-Z0-9_$]*))\s+from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(testCode)) !== null) {
    const spec = m[3];
    const clean = normPath(spec).replace(/^(\.\.\/)+/, '').replace(/\.(ts|tsx|js|jsx)$/, '');
    if (specifierMatchesAny(spec, allTargetFiles) || /^features\/[^/]+(?:\/index)?$/.test(clean)) continue;
    const raw = m[1] ? m[1].split(',') : [m[2] || ''];
    for (const part of raw) {
      const nm = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop()?.trim();
      if (nm) ro.add(nm);
    }
  }
  return ro;
}
function isReadOnlyTypeDiagnostic(line: string, readOnlyTypes: Set<string>): boolean {
  const tm = line.match(/does not exist (?:in|on) type '([^']+)'/);
  if (!tm) return false;
  const t = tm[1].trim();
  if (t.startsWith('{')) return line.includes('error TS2353:');
  const prim = new Set(['string','number','boolean','void','undefined','null','unknown','never','any','object','symbol','bigint']);
  const ids = (t.replace(/\{[^}]*\}/g, ' ').match(/[a-zA-Z_$][a-zA-Z0-9_$]*/g) || []).filter((id) => !prim.has(id));
  return ids.length > 0 && ids.every((id) => readOnlyTypes.has(id));
}
export function filterTestTscDiagnostics(
  tscOutput: string,
  testFile: string,
  allTargetFiles: string[],
  missingTargetFiles: string[],
  ticketText?: string,
  testCode?: string
): TestTscFilterResult {
  const readOnlyTypes = testCode ? collectReadOnlyImportedTypes(testCode, allTargetFiles) : new Set<string>();
  const normTest = normPath(testFile);
  const missingSet = new Set(missingTargetFiles.map(normPath));
  const isBrownfield = allTargetFiles.some((f) => !missingSet.has(normPath(f)) && !/(?:^|\/)index\.tsx?$/.test(normPath(f)));
  const hardErrors: string[] = [];
  const advisoryWarnings: string[] = [];

  for (const raw of tscOutput.split('\n')) {
    const line = raw.trim();
    if (!line.includes('error TS')) continue;
    if (!line.startsWith(normTest + '(') && !line.startsWith(normTest + ':')) continue;

    if (line.includes('error TS2307:')) {
      const m = line.match(/Cannot find module '([^']+)'/);
      if (m && specifierMatchesAny(m[1], missingTargetFiles)) continue;
      hardErrors.push(line);
      continue;
    }
    if (line.includes('error TS2305:')) {
      const m = line.match(/Module ['"]+([^'"]+)['"]+ has no exported member/);
      if (m && specifierMatchesAny(m[1], allTargetFiles)) continue;
      hardErrors.push(line);
      continue;
    }
    if (isBrownfield && (line.includes('error TS2353:') || line.includes('error TS2339:'))) {
      if (testCode && isReadOnlyTypeDiagnostic(line, readOnlyTypes)) { hardErrors.push(line); continue; }
      if (ticketText) {
        const pm = line.match(/(?:and|Property)\s+'([a-zA-Z0-9_$]+)'\s+does not exist/);
        if (pm && !ticketText.includes(pm[1])) { hardErrors.push(line); continue; }
      }
    }
    if (line.includes('error TS2304:') || line.includes('error TS2430:') || line.includes('error TS2320:') || /error TS2345:.*'unknown' is not assignable/.test(line) || !isBrownfield) hardErrors.push(line);
    else advisoryWarnings.push(line);
  }
  return { hardErrors, advisoryWarnings };
}


export function extractNeighborSignatures(rootDir: string, targetDomain: string, excludeFiles: string[] = [], maxChars = 4500): string {
  const base = path.join(rootDir, 'src', 'features', targetDomain);
  if (!fs.existsSync(base)) return '';
  const skip = new Set(excludeFiles.map(normPath));
  const items: Array<{ prio: number; block: string }> = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== '__tests__' && e.name !== 'doc') walk(full); continue; }
      if (!/\.(ts|tsx)$/.test(e.name) || e.name === 'index.ts') continue;
      const rel = normPath(path.relative(rootDir, full));
      if (skip.has(rel)) continue;
      const lines = fs.readFileSync(full, 'utf-8').split('\n');
      const sigs: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        const t = lines[i].trim();
        if (t.includes('= z.infer<')) continue;
        if (/^export\s+(?:async\s+function|function|class|interface|type)\s+/.test(t) || /^export\s+const\s+\w+Schema\b/.test(t)) {
          sigs.push(t);
          if (/^export\s+(?:interface|class)\s+/.test(t) && t.endsWith('{')) {
            const isCls = t.startsWith('export class ');
            let depth = 1;
            for (let j = i + 1; j < Math.min(lines.length, i + (isCls ? 120 : 8)) && depth > 0; j++) {
              const inner = lines[j].trim();
              if (inner && !inner.startsWith('//')) {
                if (!isCls) { sigs.push('  ' + inner); if (inner === '}') break; }
                else if (depth === 1 && !/^(?:private|protected)\b/.test(inner) && /^(?:constructor\s*\(|(?:public|static|readonly|async)\s+[a-zA-Z_$]|(?!(?:if|for|while|switch|catch|return)\b)[a-zA-Z_$][a-zA-Z0-9_$]*\s*\()/.test(inner)) sigs.push('  ' + inner.replace(/\s*\{$/, ''));
              }
              if (isCls) { const s = inner.replace(/'[^']*'|"[^"]*"/g, ''); depth += (s.match(/\{/g) || []).length - (s.match(/\}/g) || []).length; }
            }
          } else if (/^export\s+(?:async\s+)?function\s+/.test(t) && t.includes('(')) {
            let d = (t.match(/\(/g) || []).length - (t.match(/\)/g) || []).length;
            for (let j = i + 1; d > 0 && j < Math.min(lines.length, i + 10); j++) {
              const inner = lines[j].trim();
              if (!inner || inner.startsWith('//')) continue;
              sigs.push('  ' + inner);
              d += (inner.match(/\(/g) || []).length - (inner.match(/\)/g) || []).length;
            }
          }
        }
      }
      if (!sigs.length) continue;
      const block = '--- ' + rel + ' ---\n' + sigs.join('\n');
      const prio = rel.includes('/model/') || block.includes('export class ') ? 0 : rel.includes('/contracts/') ? 1 : 2;
      items.push({ prio, block });
    }
  };
  walk(base);
  items.push(...collectSharedImportsFromTargets(rootDir, excludeFiles));
  return items.sort((x, y) => x.prio - y.prio).map((x) => x.block).join('\n').slice(0, maxChars);
}

function collectSharedImportsFromTargets(rootDir: string, targetFiles: string[]): Array<{ prio: number; block: string }> {
  const seen = new Set<string>();
  const out: Array<{ prio: number; block: string }> = [];
  for (const relT of targetFiles) {
    const fullT = path.resolve(rootDir, relT);
    if (!fs.existsSync(fullT)) continue;
    const txt = fs.readFileSync(fullT, 'utf-8');
    for (const m of txt.matchAll(/(?:import|export)\s+[\s\S]*?from\s+['"](\.[^'"]+)['"]/g)) {
      const rawSpec = m[1].replace(/\.(?:js|jsx)$/, '');
      const base = path.resolve(path.dirname(fullT), rawSpec);
      const hit = [base, base + '.ts', base + '.tsx'].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
      if (!hit) continue;
      const sharedRel = normPath(path.relative(rootDir, hit));
      if (!sharedRel.startsWith('src/shared/') || seen.has(sharedRel)) continue;
      seen.add(sharedRel);
      const lines = fs.readFileSync(hit, 'utf-8').split('\n');
      const sigs: string[] = [];
      for (let i = 0; i < lines.length; i++) {
        const t = lines[i].trim();
        if (/^export\s+(?:async\s+function|function|class|interface|type)\s+/.test(t) || /^export\s+const\s+\w+Schema\b/.test(t)) {
          sigs.push(t);
          if (/^export\s+interface\s+/.test(t) && t.endsWith('{')) {
            for (let j = i + 1; j < Math.min(lines.length, i + 12); j++) {
              const inn = lines[j].trim();
              if (inn && !inn.startsWith('//')) { sigs.push('  ' + inn); if (inn === '}') break; }
            }
          }
        }
      }
      if (sigs.length) out.push({ prio: 0, block: '--- ' + sharedRel + ' ---\n' + sigs.join('\n') });
    }
  }
  return out;
}

export function annotateTscErrorsWithSourceLines(errors: string[], code: string): string[] {
  const lines = String(code || '').split('\n');
  return errors.map((err) => {
    const m = err.match(/\((\d+),\d+\):/) || err.match(/:(\d+):\d+/);
    if (!m) return err;
    const ln = Number(m[1]);
    if (ln < 1 || ln > lines.length) return err;
    return `${err}\n  ↳ rad ${ln}: ${lines[ln - 1].trim().slice(0, 160)}`;
  });
}
