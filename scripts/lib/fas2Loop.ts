import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { runMicroChannel } from './fas1Sweep.js';
import { execCaptured } from './shellAndBackup.js';
import { getRequiredFiles, extractErrorSignature } from './ticketAndAnchor.js';
import { planContextBatches } from './contextBatcher.js';
import { hanteraFas2TestFel, RecoveryState, korMaintValidering, ateroppnaTransientTestEnGang } from './fas2Recovery.js';
import { granskaOchLagaTransientTest, extractNeighborSignatures } from './fas2TestReview.js';

export function createAdr019DeadlockTracker(executeTool: (name: string, args: any) => string) {
  let adr019Rejected = false;
  let codeMutated = false;

  const wrappedExecuteTool = (name: string, args: any): string => {
    try {
      const res = executeTool(name, args);
      if (name === 'apply_patch' || name === 'save_code') codeMutated = true;
      return res;
    } catch (err: any) {
      if (err?.message && String(err.message).includes('ADR-019')) adr019Rejected = true;
      throw err;
    }
  };

  const resetRound = () => { adr019Rejected = false; codeMutated = false; };
  const assertNoDeadlock = () => { if (adr019Rejected && !codeMutated) throw new Error('ADR-019_DEADLOCK'); };

  return { wrappedExecuteTool, resetRound, assertNoDeadlock };
}

export function isInvalidFailFirstOutput(output: string): boolean {
  const clean = output.replace(/\x1b\[[0-9;]*m/g, '');
  if (/Transform failed|SyntaxError:|ReferenceError:|Cannot find package/i.test(clean)) return true;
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
  const cands = Array.from(new Set((acceptPart.match(/`([^`]+)`/g) || []).flatMap((m) => [...m.matchAll(/(?<![a-zA-Z0-9_$åäöÅÄÖ])([a-z][a-zA-Z0-9_$]*)\(/g)].map((x) => x[1])))).filter((fn) => !ban.has(fn));
  const contract = (ticketText.split(/^##\s+Exakta Kontrakt[^\n]*$/im)[1] || '').split(/\n(?:#{2,3}\s|\*\*Mekanisk Acceptans)/)[0];
  const known = new Set([...(contract + '\n' + sourceText).matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|var|class)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)/g)].map((x) => x[1]));
  return known.size > 0 ? cands.filter((fn) => known.has(fn)) : cands;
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

export async function rebuildAfterTestReopenIfNeeded(
  prevReopenCount: number, currentReopenCount: number, modifiedFiles: string[], transientTestFile: string,
  runFullConstruction: (rebuiltTestSnippet?: string) => Promise<void>, readTestFile?: (p: string) => string
): Promise<boolean> {
  if (currentReopenCount <= prevReopenCount) return false;
  const keep = modifiedFiles.filter((f) => f === transientTestFile);
  modifiedFiles.length = 0; modifiedFiles.push(...keep);
  const raw = readTestFile ? readTestFile(transientTestFile) : (fs.existsSync(transientTestFile) ? fs.readFileSync(transientTestFile, 'utf-8') : '');
  await runFullConstruction(raw.slice(0, 10000));
  return true;
}

export async function korFas2Loop(
  ai: any,
  modelName: string,
  isMaint: boolean,
  targetDomain: string,
  startAnchor: string,
  systemInstruction: string,
  codegenTools: any[],
  executeFas2Tools: (name: string, args: any) => string,
  fas2Prompt: string,
  isFas2Complete: () => boolean,
  getFas2FollowupPrompt: () => string,
  transientTestFile: string,
  transientTestFullPath: string,
  syncDomainBarrel: () => void,
  modifiedFiles: string[],
  fas2Metrics?: { retries: number; reversals: number }
): Promise<string> {
  const existingTargetFiles = getRequiredFiles(startAnchor, isMaint, targetDomain)
    .filter((f) => fs.existsSync(path.resolve(process.cwd(), f)));
  let prepackedBody = '';
  if (existingTargetFiles.length > 0) {
    const batchPlan = planContextBatches(existingTargetFiles, '', 24000);
    const packedPass1 = batchPlan.pass1
      .map((entry) => `\n--- ${entry.path} (${entry.lineCount} rader) ---\n${entry.content}`)
      .join('\n');
    const pass2Notice = batchPlan.pass2.length > 0
      ? `\n\n⚠️ Följande målfiler rymdes inte i första 24K-fönstret och måste läsas med 'read_file' vid behov: ${batchPlan.pass2.map((e) => e.path).join(', ')}`
      : '';
    prepackedBody = `${packedPass1}${pass2Notice}`;
  }
  const neighborSigs = isMaint ? '' : extractNeighborSignatures(process.cwd(), targetDomain, existingTargetFiles);
  const testStageAnchor = buildTestStageAnchor(startAnchor, prepackedBody, neighborSigs);
  const enrichedFas2Anchor = prepackedBody ? `${startAnchor}\n\nBEFINTLIGA MÅLFILER (FÖRBEREDDA FÖR KIRURGISK apply_patch):\n${prepackedBody}` : startAnchor;

  const executeTestOnlyTools = (name: string, args: any): string => {
    if ((name === 'save_code' || name === 'apply_patch') && args?.file_path !== transientTestFile) {
      throw new Error(`ADR-019 SPÄRR: Endast '${transientTestFile}' får skrivas före Fail-First.`);
    }
    return executeFas2Tools(name, args);
  };

  let reqCallsFlag = '', minTestsFlag = '';
  if (!isMaint) {
    const promisedFns = extractRequiredCalls(startAnchor, prepackedBody);
    reqCallsFlag = promisedFns.length > 0 ? ` --require-calls ${promisedFns.join(',')}` : '';
    const minTests = countAcceptanceItems(startAnchor);
    minTestsFlag = minTests > 0 ? ` --min-tests ${minTests}` : '';
    if (!fs.existsSync(transientTestFullPath)) {
      console.log(`📝 Skapar transient testfil: ${transientTestFile}...`);
      const initTestPrompt = `STEG 3a (ENBART TESTFIL): Skapa ett hermetiskt Vitest-test (utan vi.fn()/vi.spyOn(), vi.mock/declare module eller as any) och spara ENBART till '${transientTestFile}' med 'save_code'.${minTests > 0 ? ` Skriv minst ${minTests} separata it()-fall som täcker samtliga krav i Mekanisk Acceptans.` : ''} Rör ALDRIG källkod under src/features/ i detta steg (ADR-019). Importera NYA målfiler direkt från bladfilen (aldrig via '../features/${targetDomain}' barrel före Fail-First) och befintliga exporter från deras verkliga fil.`;
      await runMicroChannel(ai, modelName, 'Att följa', initTestPrompt, testStageAnchor, systemInstruction, codegenTools, executeTestOnlyTools, {
        requireMutation: true,
        maxTurns: 5,
        onMutationCheck: () => fs.existsSync(transientTestFullPath),
        getFollowupPrompt: () => `Spara testet till '${transientTestFile}' med 'save_code' nu. Importera alltid funktionerna från '../features/${targetDomain}/...' (definiera aldrig lokala kopior i testfilen).`
      });
    }

    let gate3aPassed = false;
    let gate3aAttempts = 0;
    while (!gate3aPassed && gate3aAttempts < 3) {
      gate3aAttempts++;
      try {
        console.log(`🔒 Verifierar Gate 3a (Försök ${gate3aAttempts}/3)...`);
        execCaptured(`node scripts/drivers/ts.js --check-alibi --file ${transientTestFile}${reqCallsFlag}${minTestsFlag}`);
        gate3aPassed = true;
      } catch (err: any) {
        if (gate3aAttempts >= 3) {
          console.error('❌ Gate 3a underkändes 3 gånger i rad.');
          process.exit(1);
        }
        const recoveryStartAnchor = `${testStageAnchor}\n\nBEFINTLIGT TEST:\n${fs.existsSync(transientTestFullPath) ? fs.readFileSync(transientTestFullPath, 'utf-8') : ''}`;
        const recoveryPrompt = buildGate3aRecoveryPrompt(transientTestFile, err.message || String(err));
        await runMicroChannel(ai, modelName, 'Att vända om', recoveryPrompt, recoveryStartAnchor, systemInstruction, codegenTools, executeTestOnlyTools, {
          requireMutation: true,
          maxTurns: 5,
          onMutationCheck: () => fs.existsSync(transientTestFullPath)
        });
      }
    }

    await granskaOchLagaTransientTest({ ai, startAnchor: testStageAnchor, systemInstruction, codegenTools, executeTestOnlyTools, transientTestFile, transientTestFullPath, requiredFiles: getRequiredFiles(startAnchor, isMaint, targetDomain), reqCallsFlag, minTestsFlag });
    console.log('\n🔴 Gate 3a Fail-First: Verifierar att testet fallerar rött (exit 1)...');
    let testFailedAsExpected = false;
    let failFirstOutput = '';
    try {
      syncDomainBarrel();
      execSync(`npx vitest run ${transientTestFile}`, { stdio: 'pipe', cwd: process.cwd() });
    } catch (err: any) {
      testFailedAsExpected = true;
      failFirstOutput = (err.stdout ? err.stdout.toString() : '') + '\n' + (err.stderr ? err.stderr.toString() : '');
    }
    if (!testFailedAsExpected) {
      console.error('❌ GATE 3a UNDERKÄND: Transient-testet måste fallera med exit-kod 1 innan kod får skrivas.');
      process.exit(1);
    }
    if (isInvalidFailFirstOutput(failFirstOutput)) {
      console.error('❌ GATE 3a UNDERKÄND: Testet kraschar på syntax-, transform- eller importfel!');
      console.error(extractErrorSignature(failFirstOutput, 20) || failFirstOutput.slice(0, 1000));
      process.exit(1);
    }
    console.log('✅ Godkänt Fail-First: Testet fallerade rött av rätt orsak.');
  }

  const runFullConstruction = async (rebuiltTestSnippet?: string) => {
    const rebuilt = rebuiltTestSnippet !== undefined;
    console.log(rebuilt ? '\n⚡ Återbygger källkod från fullt kontrakt efter 1/1-återöppning...' : '\n⚡ Exekverar kodändringar via Bidi Live WebSocket...');
    const pr = rebuilt ? `${fas2Prompt}\n(Prövningsporten återöppnades 1/1 — följ hela kontraktet och det reparerade testet nedan.)` : fas2Prompt;
    const anc = rebuiltTestSnippet ? `${enrichedFas2Anchor}\n\nREPARERAT TRANSIENT TEST (${transientTestFile}):\n${rebuiltTestSnippet}` : enrichedFas2Anchor;
    await runMicroChannel(ai, modelName, 'Att följa', pr, anc, systemInstruction, codegenTools, executeFas2Tools, { requireMutation: true, maxTurns: 8, onMutationCheck: isFas2Complete, getFollowupPrompt: getFas2FollowupPrompt });
    if (!isFas2Complete()) { console.error('❌ FAS 2 MISSLYCKADES: Samtliga målfiler uppdaterades inte.'); process.exit(1); }
  };
  await runFullConstruction();

  if (isMaint) {
    const idMatch = startAnchor.match(/#?\s*(TCK-[A-Z0-9-]+)/);
    const tckPath = idMatch ? path.join(process.cwd(), 'doc', '.TICKETS', `${idMatch[1]}.md`) : '';
    await korMaintValidering(ai, modelName, tckPath, systemInstruction, codegenTools, executeFas2Tools, isFas2Complete);
  } else {
    const state: RecoveryState = { innerAttempts: 0, reversals: 0 };
    const tracker = createAdr019DeadlockTracker(executeFas2Tools);
    let green = false;
    while (!green) {
      try {
        syncDomainBarrel();
        execCaptured(`node scripts/drivers/ts.js --check-catch-blocks --domain ${targetDomain}`);
        assertScopedTypeCheck(modifiedFiles, undefined, [transientTestFile]);
        execCaptured(`npx vitest run ${transientTestFile}`);
        if (shouldRunDomainRegression(process.cwd(), targetDomain)) {
          execCaptured(`npx vitest run --reporter=dot --silent=passed-only src/features/${targetDomain}/__tests__/`);
        } else {
          console.log(`ℹ️ [FAS 2]: Hoppar över domänregression för grönfältsdomän (src/features/${targetDomain}/__tests__/ saknas ännu).`);
        }
        state.reversals = 0;
        green = true;
      } catch (err: any) {
        const prevRev = state.reversals, prevReopen = state.testReopenCount || 0;
        tracker.resetRound();
        const reopen = (diagnosis: string, errorLog: string) => ateroppnaTransientTestEnGang({ ai, startAnchor: testStageAnchor, systemInstruction, codegenTools, executeTestOnlyTools, transientTestFile, transientTestFullPath, requiredFiles: getRequiredFiles(startAnchor, isMaint, targetDomain), reqCallsFlag, minTestsFlag, diagnosis, errorLog, modifiedFiles, isInvalidFailFirst: isInvalidFailFirstOutput });
        await hanteraFas2TestFel(ai, modelName, targetDomain, startAnchor, systemInstruction, codegenTools, tracker.wrappedExecuteTool, transientTestFile, modifiedFiles, state, err?.message || String(err), reopen);
        if (await rebuildAfterTestReopenIfNeeded(prevReopen, state.testReopenCount || 0, modifiedFiles, transientTestFile, (snip) => runFullConstruction(snip))) tracker.resetRound();
        if (fas2Metrics) { fas2Metrics.retries++; if (state.reversals > prevRev) fas2Metrics.reversals += state.reversals - prevRev; }
        tracker.assertNoDeadlock();
      }
    }
  }

  console.log('🎉 Fas 2 slutförd och validerad.');
  return 'STATUS: GODKÄND';
}
