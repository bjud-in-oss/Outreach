import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { GoogleGenAI } from '@google/genai';
import { dumpCrashDiff, restoreScriptsBackup, createVerifiedScriptsBackup, rollbackFailedDomainBuild } from './lib/shellAndBackup.js';
import { getFeatureIndexText, appendCycleLog } from './lib/channelRunner.js';
import { hanteraKonstruktivKritik } from './lib/critiqueTriage.js';
import { exekveraFas1Sweep } from './lib/fas1Sweep.js';
import { korFas2Loop } from './lib/fas2Loop.js';
import { resolvePhaseModel } from './lib/liveModelPolicy.js';
import { codegenTools, createFas2ToolExecutor, isFas2Complete, getFas2FollowupPrompt } from './lib/fas2Tooling.js';
import { konsolideraTest, synkaDomanBarrel, uppdateraFeatureIndex, uppdateraBiljettstatus, hanteraTrepunktsbesiktning, genomforGitCommitPush, saneraSkordadLegacy, korFas3Granskning, exekveraForseglingsGrind } from './lib/fas3Consolidation.js';
import { getCompactTicketWindow, validateTicketScope, resolveTransientTestExt } from './lib/ticketAndAnchor.js';

const ROOT_DIR = process.cwd();
const CYCLE_LOG_DIR = path.join(ROOT_DIR, 'doc', 'LAST_CYCLE');
const CYCLE_LOG_PATH = path.join(CYCLE_LOG_DIR, 'CYCLE_LOG.md');
const SI_PATH = path.join(ROOT_DIR, 'doc', 'SI_v10.5.md');
const TICKETS_PATH = path.join(ROOT_DIR, 'doc', 'TICKETS.md');
const IMPROVEMENTS_PATH = path.join(ROOT_DIR, 'doc', 'PROCESS_IMPROVEMENTS.md');

const CHAT_MODEL = resolvePhaseModel('chat');
const CODE_MODEL = resolvePhaseModel('code');
const API_KEY = process.env.GEMINI_API_KEY;

if (!API_KEY) {
  console.error('❌ KRITISKT FEL: GEMINI_API_KEY saknas i miljövariablerna.');
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey: API_KEY, httpOptions: { apiVersion: 'v1beta' } });
if (!fs.existsSync(CYCLE_LOG_DIR)) fs.mkdirSync(CYCLE_LOG_DIR, { recursive: true });

let activeDomainRollback: { targetDomain: string; ticketId: string } | null = null;
process.on('exit', (code) => {
  if (code !== 0) {
    dumpCrashDiff();
    restoreScriptsBackup();
    if (activeDomainRollback) {
      const rb = rollbackFailedDomainBuild(activeDomainRollback.targetDomain, activeDomainRollback.ticketId);
      if (rb.rolledBack) console.log(`🛡️ [AUTO-ROLLBACK]: Återställde src/features/${activeDomainRollback.targetDomain}/ och rensade transient test efter krasch.`);
      activeDomainRollback = null;
    }
  }
});

const systemInstruction = fs.existsSync(SI_PATH)
  ? fs.readFileSync(SI_PATH, 'utf-8')
  : 'Du är motorn i Outreach Coordination Engine v10.5.';

async function main() {
  const isMaintRun = process.argv.some((a) => a.toUpperCase().includes('MAINT'));
  if (isMaintRun) {
    try { createVerifiedScriptsBackup(); } catch { process.exit(1); }
  }

  const ticketArg = process.argv[2];
  let ticketId = ticketArg ? ticketArg.toUpperCase() : 'PROMPT';
  if (ticketId.endsWith('.MD')) ticketId = ticketId.replace('.MD', '');
  const isMaint = ticketId.startsWith('TCK-MAINT');

  if (!process.argv.includes('--force') && !process.argv.includes('--omvandelse') && fs.existsSync(TICKETS_PATH)) {
    const ticketsContent = fs.readFileSync(TICKETS_PATH, 'utf-8');
    if (ticketsContent.includes(`[x] **${ticketId}** (VERIFIED)`)) {
      console.log(`\n🎟️ [AVBRYT BRYGGA]: Biljetten ${ticketId} är redan verifierad. Avbryter bygget.`);
      process.exit(0);
    }
  }

  console.log(`\n🚀 OUTREACH COORDINATION ENGINE v10.5 – STARTAR BYGG: ${ticketId}`);
  console.log(`📌 Aktiva modeller: Chat=${CHAT_MODEL}, Code=${CODE_MODEL}`);

  const ticketPath = ticketId === 'PROMPT'
    ? path.join(ROOT_DIR, 'PROMPT.md')
    : path.join(ROOT_DIR, 'doc', '.TICKETS', `${ticketId}.md`);

  if (!fs.existsSync(ticketPath)) {
    console.error(`❌ Biljettfil saknas: ${ticketPath}`);
    process.exit(1);
  }

  const ticketPrompt = fs.readFileSync(ticketPath, 'utf-8');
  let targetDomain = isMaint ? 'scripts' : 'telemetry';
  const domainMatch = ticketPrompt.match(/src\/features\/([a-zA-Z0-9_-]+)/);
  if (domainMatch && !isMaint) targetDomain = domainMatch[1];

  const scope = validateTicketScope(ticketPrompt, isMaint, targetDomain);
  if (!scope.valid) {
    console.error(`❌ [OMFÅNGSSPÄRR]: ${scope.reason}`);
    process.exit(1);
  }

  console.log(`🎯 Måldomän: ${isMaint ? 'scripts/ & doc/ (Underhåll)' : `src/features/${targetDomain}/`}\n`);
  try { execSync('node scripts/update-tickets.js', { cwd: ROOT_DIR }); } catch {}

  fs.writeFileSync(CYCLE_LOG_PATH, `# BYGGCYKEL LOGG: ${ticketId}\n**Starttid:** ${new Date().toISOString()}\n**Chat-modell:** ${CHAT_MODEL}\n**Code-modell:** ${CODE_MODEL}\n\n---\n### INITIAL PROMPT\n\`\`\`\n${ticketPrompt}\n\`\`\`\n`, 'utf-8');

  const domainDir = path.join(ROOT_DIR, 'src', 'features', targetDomain);
  const testExt = resolveTransientTestExt(ticketPrompt, isMaint, targetDomain);
  const transientTestFile = `src/__tests__/transient_${ticketId}.test.${testExt}`;
  const transientTestFullPath = path.join(ROOT_DIR, transientTestFile);

  ['ts', 'tsx'].forEach((ext) => {
    const files = execSync(`ls ${path.join(ROOT_DIR, 'src', '__tests__', `transient_*.test.${ext}`)} 2>/dev/null || true`, { encoding: 'utf-8' }).split('\n').filter(Boolean);
    files.forEach((f) => { if (fs.existsSync(f)) fs.unlinkSync(f); });
  });

  const syncDomainBarrel = () => {
    if (isMaint) return;
    const barrelPath = path.join(domainDir, 'index.ts');
    if (!fs.existsSync(barrelPath) || !fs.existsSync(domainDir)) return;
    let barrelContent = fs.readFileSync(barrelPath, 'utf-8');
    const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === '__tests__' ? [] : walk(full);
      if ((e.name.endsWith('.ts') || e.name.endsWith('.tsx')) && e.name !== 'index.ts' && !e.name.includes('.test.')) {
        return [path.relative(domainDir, full).replace(/\.(ts|tsx)$/, '').replace(/\\/g, '/')];
      }
      return [];
    });
    for (const mod of walk(domainDir)) {
      if (!barrelContent.includes(`./${mod}`)) barrelContent = barrelContent.trim() + `\nexport * from './${mod}';\n`;
    }
    fs.writeFileSync(barrelPath, barrelContent, 'utf-8');
  };

  const recentTickets = fs.existsSync(TICKETS_PATH) ? getCompactTicketWindow(fs.readFileSync(TICKETS_PATH, 'utf-8'), 5) : '';
  const startAnchor = `BILJETT: ${ticketId}\nDOMÄN: ${targetDomain}\n${recentTickets}\nKONTRAKT:\n${ticketPrompt}`;

  const planContract = await exekveraFas1Sweep(ai, CHAT_MODEL, ticketPrompt, systemInstruction, startAnchor, isMaint, appendCycleLog);

  console.log('\n### FAS 2: KÄLLKODSEXEKVERING\n');
  if (!isMaint) activeDomainRollback = { targetDomain, ticketId };
  const codeSaved = { value: false };
  const modifiedFiles: string[] = [];
  const createdModules: string[] = [];
  const fas2Metrics = { retries: 0, reversals: 0 };
  const executeFas2Tools = createFas2ToolExecutor(isMaint, targetDomain, modifiedFiles, createdModules, codeSaved, ticketPrompt, ticketPath);
  const fas2Prompt = `FAS 2 (ENBART KÄLLKOD): Transienta testet finns redan och konsolideras automatiskt av Fas 3 — skriv eller patcha ALDRIG testfiler i Fas 2 (ADR-019). Genomför samtliga källkodsändringar med 'apply_patch' på befintliga filer och 'save_code' endast för nya filer.\nBYGGKONTRAKT:\n${planContract}`;

  await korFas2Loop(
    ai,
    CODE_MODEL,
    isMaint,
    targetDomain,
    `BILJETTKONTRAKT:\n${ticketPrompt}\n\nBYGGKONTRAKT:\n${planContract}`,
    systemInstruction,
    codegenTools,
    executeFas2Tools,
    fas2Prompt,
    () => isFas2Complete(codeSaved, ticketPath, isMaint, targetDomain, modifiedFiles),
    () => getFas2FollowupPrompt(ticketPath, isMaint, targetDomain, modifiedFiles),
    transientTestFile,
    transientTestFullPath,
    syncDomainBarrel,
    modifiedFiles,
    fas2Metrics
  );

  let consolidatedTestFile: string | undefined;
  if (!isMaint) {
    execSync(`node scripts/drivers/ts.js --check-alibi --file ${transientTestFile}`, { stdio: 'inherit', cwd: ROOT_DIR });
    consolidatedTestFile = konsolideraTest(targetDomain, ticketId, testExt, createdModules, transientTestFullPath);
    synkaDomanBarrel(targetDomain, createdModules);
    uppdateraFeatureIndex(targetDomain, createdModules);
  }

  execSync('pnpm verify', { stdio: 'inherit', cwd: ROOT_DIR });

  let kritikText = '';
  if (!process.argv.includes('--kritik-iter')) {
    let reviewDiff = '';
    try { execSync('git add -N -- src/ scripts/ 2>/dev/null || true', { cwd: ROOT_DIR }); reviewDiff = execSync('git diff -- src/ scripts/', { encoding: 'utf-8', cwd: ROOT_DIR }); execSync('git reset -q HEAD -- src/ scripts/ 2>/dev/null || true', { cwd: ROOT_DIR }); } catch (e: any) { console.warn('⚠️ [FAS 3 DIFF]:', e?.message || e); }
    kritikText = await korFas3Granskning(ai, CHAT_MODEL, ticketId, targetDomain, modifiedFiles, {
      ticketText: ticketPrompt,
      gitDiff: reviewDiff,
      testFilePath: consolidatedTestFile,
      fas2Retries: fas2Metrics.retries,
      fas2Reversals: fas2Metrics.reversals,
      featureIndexText: getFeatureIndexText(targetDomain),
    }, ROOT_DIR);
  }

  await exekveraForseglingsGrind({
    ticketId,
    kritikText,
    isMaint,
    recordCritique: (k) => hanteraKonstruktivKritik(k, IMPROVEMENTS_PATH),
    runMaintInspection: () => hanteraTrepunktsbesiktning(ticketId, ai, systemInstruction),
    cleanupLegacy: isMaint ? undefined : () => saneraSkordadLegacy(ticketPath),
    markVerified: uppdateraBiljettstatus,
    commitAndPush: () => genomforGitCommitPush(isMaint, ticketId, targetDomain),
  });
  activeDomainRollback = null;
  try { execSync('node scripts/export-repomix.js', { stdio: 'inherit', cwd: ROOT_DIR }); } catch (e: any) { console.warn('⚠️ [REPOMIX]:', e?.message || e); }
}

main().catch((err) => {
  console.error('\n💥 Byggfel:', err);
  process.exit(1);
});
