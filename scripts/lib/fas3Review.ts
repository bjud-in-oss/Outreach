import * as fs from 'fs';
import * as path from 'path';
import { BidiLiveSession } from '../bidiLiveRunner.js';

const ROOT_DIR = process.cwd();

export interface Fas3ReviewExtras {
  ticketText?: string;
  gitDiff?: string;
  testFilePath?: string;
  fas2Retries?: number;
  fas2Reversals?: number;
}

export function buildFas3ReviewInstruction(): string {
  return 'Fas 2 och pnpm verify är redan KLARA och gröna. Läs hela biljettkontraktet noga så du aldrig klagar på något kontraktet uttryckligen kräver. Jämför biljettkontraktet, git-diffen, varje enskilt testfall i det konsoliderade testet och den faktiska källkoden nedan. Observera att Fas 3 redan skrivit om konsoliderade testets importvägar till ../. Granska uttryckligen borttagna (-)-rader i git-diffen efter oplanerat bortfallna säkerhetsvillkor. Flagga ENBART verkliga brister med exakt filnamn ur rubriken --- ... --- och rad: försvagade/bortfiltrerade grindar, bortfallna säkerhetsvillkor, döda villkor, hårdkodade testkoder, oplanerade schemaändringar, testbuggar som tvingat fram fusk-kod, oavvaktade async-assertions (.then utan await) eller saknade assertions mot Mekanisk Acceptans. Kommentera aldrig planering före Fas 2. Om koden och testet är ärliga mot kontraktet, svara ENBART exakt: INGEN';
}

export function buildFas3ReviewContext(
  ticketId: string,
  modifiedFiles: string[],
  rootDir: string = ROOT_DIR,
  maxChars = 28000,
  extras?: Fas3ReviewExtras
): string {
  const sections: string[] = [`STATUS: FAS 2 OCH pnpm verify ÄR GRÖNA FÖR ${ticketId}.`];
  const r = extras?.fas2Retries ?? 0, rev = extras?.fas2Reversals ?? 0;
  if (r > 0 || rev > 0) sections.push(`⚠️ HÖG FAS 2-FRIKTION: ${r} självrättningar och ${rev} 5-Varför-omvändelser — syna extra noga efter testbuggar som tvingat fram fusk-kod.`);
  if (extras?.ticketText?.trim()) {
    sections.push(`--- BILJETTKONTRAKT ---\n${extras.ticketText.trim().slice(0, 4500)}`);
  }
  if (extras?.gitDiff?.trim()) {
    sections.push(`--- GIT DIFF ---\n${extras.gitDiff.trim().slice(0, 5000)}`);
  }
  if (extras?.testFilePath) {
    const fullTest = path.resolve(rootDir, extras.testFilePath);
    if (fs.existsSync(fullTest) && fs.statSync(fullTest).isFile()) {
      const testContent = fs.readFileSync(fullTest, 'utf-8');
      sections.push(`--- KONSOLIDERAT TEST: ${extras.testFilePath} (${testContent.split('\n').length} rader) ---\n${testContent.slice(0, 10000)}`);
    }
  }
  for (const rel of modifiedFiles) {
    const full = path.resolve(rootDir, rel);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    const content = fs.readFileSync(full, 'utf-8');
    sections.push(`--- ${rel} (${content.split('\n').length} rader) ---\n${content}`);
  }
  const out = sections.join('\n\n');
  return out.length > maxChars ? out.slice(0, maxChars) + '\n... [TRUNKERAD]' : out;
}

export function shouldRecordFas3Critique(kritikText: string): boolean {
  const clean = (kritikText || '').trim();
  if (!clean) return false;
  if (/^\s*(?:status:\s*)?ingen(?:\s+(?:konstruktiv\s+)?kritik)?[\s.!]*$/im.test(clean)) return false;
  return true;
}

export function createFas3ReviewSessionConfig(ai: any, model: string, systemInstruction = buildFas3ReviewInstruction()) {
  return { ai, model, systemInstruction, thinkingLevel: 'MINIMAL' as const };
}
export function shouldRunBroadFas3Review(narrowResult: string, fas2Retries = 0, fas2Reversals = 0): boolean {
  return shouldRecordFas3Critique(narrowResult) || fas2Retries > 0 || fas2Reversals > 0;
}
export function buildBroadFas3ReviewInstruction(): string {
  return 'Du agerar som Att förlikas (bred systemgranskning). Pröva Steg 1-utlåtandet mot biljettkontraktet, ADR-rubrikerna och domänkontexten: sålla bort falsklarm (t.ex. krav som kontraktet uttryckligen begär eller konsoliderade ../-importer) och behåll ENBART verkliga kod-, test- eller systembrister med exakt filnamn och rad. Om allt är rent eller falsklarm, svara ENBART exakt: INGEN';
}
export function buildBroadFas3ReviewContext(
  ticketId: string, narrowCritique: string, targetDomain: string, rootDir: string = ROOT_DIR, extras?: { ticketText?: string; featureIndexText?: string }
): string {
  const dec = path.join(rootDir, 'doc', 'DECISIONS.md');
  const adrs = fs.existsSync(dec) ? (fs.readFileSync(dec, 'utf-8').match(/^## ADR-.*$/gm) || []).join('\n') : '';
  return [`BRED SYSTEMGRANSKNING (${ticketId}, domän: ${targetDomain})`, `--- STEG 1 (SMAL GRANSKNING) ---\n${narrowCritique}`, extras?.ticketText ? `--- BILJETTKONTRAKT ---\n${extras.ticketText.trim().slice(0, 4500)}` : '', adrs ? `--- AKTIVA ADR-RUBRIKER ---\n${adrs}` : '', extras?.featureIndexText ? `--- DOMÄNKONTEXT ---\n${extras.featureIndexText.slice(0, 3000)}` : ''].filter(Boolean).join('\n\n');
}
export async function korFas3Granskning(
  ai: any, model: string, ticketId: string, targetDomain: string, modifiedFiles: string[], extras: Fas3ReviewExtras & { featureIndexText?: string }, rootDir: string = ROOT_DIR
): Promise<string> {
  const ask = async (instr: string, payload: string) => { const s = new BidiLiveSession(createFas3ReviewSessionConfig(ai, model, instr)); try { return await s.send(payload, 90000); } finally { s.close(); } };
  const narrow = await ask(buildFas3ReviewInstruction(), buildFas3ReviewContext(ticketId, modifiedFiles, rootDir, 28000, extras));
  if (!shouldRunBroadFas3Review(narrow, extras.fas2Retries, extras.fas2Reversals)) return narrow;
  console.log('\n🤝 [FAS 3 STEG 2]: Kör bred systemgranskning (Att förlikas)...');
  return ask(buildBroadFas3ReviewInstruction(), buildBroadFas3ReviewContext(ticketId, narrow, targetDomain, rootDir, extras));
}
