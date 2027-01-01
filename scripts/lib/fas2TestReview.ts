import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { BidiLiveSession } from '../bidiLiveRunner.js';
import { resolvePhaseModel, resolveCodeReviewModel } from './liveModelPolicy.js';
import { shouldRecordFas3Critique } from './fas3Review.js';
import { runMicroChannel } from './fas1Sweep.js';
import { execCaptured } from './shellAndBackup.js';
import { extractTestFixtureFacts, detectAssertionStripping, findNearEnumTypoAssertions } from './gate3aSyntaxGuard.js';

import { filterTestTscDiagnostics, extractNeighborSignatures, annotateTscErrorsWithSourceLines } from './fas2TestReviewHelpers.js';
import type { TestTscFilterResult } from './fas2TestReviewHelpers.js';
export type { TestTscFilterResult };
export { filterTestTscDiagnostics, extractNeighborSignatures, annotateTscErrorsWithSourceLines };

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
  const rawNum = testCode.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
  const numbered = rawNum.length > 22000 ? rawNum.slice(0, 22000) + '\n... [TRUNKERAD AV KONTEXTFÖNSTER — EJ SYNTAXFEL]' : rawNum;
  const fixtureFacts = extractTestFixtureFacts(testCode, testFilePath);
  return [
    `--- BILJETTKONTRAKT ---\n${cleanTicket}`,
    nbPart ? `--- GRANNKONTRAKT${nbPart}` : '',
    tsc.hardErrors.length ? `--- MEKANISKA TS-FEL I TESTET ---\n${tsc.hardErrors.slice(0, 15).join('\n')}` : '',
    fixtureFacts ? `--- FIXTURE-FAKTA (MEKANISKT BERÄKNADE LÄNGDER & INRE RADNUMMER) ---\n${fixtureFacts}` : '',
    `--- TRANSIENT TESTFIL: ${testFilePath} ---\n${numbered}`,
  ].filter(Boolean).join('\n\n');
}

export function verifyPostRepairTestTsc(tscOutput: string, testFile: string, allTargets: string[], missingTargets: string[], ticketText?: string, testCode?: string) {
  const r = filterTestTscDiagnostics(tscOutput, testFile, allTargets, missingTargets, ticketText, testCode);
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

export function createPreLockReviewSessionConfig(
  ai: any,
  env: Record<string, string | undefined> = process.env
) {
  return { ai, model: resolveCodeReviewModel('pre_lock', env), systemInstruction: buildPreFailFirstTestReviewInstruction(), thinkingLevel: 'MINIMAL' as const };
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
  const tsc = filterTestTscDiagnostics(tscOut, params.transientTestFile, params.requiredFiles, missing, cleanTck, testCode);

  let semReview = 'INGEN';
  const session = new BidiLiveSession(createPreLockReviewSessionConfig(params.ai));
  try {
    semReview = await session.send(buildPreFailFirstTestReviewContext(params.startAnchor, params.transientTestFile, testCode, tsc), 90000);
  } catch (err: any) {
    console.warn('⚠️ [PRE-LOCK TESTGRANSKNING]: Semantisk granskning avbröts:', err?.message || err);
  } finally {
    session.close();
  }

  const hasSemDefect = shouldRecordFas3Critique(semReview);
  const mechHard = [...annotateTscErrorsWithSourceLines(tsc.hardErrors, testCode), ...findNearEnumTypoAssertions(testCode, cleanTck, params.transientTestFile)];
  if (mechHard.length === 0 && !hasSemDefect) {
    console.log('✅ [PRE-LOCK TESTGRANSKNING]: Transient test godkänt mot kontrakt och typer.');
    return { fixed: false, findings: '' };
  }

  const findings = [
    mechHard.length ? `TS-FEL & KONTRAKTSFEL:\n${mechHard.join('\n')}` : '',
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
  const guard = guardPreLockRepairAssertions(testCode, afterRepair, params.transientTestFile, mechHard.length > 0);
  if (!guard.accepted) {
    fs.writeFileSync(params.transientTestFullPath, guard.restoredCode, 'utf-8');
    console.warn(`🛡️ [PRE-LOCK SKYDD]: ${guard.reason} — behåller ursprungligt Gate 3a-godkänt test.`);
    return { fixed: false, findings: '' };
  }
  execCaptured(`node scripts/drivers/ts.js --check-alibi --file ${params.transientTestFile}${params.reqCallsFlag}${params.minTestsFlag}`);
  const runTsc = () => { try { return execSync('npx tsc --noEmit', { encoding: 'utf-8', stdio: 'pipe', cwd: process.cwd() }); } catch (e: any) { return [e?.stdout, e?.stderr].filter(Boolean).join('\n'); } };
  let post = verifyPostRepairTestTsc(runTsc(), params.transientTestFile, params.requiredFiles, missing, cleanTck, afterRepair);
  if (!post.ok) {
    console.warn('⚠️ [PRE-LOCK EFTER-TSC]: Kvarvarande TS-fel — 1 sista riktad lagning...');
    let patched2 = false;
    const t2 = (n: string, a: any) => { const r = params.executeTestOnlyTools(n, a); if (n === 'apply_patch' || n === 'save_code') patched2 = true; return r; };
    const cur = fs.readFileSync(params.transientTestFullPath, 'utf-8');
    await runMicroChannel(params.ai, resolvePhaseModel('code'), 'Att vända om', buildPreFailFirstRepairPrompt(params.transientTestFile, 'TS-FEL EFTER LAGNING:\n' + annotateTscErrorsWithSourceLines(post.hardErrors, cur).join('\n')), `${params.startAnchor}\n\nBEFINTLIGT TEST:\n${cur}`, params.systemInstruction, params.codegenTools, t2, { requireMutation: true, maxTurns: 3, onMutationCheck: () => patched2 });
    execCaptured(`node scripts/drivers/ts.js --check-alibi --file ${params.transientTestFile}${params.reqCallsFlag}${params.minTestsFlag}`);
    post = verifyPostRepairTestTsc(runTsc(), params.transientTestFile, params.requiredFiles, missing, cleanTck, fs.readFileSync(params.transientTestFullPath, 'utf-8'));
    if (!post.ok) throw new Error('PRE_LOCK_TSC_ABORT: Kvarvarande TS-fel i testet efter lagning:\n' + post.hardErrors.join('\n'));
  }
  return { fixed: true, findings };
}
