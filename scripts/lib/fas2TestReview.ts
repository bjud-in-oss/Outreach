import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { BidiLiveSession } from '../bidiLiveRunner.js';
import { resolvePhaseModel } from './liveModelPolicy.js';
import { shouldRecordFas3Critique } from './fas3Review.js';
import { runMicroChannel } from './fas1Sweep.js';
import { execCaptured } from './shellAndBackup.js';
import { extractTestFixtureFacts, detectAssertionStripping } from './gate3aSyntaxGuard.js';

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

export function filterTestTscDiagnostics(
  tscOutput: string,
  testFile: string,
  allTargetFiles: string[],
  missingTargetFiles: string[],
  ticketText?: string
): TestTscFilterResult {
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
    if (isBrownfield && ticketText && (line.includes('error TS2353:') || line.includes('error TS2339:'))) {
      const pm = line.match(/(?:and|Property)\s+'([a-zA-Z0-9_$]+)'\s+does not exist/);
      if (pm && !ticketText.includes(pm[1])) { hardErrors.push(line); continue; }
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
  return items.sort((x, y) => x.prio - y.prio).map((x) => x.block).join('\n').slice(0, maxChars);
}

export function buildPreFailFirstTestReviewInstruction(): string {
  return [
    'FÖREBYGGANDE TESTGRANSKNING (Att vända om, före Fail-First):',
    'Jämför biljettkontraktet noga mot den radnumrerade transienta testfilen.',
    'Flagga ENBART verkliga testbuggar med exakt radnummer:',
    '1. Logiska/matematiska motsägelser i assertions (t.ex. length <= 40 mot 42-teckens sträng, toHaveLength(1) följt av toEqual([]) på samma objekt, eller .trim() på mallsträng som skiftar radnummer från 2 till 1, samt .not.toContain() på text som kontraktet kräver ska bevaras).',
    '2. Testdata som strider mot kontraktets min/max-gränser eller logik (t.ex. maxTecken: 100 mot min(200), eller olika feltexter som förväntas ge identisk signatur).',
    '3. Bräckliga skiftlägeskänsliga .toContain()-kontroller på fri prosa eller påhittade rubriker/etiketter (t.ex. KONTRAKT:/KOD:) som inte är ordagrant citerade i kontraktet.',
    '4. Påhittade metoder/fält på orörda grannkontrakt.',
    '5. Saknad negativ/kontrast-assertion som uttryckligen krävs i Mekanisk Acceptans (t.ex. saknad .not.toContain() för filter/ANSI-strippning eller förbjuden sökväg lagd utanför testad sektion).',
    '6. Utelämnat uttryckligt delfall eller urvattnad assertion (t.ex. toBeGreaterThan(0) när kontraktet kräver exakta radnummer/värden, saknat strängliteral-/kontrastfall eller saknat hybrid/429-fall) samt global console.log/window-kapning.',
    '7. Felaktig fel-assertion mot befintlig Error-klass i GRANNKONTRAKT (t.ex. .toThrow("KOD")/.toThrow(/KOD/) när konstruktorns super(...) bygger message av annat argument än koden) eller ogiltig positiv Fail-First-fixture (t.ex. ReferenceError/SyntaxError när målfunktionen avvisar dem).',
    '8. Testfilen definierar lokala kopior/skuggor av målfunktioner i stället för att importera dem från måldomänen.',
    'Klaga ALDRIG på stil, extra hjälpfall, testindata inuti strängliteraler/fixtures (t.ex. as any i en sträng) eller att nya målfiler/exporter/delta-fält saknas ännu (avsiktligt Fail-First).',
    'Om testfilen är logiskt konsekvent mot kontraktet, svara ENBART exakt: INGEN',
  ].join(' ');
}

export function buildPreFailFirstTestReviewContext(
  ticketAnchor: string,
  testFilePath: string,
  testCode: string,
  tsc: TestTscFilterResult
): string {
  const cleanTicket = ticketAnchor.split('\n\nGRANNKONTRAKT')[0].split('\n\nBEFINTLIGA MÅLFILER')[0].slice(0, 6000);
  const nbPart = ticketAnchor.includes('\n\nGRANNKONTRAKT') ? ticketAnchor.split('\n\nGRANNKONTRAKT')[1].split('\n\nBEFINTLIGA MÅLFILER')[0].slice(0, 3500) : '';
  const numbered = testCode.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n').slice(0, 12000);
  const fixtureFacts = extractTestFixtureFacts(testCode, testFilePath);
  return [
    `--- BILJETTKONTRAKT ---\n${cleanTicket}`,
    nbPart ? `--- GRANNKONTRAKT${nbPart}` : '',
    tsc.hardErrors.length ? `--- MEKANISKA TS-FEL I TESTET ---\n${tsc.hardErrors.slice(0, 15).join('\n')}` : '',
    fixtureFacts ? `--- FIXTURE-FAKTA (MEKANISKT BERÄKNADE LÄNGDER & INRE RADNUMMER) ---\n${fixtureFacts}` : '',
    `--- TRANSIENT TESTFIL: ${testFilePath} ---\n${numbered}`,
  ].filter(Boolean).join('\n\n');
}

export function verifyPostRepairTestTsc(tscOutput: string, testFile: string, allTargets: string[], missingTargets: string[], ticketText?: string) {
  const r = filterTestTscDiagnostics(tscOutput, testFile, allTargets, missingTargets, ticketText);
  return { ok: r.hardErrors.length === 0, hardErrors: r.hardErrors };
}

export function guardPreLockRepairAssertions(beforeCode: string, afterCode: string, filePath: string, hasTscHardErrors: boolean) {
  const res = detectAssertionStripping(beforeCode, afterCode, filePath);
  if (!res.stripped) return { accepted: true, restoredCode: afterCode };
  const msg = `Pre-Lock-lagning raderade assertions (${res.beforeTotal} -> ${res.afterTotal}, tömda block: ${res.emptiedBlocks})`;
  if (hasTscHardErrors) throw new Error(`PRE_LOCK_ASSERTION_STRIP_ABORT: ${msg}`);
  return { accepted: false, restoredCode: beforeCode, reason: msg };
}

export function buildPreFailFirstRepairPrompt(transientTestFile: string, findings: string): string {
  return `ADR-019: Rör ALDRIG filer under src/features/ här! Laga ENBART följande testbrister i '${transientTestFile}' med apply_patch (behåll testet alibifritt utan vi.fn()/as any):\n\n${findings}`;
}

export async function granskaOchLagaTransientTest(params: {
  ai: any; startAnchor: string; systemInstruction: string; codegenTools: any[];
  executeTestOnlyTools: (name: string, args: any) => string;
  transientTestFile: string; transientTestFullPath: string;
  requiredFiles: string[]; reqCallsFlag: string; minTestsFlag: string;
}): Promise<{ fixed: boolean; findings: string }> {
  if (!fs.existsSync(params.transientTestFullPath)) return { fixed: false, findings: '' };
  const testCode = fs.readFileSync(params.transientTestFullPath, 'utf-8');
  const missing = params.requiredFiles.filter((f) => !fs.existsSync(path.resolve(process.cwd(), f)));
  let tscOut = '';
  try { tscOut = execSync('npx tsc --noEmit', { encoding: 'utf-8', stdio: 'pipe', cwd: process.cwd() }); }
  catch (err: any) { tscOut = [err?.stdout, err?.stderr].filter(Boolean).join('\n'); }
  const cleanTck = params.startAnchor.split('\n\nGRANNKONTRAKT')[0].split('\n\nBEFINTLIGA MÅLFILER')[0];
  const tsc = filterTestTscDiagnostics(tscOut, params.transientTestFile, params.requiredFiles, missing, cleanTck);

  let semReview = 'INGEN';
  const session = new BidiLiveSession({
    ai: params.ai,
    model: resolvePhaseModel('chat'),
    systemInstruction: buildPreFailFirstTestReviewInstruction(),
    thinkingLevel: 'MINIMAL',
  });
  try {
    semReview = await session.send(buildPreFailFirstTestReviewContext(params.startAnchor, params.transientTestFile, testCode, tsc), 90000);
  } catch (err: any) {
    console.warn('⚠️ [PRE-LOCK TESTGRANSKNING]: Semantisk granskning avbröts:', err?.message || err);
  } finally {
    session.close();
  }

  const hasSemDefect = shouldRecordFas3Critique(semReview);
  if (tsc.hardErrors.length === 0 && !hasSemDefect) {
    console.log('✅ [PRE-LOCK TESTGRANSKNING]: Transient test godkänt mot kontrakt och typer.');
    return { fixed: false, findings: '' };
  }

  const findings = [
    tsc.hardErrors.length ? `TS-FEL:\n${tsc.hardErrors.join('\n')}` : '',
    hasSemDefect ? `SEMANTISK GRANSKNING:\n${semReview}` : '',
  ].filter(Boolean).join('\n\n');
  console.warn(`\n⚠️ [PRE-LOCK TESTGRANSKNING]: Testbrist upptäckt före Fail-First — lagar '${params.transientTestFile}' (1 försök)...`);

  let patched = false;
  const trackedTools = (name: string, args: any): string => {
    const res = params.executeTestOnlyTools(name, args);
    if (name === 'apply_patch' || name === 'save_code') patched = true;
    return res;
  };
  const repairPrompt = buildPreFailFirstRepairPrompt(params.transientTestFile, findings);
  await runMicroChannel(params.ai, resolvePhaseModel('code'), 'Att vända om', repairPrompt, `${params.startAnchor}\n\nBEFINTLIGT TEST:\n${testCode}`, params.systemInstruction, params.codegenTools, trackedTools, {
    requireMutation: true, maxTurns: 4, onMutationCheck: () => patched,
    getFollowupPrompt: () => `Applicera nu korrigeringen på '${params.transientTestFile}' med apply_patch!`,
  });
  const afterRepair = fs.readFileSync(params.transientTestFullPath, 'utf-8');
  const guard = guardPreLockRepairAssertions(testCode, afterRepair, params.transientTestFile, tsc.hardErrors.length > 0);
  if (!guard.accepted) {
    fs.writeFileSync(params.transientTestFullPath, guard.restoredCode, 'utf-8');
    console.warn(`🛡️ [PRE-LOCK SKYDD]: ${guard.reason} — behåller ursprungligt Gate 3a-godkänt test.`);
    return { fixed: false, findings: '' };
  }
  execCaptured(`node scripts/drivers/ts.js --check-alibi --file ${params.transientTestFile}${params.reqCallsFlag}${params.minTestsFlag}`);
  const runTsc = () => { try { return execSync('npx tsc --noEmit', { encoding: 'utf-8', stdio: 'pipe', cwd: process.cwd() }); } catch (e: any) { return [e?.stdout, e?.stderr].filter(Boolean).join('\n'); } };
  let post = verifyPostRepairTestTsc(runTsc(), params.transientTestFile, params.requiredFiles, missing, cleanTck);
  if (!post.ok) {
    console.warn('⚠️ [PRE-LOCK EFTER-TSC]: Kvarvarande TS-fel — 1 sista riktad lagning...');
    let patched2 = false;
    const t2 = (n: string, a: any) => { const r = params.executeTestOnlyTools(n, a); if (n === 'apply_patch' || n === 'save_code') patched2 = true; return r; };
    const cur = fs.readFileSync(params.transientTestFullPath, 'utf-8');
    await runMicroChannel(params.ai, resolvePhaseModel('code'), 'Att vända om', buildPreFailFirstRepairPrompt(params.transientTestFile, 'TS-FEL EFTER LAGNING:\n' + post.hardErrors.join('\n')), `${params.startAnchor}\n\nBEFINTLIGT TEST:\n${cur}`, params.systemInstruction, params.codegenTools, t2, { requireMutation: true, maxTurns: 3, onMutationCheck: () => patched2 });
    execCaptured(`node scripts/drivers/ts.js --check-alibi --file ${params.transientTestFile}${params.reqCallsFlag}${params.minTestsFlag}`);
    post = verifyPostRepairTestTsc(runTsc(), params.transientTestFile, params.requiredFiles, missing, cleanTck);
    if (!post.ok) throw new Error('PRE_LOCK_TSC_ABORT: Kvarvarande TS-fel i testet efter lagning:\n' + post.hardErrors.join('\n'));
  }
  return { fixed: true, findings };
}
