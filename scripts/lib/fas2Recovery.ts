import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { selectRelevantRetryFiles, extractErrorSignature, buildRetryAnchor, getRequiredFiles, extractPermanentRegressionFiles, buildPermanentRegressionContext } from './ticketAndAnchor.js';
import { planContextBatches, buildCrashDumpPayload } from './contextBatcher.js';
import { diagnostiseraRotOrsak } from './channelRunner.js';
import { runMicroChannel } from './fas1Sweep.js';
import { execCaptured, restoreProdFilesBeforeTestReopen, assertReopenedTestFailsFirst } from './shellAndBackup.js';
import { verifyPostRepairTestTsc, buildPreFailFirstRepairPrompt } from './fas2TestReview.js';
import { resolvePhaseModel } from './liveModelPolicy.js';

export interface RecoveryState { innerAttempts: number; reversals: number; lastErrorSig?: string; stagnantCount?: number; testReopenCount?: number; }

export function assertProgressOrAbort(state: RecoveryState, currentSig: string): void {
  const norm = currentSig.replace(/\b\d+ms\b/g, 'Xms').trim();
  if (norm && state.lastErrorSig === norm) state.stagnantCount = (state.stagnantCount || 0) + 1;
  else { state.lastErrorSig = norm; state.stagnantCount = 0; }
  if ((state.stagnantCount || 0) >= 2) throw new Error(`STAGNATION_ABORT: Samma felsignatur upprepades 3 gånger i rad utan framsteg:\n${norm}`);
}

function isProdTargetTestBugClause(clause: string): boolean {
  return /\b(?:TRANSIENT_)?TESTBUGG(?:AR|EN|ARNA)?\b\s+(?:i|på)\s+(?:målfil\w*|källkod\w*|produktions\w*|implementation\w*|src\/features\/(?![^\s,;()]*(?:__tests__\/|\.(?:test|spec)\.[tj]sx?))|(?!(?:transient_|[^\s,;()]*(?:__tests__\/|\.(?:test|spec)\.[tj]sx?)))[a-zA-Z0-9_./-]+\.[tj]sx?\b)/i.test(clause);
}

function isNegatedTestBugClause(clause: string): boolean {
  const parts = clause.split(/(?:[:,]|\b(?:vilket|därför|men|dock)\b)/i).filter((x) => /\b(?:TRANSIENT_)?TESTBUGG(?:AR|EN|ARNA)?\b/i.test(x));
  return parts.length > 0 && parts.every((x) => /\b(ing(?:en|a)|inte|ej|utan|uteslut\w*|avvis\w*|sakna\w*)\b.*\b(?:TRANSIENT_)?TESTBUGG(?:AR|EN|ARNA)?\b/i.test(x) || /\b(?:TRANSIENT_)?TESTBUGG(?:AR|EN|ARNA)?\b.*\b(uteslut\w*|avvis\w*|föreligger inte|ej bevisad\w*|saknas)\b/i.test(x));
}
export function assertNoTestBugOrAbort(diagnosis: string): void {
  for (const raw of diagnosis.split('\n')) {
    const clean = raw.replace(/[*`]/g, '').replace(/(^|\s)_([^_\s][^_]*)_(?=\s|$|[.,;!?])/g, '$1$2');
    for (const clause of clean.split(/(?:\.(?=\s|$)|[;!?]+)/)) {
      if (!/\bTESTBUGG(?:AR|EN|ARNA)?\b/i.test(clause)) continue;
      if (isProdTargetTestBugClause(clause)) continue;
      if (isNegatedTestBugClause(clause)) continue;
      throw new Error('TESTBUGG_ABORT: 5-Varför Kanal 2 bedömde att roten sitter i det transienta testet. Avbryter Fas 2 för att undvika fusk-kod mot ADR-019.');
    }
  }
}
const MAX_OUTER_REVERSALS = 4;
const MAX_INNER_ATTEMPTS = 3;

export function shouldEscalateToOuterReversal(state: RecoveryState): boolean {
  return state.innerAttempts > MAX_INNER_ATTEMPTS || (state.stagnantCount || 0) >= 1;
}

export function buildDiagnosticSourceContext(
  pass1: Array<{ path: string; content: string }>, transientTestFile: string, testContent: string, gitDiff?: string, regressionContext?: string, ticketContract?: string
): string {
  const src = pass1.map((p) => `--- ${p.path} ---\n${p.content}`).join('\n\n');
  const diffPart = gitDiff?.trim() ? `\n\n--- GIT DIFF (ÄNDRAT I FAS 2) ---\n${gitDiff.trim().slice(0, 3500)}` : '';
  const regPart = regressionContext?.trim() ? `\n\n${regressionContext.trim()}` : '';
  const tckPart = ticketContract?.trim() ? `--- BILJETTKONTRAKT ---\n${ticketContract.trim().slice(0, 3000)}\n\n` : '';
  return `${tckPart}--- ${transientTestFile} (TESTFIL) ---\n${testContent.slice(0, 8000)}${regPart}${diffPart}\n\n${src}`.trim();
}

export function isConfirmedTestBug(diagnosis: string): boolean {
  try { assertNoTestBugOrAbort(diagnosis); return false; } catch { return true; }
}

export function hasConfirmedTransientTestBug(diagnosis: string): boolean {
  for (const raw of (diagnosis || '').split('\n')) {
    for (const clause of raw.replace(/[*`]/g, '').split(/(?:\.(?=\s|$)|[;!?]+)/)) {
      if (!/\b(?:TRANSIENT_)?TESTBUGG(?:AR|EN|ARNA)?\b/i.test(clause)) continue;
      if (isProdTargetTestBugClause(clause)) continue;
      if (!/\b(?:TRANSIENT_TESTBUGG|transient_[a-zA-Z0-9_-]+(?:\.test\.[tj]sx?)?|transienta?\s+test(?:et|filen)?)\b/i.test(clause)) continue;
      if (isNegatedTestBugClause(clause)) continue;
      return true;
    }
  }
  return false;
}

export async function hanteraTestbuggAteroppning(
  state: RecoveryState, diagnosis: string, errorLog: string,
  reopenFn?: (diagnosis: string, errorLog: string) => Promise<void>
): Promise<boolean> {
  const hasPermReg = extractPermanentRegressionFiles(errorLog).length > 0;
  const transientBug = hasConfirmedTransientTestBug(diagnosis);
  if (hasPermReg && !transientBug) return false;
  if (!transientBug && !isConfirmedTestBug(diagnosis)) return false;
  if (!reopenFn || (state.testReopenCount || 0) >= 1) { if (hasPermReg) throw new Error('TESTBUGG_ABORT: Transient test motsäger permanent regressionstest.'); assertNoTestBugOrAbort(diagnosis); }
  state.testReopenCount = (state.testReopenCount || 0) + 1;
  state.innerAttempts = 0; state.stagnantCount = 0; state.lastErrorSig = undefined;
  await reopenFn!(diagnosis, errorLog);
  return true;
}

export async function ateroppnaTransientTestEnGang(p: {
  ai: any; startAnchor: string; systemInstruction: string; codegenTools: any[];
  executeTestOnlyTools: (name: string, args: any) => string;
  transientTestFile: string; transientTestFullPath: string;
  requiredFiles: string[]; reqCallsFlag: string; minTestsFlag: string;
  diagnosis: string; errorLog: string; modifiedFiles?: string[]; isInvalidFailFirst?: (o: string) => boolean; rootDir?: string;
}): Promise<void> {
  if (!fs.existsSync(p.transientTestFullPath)) throw new Error('TESTBUGG_REOPEN_FAILED: Testfil saknas.');
  console.warn(`\n🔄 [PRÖVNINGSPORT ÅTERÖPPNAD 1/1]: 5-Varför bekräftade TESTBUGG — lagar '${p.transientTestFile}'...`);
  if (p.modifiedFiles?.length) restoreProdFilesBeforeTestReopen(p.modifiedFiles, p.rootDir);
  const cur = fs.readFileSync(p.transientTestFullPath, 'utf-8');
  let patched = false;
  const tools = (n: string, a: any) => { const r = p.executeTestOnlyTools(n, a); if (n === 'apply_patch' || n === 'save_code') patched = true; return r; };
  const findings = `FELLOGG:\n${p.errorLog.slice(0, 2500)}\n\n5-VARFÖR-DIAGNOS:\n${p.diagnosis.slice(0, 2500)}`;
  await runMicroChannel(p.ai, resolvePhaseModel('code'), 'Att vända om', buildPreFailFirstRepairPrompt(p.transientTestFile, findings), `${p.startAnchor}\n\nBEFINTLIGT TEST:\n${cur}`, p.systemInstruction, p.codegenTools, tools, { requireMutation: true, maxTurns: 4, onMutationCheck: () => patched });
  if (!patched) throw new Error('TESTBUGG_REOPEN_FAILED: Ingen ändring applicerades på testfilen.');
  execCaptured(`node scripts/drivers/ts.js --check-alibi --file ${p.transientTestFile}${p.reqCallsFlag}${p.minTestsFlag}`);
  let tscOut = '';
  try { tscOut = execSync('npx tsc --noEmit', { encoding: 'utf-8', stdio: 'pipe', cwd: process.cwd() }); }
  catch (e: any) { tscOut = [e?.stdout, e?.stderr].filter(Boolean).join('\n'); }
  const missing = p.requiredFiles.filter((f) => !fs.existsSync(path.resolve(process.cwd(), f)));
  const cleanTck = p.startAnchor.split('\n\nGRANNKONTRAKT')[0].split('\n\nBEFINTLIGA MÅLFILER')[0];
  const post = verifyPostRepairTestTsc(tscOut, p.transientTestFile, p.requiredFiles, missing, cleanTck, fs.readFileSync(p.transientTestFullPath, 'utf-8'));
  if (!post.ok) throw new Error('TESTBUGG_REOPEN_TSC_ABORT:\n' + post.hardErrors.join('\n'));
  assertReopenedTestFailsFirst(p.transientTestFile, p.isInvalidFailFirst);
}


export async function korMaintValidering(
  ai: any, modelName: string, ticketPath: string, systemInstruction: string,
  codegenTools: any[], executeFas2Tools: (name: string, args: any) => string, isFas2Complete: () => boolean
): Promise<void> {
  const ticketId = path.basename(ticketPath, '.md');
  let attempts = 0;
  let prevSig = '';

  while (attempts < 4) {
    attempts++;
    console.log(`\n🔍 [MAINT-VALIDERING]: Kör maintValidation.ts (Försök ${attempts}/4)...`);
    try {
      execSync('npx tsx scripts/lib/maintValidation.ts', { stdio: 'pipe', cwd: process.cwd(), encoding: 'utf-8' });
      console.log('✅ [MAINT-VALIDERING]: Samtliga kontroller godkända!');
      return;
    } catch (err: any) {
      const errLog = [err?.stdout, err?.stderr].filter(Boolean).join('\n').trim() || err?.message || String(err);
      console.error(errLog.slice(0, 3000));
      const currentSig = extractErrorSignature(errLog);

      if (attempts > 1 && currentSig && currentSig === prevSig) { console.error('❌ [MAINT]: Ingeniörsmässigt framsteg uteblev – avbryter loop i förtid.'); process.exit(1); }
      prevSig = currentSig;
      if (attempts >= 4) { console.error('❌ [MAINT]: Maximalt antal självrättningsförsök (4) uppnått.'); process.exit(1); }

      const ticketPrompt = fs.existsSync(ticketPath) ? fs.readFileSync(ticketPath, 'utf-8') : ticketId;
      const reqFiles = getRequiredFiles(ticketPrompt, true, 'scripts');
      const mentioned = (errLog.match(/(?:scripts|src)\/[^\s:()'"]+\.(?:tsx|ts|js)\b/g) || []);
      const allSourceFiles = Array.from(new Set([...reqFiles, ...mentioned]));
      const sourceContext = allSourceFiles
        .filter((f) => fs.existsSync(path.resolve(process.cwd(), f)))
        .map((f) => `--- ${f} ---\n${fs.readFileSync(path.resolve(process.cwd(), f), 'utf-8')}`)
        .join('\n\n');

      const diag = await diagnostiseraRotOrsak(ai, modelName, ticketId, errLog, sourceContext, systemInstruction);
      const repairPrompt = `Självrättning (Försök ${attempts}/4) för ${ticketId}. Använd 'apply_patch' för att laga felen.\n\nFELUTDRAG:\n${currentSig}\n\nROTORSAKSDIAGNOS:\n${diag}\n\nKÄLLKOD:\n${sourceContext.slice(0, 18000)}`;

      let repaired = false;
      const trackedRepairTools = (name: string, args: any): string => {
        const res = executeFas2Tools(name, args);
        if (name === 'apply_patch' || name === 'save_code') repaired = true;
        return res;
      };
      await runMicroChannel(ai, modelName, 'Att vända om', repairPrompt, currentSig, systemInstruction, codegenTools, trackedRepairTools, {
        requireMutation: true,
        maxTurns: 6,
        onMutationCheck: () => repaired,
        getFollowupPrompt: () => 'Du har inspekterat filen. Applicera nu lagningen med apply_patch omedelbart!'
      });
    }
  }
}

export function createInnerRepairToolGuard(executeFas2Tools: (name: string, args: any) => string, transientTestFile: string, canEscalate: boolean) {
  const norm = (x: string) => String(x || '').replace(/\\/g, '/').replace(/^\.\//, '');
  let mutated = false, testBugSuspected = false;
  const tool = (name: string, args: any): string => {
    const isWrite = name === 'apply_patch' || name === 'save_code';
    if (canEscalate && isWrite && (norm(args?.file_path) === norm(transientTestFile) || testBugSuspected)) {
      testBugSuspected = true;
      throw new Error('TESTBUGG_ESKALERA: Avsluta nu utan kodändring så 5-Varför prövar testfilen.');
    }
    const res = executeFas2Tools(name, args);
    if (isWrite) mutated = true;
    return res;
  };
  return { tool, isMutated: () => mutated, isTestBugSuspected: () => testBugSuspected };
}

export async function hanteraFas2TestFel(
  ai: any, modelName: string, targetDomain: string, startAnchor: string, systemInstruction: string,
  codegenTools: any[], executeFas2Tools: (name: string, args: any) => string, transientTestFile: string,
  modifiedFiles: string[], state: RecoveryState, errorLog: string,
  reopenTestPort?: (diagnosis: string, errorLog: string) => Promise<void>
): Promise<RecoveryState> {
  state.innerAttempts++;
  const sig = extractErrorSignature(errorLog);
  assertProgressOrAbort(state, sig);

  if (shouldEscalateToOuterReversal(state)) {
    state.innerAttempts = 0;
    state.reversals++;
    if (state.reversals > MAX_OUTER_REVERSALS) {
      const payload = buildCrashDumpPayload({ targetDomain, reversals: state.reversals, errorLog, modifiedFiles });
      fs.writeFileSync(path.join(process.cwd(), 'doc', 'LAST_CYCLE', 'CRASH_DUMP.json'), JSON.stringify(payload, null, 2), 'utf-8');
      throw new Error(`❌ Yttre omvändelsegräns (4) överskriden: ${sig}`);
    }
    const relevant = selectRelevantRetryFiles(modifiedFiles, errorLog);
    const batch = planContextBatches(relevant, errorLog, 20000);
    const testTxt = fs.existsSync(transientTestFile) ? fs.readFileSync(transientTestFile, 'utf-8') : '';
    let domainDiff = '';
    try { domainDiff = execSync(`git diff -- src/features/${targetDomain}`, { encoding: 'utf-8', stdio: 'pipe', cwd: process.cwd() }); } catch (e) { void e; }
    const regCtx = buildPermanentRegressionContext(errorLog);
    const diagCtx = buildDiagnosticSourceContext(batch.pass1, transientTestFile, testTxt, domainDiff, regCtx, startAnchor);
    const diag = await diagnostiseraRotOrsak(ai, modelName, targetDomain, errorLog, diagCtx, systemInstruction);
    if (await hanteraTestbuggAteroppning(state, diag, errorLog, reopenTestPort)) return state;
    const anchor = buildRetryAnchor(regCtx ? `${testTxt}\n\n${regCtx}` : testTxt, batch.pass1.map((p) => `--- ${p.path} ---\n${p.content}`).join('\n'), `${errorLog}\n\nDIAGNOS:\n${diag}`);
    let outerMutated = false;
    const outerTools = (name: string, args: any): string => {
      const res = executeFas2Tools(name, args);
      if (name === 'apply_patch' || name === 'save_code') outerMutated = true;
      return res;
    };
    await runMicroChannel(ai, modelName, 'Att vända om', 'Åtgärda källkoden utifrån 5-Varför-diagnosen med apply_patch.', anchor, systemInstruction, codegenTools, outerTools, {
      requireMutation: true,
      maxTurns: 6,
      onMutationCheck: () => outerMutated,
      getFollowupPrompt: () => 'Du har inspekterat koden. Applicera nu ändringen med apply_patch omedelbart!'
    });
    return state;
  }

  const relevant = selectRelevantRetryFiles(modifiedFiles, errorLog);
  const srcSummary = relevant
    .filter((f) => fs.existsSync(path.resolve(process.cwd(), f)))
    .map((f) => `--- ${f} ---\n${fs.readFileSync(path.resolve(process.cwd(), f), 'utf-8')}`)
    .join('\n\n');
  const regIn = buildPermanentRegressionContext(errorLog), tIn = fs.existsSync(transientTestFile) ? fs.readFileSync(transientTestFile, 'utf-8') : '';
  const anchor = buildRetryAnchor(regIn ? `${tIn}\n\n${regIn}` : tIn, srcSummary, errorLog);
  const guard = createInnerRepairToolGuard(executeFas2Tools, transientTestFile, Boolean(reopenTestPort && (state.testReopenCount || 0) < 1));
  await runMicroChannel(ai, modelName, 'Att vända om', `Laga testfelet (inre försök ${state.innerAttempts}/${MAX_INNER_ATTEMPTS}) med apply_patch.\n${startAnchor.slice(0, 2000)}`, anchor, systemInstruction, codegenTools, guard.tool, {
    requireMutation: true, maxTurns: 5, onMutationCheck: () => guard.isMutated() || guard.isTestBugSuspected(),
    getFollowupPrompt: () => 'Du har läst filen. Applicera nu ändringen med apply_patch omedelbart!'
  });
  if (guard.isTestBugSuspected()) {
    state.innerAttempts = MAX_INNER_ATTEMPTS;
    return hanteraFas2TestFel(ai, modelName, targetDomain, startAnchor, systemInstruction, codegenTools, executeFas2Tools, transientTestFile, modifiedFiles, state, errorLog, reopenTestPort);
  }
  return state;
}
