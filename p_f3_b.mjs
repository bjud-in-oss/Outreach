import fs from 'node:fs';
const p = 'scripts/lib/fas3Consolidation.ts';
const s = fs.readFileSync(p, 'utf8').trimEnd();
const add = `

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
  const adrs = fs.existsSync(dec) ? (fs.readFileSync(dec, 'utf-8').match(/^## ADR-.*$/gm) || []).join('\\n') : '';
  return [
    \`BRED SYSTEMGRANSKNING (\${ticketId}, domän: \${targetDomain})\`,
    \`--- STEG 1 (SMAL GRANSKNING) ---\\n\${narrowCritique}\`,
    extras?.ticketText ? \`--- BILJETTKONTRAKT ---\\n\${extras.ticketText.trim().slice(0, 4500)}\` : '',
    adrs ? \`--- AKTIVA ADR-RUBRIKER ---\\n\${adrs}\` : '',
    extras?.featureIndexText ? \`--- DOMÄNKONTEXT ---\\n\${extras.featureIndexText.slice(0, 3000)}\` : '',
  ].filter(Boolean).join('\\n\\n');
}
export async function korFas3Granskning(
  ai: any, model: string, ticketId: string, targetDomain: string, modifiedFiles: string[], extras: Fas3ReviewExtras & { featureIndexText?: string }, rootDir: string = ROOT_DIR
): Promise<string> {
  const ask = async (instr: string, payload: string) => {
    const s = new BidiLiveSession(createFas3ReviewSessionConfig(ai, model, instr));
    try { return await s.send(payload, 90000); } finally { s.close(); }
  };
  const narrow = await ask(buildFas3ReviewInstruction(), buildFas3ReviewContext(ticketId, modifiedFiles, rootDir, 28000, extras));
  if (!shouldRunBroadFas3Review(narrow, extras.fas2Retries, extras.fas2Reversals)) return narrow;
  console.log('\\n🤝 [FAS 3 STEG 2]: Kör bred systemgranskning (Att förlikas)...');
  return ask(buildBroadFas3ReviewInstruction(), buildBroadFas3ReviewContext(ticketId, narrow, targetDomain, rootDir, extras));
}
`;
const out = s + add;
const lines = out.split('\n').length;
if (lines > 250) throw new Error('Överskred 250 rader: ' + lines);
fs.writeFileSync(p, out, 'utf8');
console.log('Steg 3b OK -> rader:', lines, '/ 250');
