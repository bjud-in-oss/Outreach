import * as fs from 'fs';
import * as path from 'path';
import { BidiLiveSession } from '../bidiLiveRunner.js';
import { stripLiveControlTags, resolveCodeReviewModel } from './liveModelPolicy.js';

const ROOT_DIR = process.cwd();

export interface Fas3ReviewExtras {
  ticketText?: string;
  gitDiff?: string;
  testFilePath?: string;
  fas2Retries?: number;
  fas2Reversals?: number;
}

function numberLines(text: string): string {
  return text.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
}

export function buildFas3ReviewInstruction(): string {
  return 'SKEPTISK KODGRANSKNING (Att vända om): Fastän pnpm verify passerat kan fusk-kod, testbuggar eller bortfallna villkor gömma sig. Läs hela biljettkontraktet noga så du aldrig klagar på något kontraktet uttryckligen kräver. Jämför biljettkontraktet, git-diffen, varje enskilt testfall i det konsoliderade testet och den faktiska källkoden nedan (använd de 1-baserade radnumren). Observera att Fas 3 redan skrivit om konsoliderade testets importvägar till ../. Granska uttryckligen borttagna (-)-rader i git-diffen efter oplanerat bortfallna säkerhetsvillkor. Flagga ENBART verkliga brister med exakt filnamn ur rubriken --- ... --- och exakt radnummer: försvagade/bortfiltrerade grindar, bortfallna säkerhetsvillkor, döda villkor, hårdkodade testkoder, oplanerade schemaändringar eller försvagade Zod-gränser (min/max), testbuggar som tvingat fram fusk-kod, oavvaktade async-assertions (.then utan await) eller saknade assertions mot Mekanisk Acceptans. Kommentera aldrig planering före Fas 2. Om koden och testet är ärliga mot kontraktet, svara ENBART exakt: INGEN';
}

function buildNumberedCodeSections(modifiedFiles: string[], rootDir: string, testFilePath?: string): string[] {
  const parts: string[] = [];
  if (testFilePath) {
    const fullTest = path.resolve(rootDir, testFilePath);
    if (fs.existsSync(fullTest) && fs.statSync(fullTest).isFile()) {
      const raw = fs.readFileSync(fullTest, 'utf-8');
      parts.push(`--- KONSOLIDERAT TEST: ${testFilePath} (${raw.split('\n').length} rader) ---\n${numberLines(raw).slice(0, 10000)}`);
    }
  }
  for (const rel of modifiedFiles) {
    const full = path.resolve(rootDir, rel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    const raw = fs.readFileSync(full, 'utf-8');
    parts.push(`--- ${rel} (${raw.split('\n').length} rader) ---\n${numberLines(raw)}`);
  }
  return parts;
}

export function filterProdGitDiff(diff: string): string {
  const raw = (diff || '').trim();
  if (!raw || !/^diff --git /m.test(raw)) return raw;
  return raw.split(/(?=^diff --git )/m).filter((c) => !/^diff --git a\/[^\n]*(?:__tests__\/|\.(?:test|spec)\.[tj]sx?)/m.test(c)).join('').trim();
}
export function buildFas3ReviewContext(
  ticketId: string, modifiedFiles: string[], rootDir: string = ROOT_DIR, maxChars = 40000, extras?: Fas3ReviewExtras
): string {
  const sections: string[] = [`GRANSKNINGSUPPDRAG FÖR ${ticketId} (pröva koden och testet skeptiskt mot kontraktet).`];
  const r = extras?.fas2Retries ?? 0, rev = extras?.fas2Reversals ?? 0;
  if (r > 0 || rev > 0) sections.push(`⚠️ HÖG FAS 2-FRIKTION: ${r} självrättningar och ${rev} 5-Varför-omvändelser — syna extra noga efter testbuggar som tvingat fram fusk-kod.`);
  if (extras?.ticketText?.trim()) sections.push(`--- BILJETTKONTRAKT ---\n${extras.ticketText.trim().slice(0, 6500)}`);
  const diff = filterProdGitDiff(extras?.gitDiff || '');
  const onlyNewFileDiff = diff.includes('new file mode') && !/^-(?!--)/m.test(diff);
  if (diff && !onlyNewFileDiff) sections.push(`--- GIT DIFF ---\n${diff.slice(0, 10000)}`);
  sections.push(...buildNumberedCodeSections(modifiedFiles, rootDir, extras?.testFilePath));
  const out = sections.join('\n\n');
  return out.length > maxChars ? out.slice(0, maxChars) + '\n... [TRUNKERAD]' : out;
}

export function shouldRecordFas3Critique(kritikText: string): boolean {
  const clean = stripLiveControlTags(kritikText || '').trim();
  if (!clean) return false;
  if (/^\s*(?:status:\s*)?ingen(?:\s+(?:konstruktiv\s+)?kritik)?[\s.!]*$/im.test(clean)) return false;
  if (/^\s*(?:status:\s*)?ingen(?:\s+(?:konstruktiv\s+)?kritik)?[.!]+(?:\s|$)/i.test(clean)) return false;
  if (/^\s*(?:det\s+finns\s+ingen\s+(?:bekräftad\s+)?(?:brist|kritik)|inga\s+(?:bekräftade\s+)?(?:brister|fel)(?:\s+(?:hittades|föreligger|finns))?)(?:\s+i\s+[^\n.!?,;]{1,40})?(?:[.!]+(?:\s|$)|[\s.!]*$)/im.test(clean)) return false;
  const hasAcquittal = /\b(?:steg\s*1\s+är\s+(?:ett\s+)?falsklarm|påståendet\s+är\s+(?:ett\s+)?falsklarm|samtliga\s+påståenden\s+är\s+falsklarm|ingen\s+(?:justering|åtgärd|ändring)\s+krävs|inga\s+(?:justeringar|åtgärder|ändringar)\s+krävs|frikänn\w*\s+steg\s*1)\b/i.test(clean);
  const hasRemainingDefect = /\b(?:men|dock|däremot|emellertid|kvarstår|återstår|måste\s+åtgärdas|behöver\s+åtgärdas|strider\s+(?:direkt\s+)?mot|verklig(?:a|t)?\s+(?:brist|fel|avvikelse|defekt)|bekräfta(?:r|s|d|de|t)?\s+(?:därmed\s+)?(?:den\s+påstådda\s+|flera\s+)?(?:kritisk\w*\s+)?(?:brist|avvikelse|fel|defekt|fusk))\b/i.test(clean);
  if (hasAcquittal && !hasRemainingDefect) return false;
  return true;
}

export function createFas3ReviewSessionConfig(ai: any, model: string, systemInstruction = buildFas3ReviewInstruction()) {
  return { ai, model, systemInstruction, thinkingLevel: 'MINIMAL' as const };
}
export function createBroadFas3ReviewSessionConfig(ai: any, env: Record<string, string | undefined> = process.env, systemInstruction = buildBroadFas3ReviewInstruction()) {
  return { ai, model: resolveCodeReviewModel('fas3_broad', env), systemInstruction, thinkingLevel: 'MINIMAL' as const };
}
export function shouldRunBroadFas3Review(narrowResult: string, _fas2Retries = 0, _fas2Reversals = 0): boolean {
  return shouldRecordFas3Critique(narrowResult);
}
export function buildBroadFas3ReviewInstruction(): string {
  return 'Du agerar som Att förlikas (bred faktakontroll). Pröva Steg 1-bristen rad för rad mot den radnumrerade koden, biljettkontraktet och ADR-rubrikerna nedan. Spåra alltid anropade hjälpfunktioner (t.ex. loopar i flush/hjälpare) innan du bekräftar trunkering eller brist. Behåll och förtydliga bristen (med exakt filnamn och radnummer) om kodraderna bekräftar den. Svara ENBART exakt INGEN om du kan motbevisa Steg 1 som ett falsklarm med stöd av exakta radnummer i koden eller kontraktet.';
}
export function buildBroadFas3ReviewContext(
  ticketId: string, narrowCritique: string, targetDomain: string, rootDir: string = ROOT_DIR,
  extras?: { ticketText?: string; featureIndexText?: string; codeContext?: string; gitDiff?: string }
): string {
  const dec = path.join(rootDir, 'doc', 'DECISIONS.md');
  const adrs = fs.existsSync(dec) ? (fs.readFileSync(dec, 'utf-8').match(/^## ADR-.*$/gm) || []).join('\n') : '';
  const out = [
    `FAKTABASERAD SYSTEMGRANSKNING (${ticketId}, domän: ${targetDomain})`,
    `--- STEG 1 (PÅSTÅDD BRIST ATT PRÖVA) ---\n${narrowCritique}`,
    extras?.ticketText ? `--- BILJETTKONTRAKT ---\n${extras.ticketText.trim().slice(0, 6500)}` : '',
    filterProdGitDiff(extras?.gitDiff || '') ? `--- GIT DIFF ---\n${filterProdGitDiff(extras?.gitDiff || '').slice(0, 6000)}` : '',
    extras?.codeContext ? extras.codeContext : '',
    adrs ? `--- AKTIVA ADR-RUBRIKER ---\n${adrs}` : '',
    extras?.featureIndexText ? `--- DOMÄNKONTEXT ---\n${extras.featureIndexText.slice(0, 2500)}` : '',
  ].filter(Boolean).join('\n\n');
  return out.length > 40000 ? out.slice(0, 40000) + '\n... [TRUNKERAD]' : out;
}
export async function korFas3Granskning(
  ai: any, model: string, ticketId: string, targetDomain: string, modifiedFiles: string[],
  extras: Fas3ReviewExtras & { featureIndexText?: string }, rootDir: string = ROOT_DIR
): Promise<string> {
  const ask = async (instr: string, payload: string) => {
    const s = new BidiLiveSession(createFas3ReviewSessionConfig(ai, model, instr));
    try { return await s.send(payload, 90000); } finally { s.close(); }
  };
  const narrow = await ask(buildFas3ReviewInstruction(), buildFas3ReviewContext(ticketId, modifiedFiles, rootDir, 40000, extras));
  if (!shouldRunBroadFas3Review(narrow, extras.fas2Retries, extras.fas2Reversals)) return narrow;
  console.log('\n🤝 [FAS 3 STEG 2]: Kör faktabaserad systemgranskning (Att förlikas)...');
  const codeContext = buildNumberedCodeSections(modifiedFiles, rootDir, extras.testFilePath).join('\n\n');
  const broad = new BidiLiveSession(createBroadFas3ReviewSessionConfig(ai));
  try { return await broad.send(buildBroadFas3ReviewContext(ticketId, narrow, targetDomain, rootDir, { ...extras, codeContext }), 90000); } finally { broad.close(); }
}

export function assertFas3NoConfirmedDefect(kritikText: string, ticketId: string): void {
  if (!shouldRecordFas3Critique(kritikText)) return;
  throw new Error(
    `FAS3_BRIST_STOPP (${ticketId}): Bekräftad Fas 3-brist stoppar VERIFIED och git push. Syna felet eller kör med --kritik-iter vid medvetet undantag:\n${kritikText.trim().slice(0, 600)}`
  );
}

export async function exekveraForseglingsGrind(params: {
  ticketId: string;
  kritikText?: string;
  isMaint: boolean;
  recordCritique?: (kritik: string) => void;
  runMaintInspection?: () => Promise<void>;
  cleanupLegacy?: () => void;
  markVerified: (ticketId: string) => void;
  commitAndPush: () => void;
}): Promise<void> {
  if (params.kritikText && shouldRecordFas3Critique(params.kritikText)) {
    params.recordCritique?.(params.kritikText);
    assertFas3NoConfirmedDefect(params.kritikText, params.ticketId);
  }
  if (params.isMaint && params.runMaintInspection) {
    await params.runMaintInspection();
  }
  params.cleanupLegacy?.();
  params.markVerified(params.ticketId);
  params.commitAndPush();
}
