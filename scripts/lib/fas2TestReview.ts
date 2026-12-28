import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { BidiLiveSession } from '../bidiLiveRunner.js';
import { resolvePhaseModel } from './liveModelPolicy.js';
import { shouldRecordFas3Critique } from './fas3Review.js';
import { runMicroChannel } from './fas1Sweep.js';
import { execCaptured } from './shellAndBackup.js';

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
  missingTargetFiles: string[]
): TestTscFilterResult {
  const normTest = normPath(testFile);
  const isBrownfield = allTargetFiles.length > missingTargetFiles.length;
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
    if (line.includes('error TS2304:') || !isBrownfield) hardErrors.push(line);
    else advisoryWarnings.push(line);
  }
  return { hardErrors, advisoryWarnings };
}

export function buildPreFailFirstTestReviewInstruction(): string {
  return [
    'FÖREBYGGANDE TESTGRANSKNING (Att vända om, före Fail-First):',
    'Jämför biljettkontraktet noga mot den radnumrerade transienta testfilen.',
    'Flagga ENBART verkliga testbuggar med exakt radnummer:',
    '1. Logiska/matematiska motsägelser i assertions (t.ex. length <= 40 mot 42-teckens sträng, toHaveLength(1) följt av toEqual([]) på samma objekt, eller .trim() på mallsträng som skiftar radnummer från 2 till 1).',
    '2. Testdata som strider mot kontraktets min/max-gränser eller logik (t.ex. maxTecken: 100 mot min(200), eller olika feltexter som förväntas ge identisk signatur).',
    '3. Bräckliga skiftlägeskänsliga .toContain()-kontroller på fri prosa som inte är ordagrant citerad i kontraktet (bör använda skiftlägesokänslig regex).',
    '4. Påhittade metoder/fält på orörda grannkontrakt.',
    '5. Saknad negativ/kontrast-assertion som uttryckligen krävs i Mekanisk Acceptans (t.ex. saknad .not.toContain() för filter/ANSI-strippning eller förbjuden sökväg lagd utanför testad sektion).',
    '6. Utelämnat uttryckligt delfall eller urvattnad assertion (t.ex. toBeGreaterThan(0) när kontraktet kräver exakta radnummer/värden, saknat strängliteral-/kontrastfall eller saknat hybrid/429-fall) samt global console.log/window-kapning.',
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
  const cleanTicket = ticketAnchor.split('\n\nBEFINTLIGA MÅLFILER')[0].slice(0, 6000);
  const numbered = testCode.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n').slice(0, 12000);
  return [
    `--- BILJETTKONTRAKT ---\n${cleanTicket}`,
    tsc.hardErrors.length ? `--- MEKANISKA TS-FEL I TESTET ---\n${tsc.hardErrors.slice(0, 15).join('\n')}` : '',
    tsc.advisoryWarnings.length ? `--- TS-VARNINGAR (PRÖVA MOT BILJETTENS DELTA) ---\n${tsc.advisoryWarnings.slice(0, 15).join('\n')}` : '',
    `--- TRANSIENT TESTFIL: ${testFilePath} ---\n${numbered}`,
  ].filter(Boolean).join('\n\n');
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
  const tsc = filterTestTscDiagnostics(tscOut, params.transientTestFile, params.requiredFiles, missing);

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
  execCaptured(`node scripts/drivers/ts.js --check-alibi --file ${params.transientTestFile}${params.reqCallsFlag}${params.minTestsFlag}`);
  return { fixed: true, findings };
}
