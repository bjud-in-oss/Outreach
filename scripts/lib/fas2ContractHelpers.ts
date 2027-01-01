import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

export function isInvalidFailFirstOutput(output: string): boolean {
  const clean = output.replace(/\x1b\[[0-9;]*m/g, '');
  if (/Transform failed|SyntaxError:|ReferenceError:|Cannot find package|Require stack:/i.test(clean)) return true;
  if (/AssertionError:|TypeError:\s+.*\bis not a function\b/i.test(clean)) return false;
  return /TypeError:/i.test(clean);
}

export function shouldRunDomainRegression(rootDir: string, targetDomain: string): boolean {
  return fs.existsSync(path.join(rootDir, 'src', 'features', targetDomain, '__tests__'));
}

export function filterTscDiagnosticsForFiles(tscOutput: string, files: string[]): string[] {
  const norm = files.map((f) => f.replace(/\\/g, '/').replace(/^\.\//, ''));
  return tscOutput.split('\n').map((l) => l.trim()).filter((l) =>
    l.includes('error TS') && norm.some((f) => l.startsWith(f + '(') || l.startsWith(f + ':'))
  );
}

export function assertScopedTypeCheck(modifiedFiles: string[], runner?: () => string, extraFiles: string[] = []): void {
  const norm = (f: string) => f.replace(/\\/g, '/').replace(/^\.\//, '');
  const prod = modifiedFiles.map(norm).filter((f) => /\.(ts|tsx)$/.test(f) && !/__tests__|\.(test|spec)\./.test(f));
  const targets = Array.from(new Set([...prod, ...extraFiles.map(norm).filter((f) => /\.(ts|tsx)$/.test(f))]));
  if (targets.length === 0) return;
  let out = '';
  if (runner) { out = runner(); } else {
    try { out = execSync('npx tsc --noEmit', { encoding: 'utf-8', stdio: 'pipe', cwd: process.cwd() }); }
    catch (err: any) { out = [err?.stdout, err?.stderr].filter(Boolean).join('\n'); }
  }
  const hits = filterTscDiagnosticsForFiles(out, targets);
  if (hits.length > 0) throw new Error('TS-TYPFEL i ändrade målfiler:\n' + hits.slice(0, 20).join('\n'));
}

export function extractRequiredCalls(ticketText: string, sourceText = ''): string[] {
  const acceptPart = (ticketText.split('**Mekanisk Acceptans:**')[1] || '').split(/\n##\s/)[0];
  const ban = new Set(['expect','vi','fs','path','z','async','await','describe','it','test','if','for','while','switch','catch','return','typeof','new']);
  const callCands = Array.from(new Set((acceptPart.match(/`([^`]+)`/g) || []).flatMap((m) => [...m.matchAll(/(?<![a-zA-Z0-9_$åäöÅÄÖ])([a-z][a-zA-Z0-9_$]*)\(/g)].map((x) => x[1])))).filter((fn) => !ban.has(fn));
  const contract = (ticketText.split(/^##\s+Exakta Kontrakt[^\n]*$/im)[1] || '').split(/\n(?:##\s|\*\*Mekanisk Acceptans)/)[0];
  const refText = contract + '\n' + sourceText;
  const knownAll = new Set([...refText.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/g)].map((x) => x[1]));
  const knownFns = new Set([
    ...[...refText.matchAll(/\bexport\s+(?:async\s+)?function\s+([a-z][a-zA-Z0-9_$]*)/g)].map((x) => x[1]),
    ...[...refText.matchAll(/\bexport\s+const\s+([a-z][a-zA-Z0-9_$]*)\s*=\s*(?:async\s*)?\(/g)].map((x) => x[1]),
  ]);
  const out = new Set(knownAll.size > 0 ? callCands.filter((fn) => knownAll.has(fn)) : callCands);
  if (knownFns.size > 0) {
    const negRx = /\b(?:aldrig|inte|ej|utan|förbjud\w*|undvik\w*|rör\s+aldrig|skippa\w*)\s+[^.!?;,\n]{0,25}$/i;
    for (const m of acceptPart.matchAll(/`([a-z][a-zA-Z0-9_$]*)`/g)) {
      const fn = m[1];
      if (ban.has(fn) || !knownFns.has(fn)) continue;
      if (negRx.test(acceptPart.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0))) continue;
      out.add(fn);
    }
  }
  return Array.from(out);
}

export function countAcceptanceItems(ticketText: string): number {
  const part = (ticketText.split('**Mekanisk Acceptans:**')[1] || '').split(/\n##\s/)[0];
  return (part.match(/^\s*\d+\.\s+/gm) || []).length;
}

export function buildTestStageAnchor(startAnchor: string, prepackedBody: string, neighborSigs = ''): string {
  const nb = neighborSigs ? `\n\nGRANNKONTRAKT (SKRIVSKYDDAD REFERENS):\n${neighborSigs}` : '';
  const ex = prepackedBody ? `\n\nBEFINTLIGA MÅLFILER (SKRIVSKYDDAD REFERENS — RÖR ALDRIG FÖRE FAIL-FIRST):\n${prepackedBody}` : '';
  return `${startAnchor}${nb}${ex}`;
}

export function buildGate3aRecoveryPrompt(transientTestFile: string, errMessage: string): string {
  return `Gate 3a underkände testet!\nFELLOGG:\n${errMessage}\nADR-019: Rör ALDRIG filer under src/features/ här! Åtgärda ENBART '${transientTestFile}' utan vi.fn()/vi.spyOn(), tautologier eller lokala kopior av källkod.`;
}
