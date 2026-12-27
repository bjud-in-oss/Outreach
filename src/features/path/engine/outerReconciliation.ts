import { z } from 'zod';
import type { SessionAdapter, CompiledPrompt } from '../model/types';

export const ReconciliationVerdictSchema = z.enum([
  'KODFEL_FORTSATT',
  'TESTBUGG_ATEROPPNA_PROVNINGSPORT',
]);
export type ReconciliationVerdict = z.infer<typeof ReconciliationVerdictSchema>;

export const FiveWhyResultSchema = z.object({
  dom: ReconciliationVerdictSchema,
  hypoteser: z.array(z.string()).min(1),
  falsifieringsFraga: z.string(),
  rotOrsak: z.string(),
  egentligtFel: z.string(),
  testbuggMotivering: z.string().optional(),
});
export type FiveWhyResult = z.infer<typeof FiveWhyResultSchema>;

export interface FiveWhyInput {
  ticketId: string;
  malDoman: string;
  felLogg: string;
  kallkodsFiler: Record<string, string>;
  testFilVag?: string;
  testKod?: string;
  adrRubriker?: string[];
}

export interface StagnationState {
  lastErrorSig?: string;
  stagnantCount: number;
  history: string[];
}

export function harBekraftadTestbugg(diagnosText: string): boolean {
  const t = diagnosText.toLowerCase();
  const negeringar = [
    'ingen testbugg',
    'inte testbugg',
    'testbugg utesluts',
    'testbugg saknas',
  ];
  for (const neg of negeringar) {
    if (t.includes(neg)) return false;
  }
  return t.includes('testbugg') || t.includes('testbugg_ateroppna_provningsport');
}

export async function korFemVarforTratt(
  adapter: SessionAdapter,
  input: FiveWhyInput
): Promise<FiveWhyResult> {
  const prompt1: CompiledPrompt = {
    systemInstruction: 'Du är en expert på yttre omvändelse och diagnostik i Outreach Coordination Engine.',
    userPrompt: `Analysera felmeddelandet nedan och formulera 3 ortogonala hypoteser för orsakerna bakom felen (motsvarande Varför 1 till 3 i en 5-Varför-tratt). Felmeddelande: ${input.felLogg}`,
    thinkingLevel: 'HIGH',
  };

  await adapter.skicka(prompt1);

  const källKodsText = Object.entries(input.kallkodsFiler)
    .map(([k, v]) => `Fil: ${k}\n${v}`)
    .join('\n---\n');
  const adrStr = input.adrRubriker ? input.adrRubriker.join(', ') : 'Inga ADR angivna';

  const userPrompt2 = `Utvärdera om felet är ett kodfel eller en testbugg baserat på följande kontext:
Domän: ${input.malDoman}
ADR-rubriker: ${adrStr}
Fellogg: ${input.felLogg}
Källkod:
${källKodsText}
Testkod:
${input.testKod || 'Ingen testkod'}

Förbjudet att hitta på experiment. Svara uteslutande med ett JSON-objekt som matchar följande schema:
{
  "dom": "KODFEL_FORTSATT" | "TESTBUGG_ATEROPPNA_PROVNINGSPORT",
  "hypoteser": ["sträng 1", ...],
  "falsifieringsFraga": "sträng",
  "rotOrsak": "sträng",
  "egentligtFel": "sträng",
  "testbuggMotivering": "sträng (valfri)"
}`;

  const prompt2: CompiledPrompt = {
    systemInstruction: 'Du måste svara ENDAST med ett giltigt JSON-objekt utan markdown-block och utan förklarande text.',
    userPrompt: userPrompt2,
    thinkingLevel: 'HIGH',
  };

  const res2 = await adapter.skicka(prompt2);
  let rawSvar = res2.svar.trim();

  if (rawSvar.startsWith('```')) {
    rawSvar = rawSvar.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '');
  }

  try {
    const jsonParsed = JSON.parse(rawSvar.trim());
    return FiveWhyResultSchema.parse(jsonParsed);
  } catch (e) {
    throw new Error(`Ogiltig JSON erhållen i session 2: ${res2.svar}`);
  }
}

export function uppdateraStagnationsVakt(
  state: StagnationState,
  felLogg: string
): { stagnant: boolean; normaliseradSignatur: string; state: StagnationState } {
  const normaliseradSignatur = felLogg.replace(/\b\d+ms\b/g, 'Xms');
  const isTimingError = felLogg.toLowerCase().includes('ms');
  const stagnantCount = isTimingError ? state.stagnantCount + 1 : 1;

  const nyHistorik = [normaliseradSignatur, ...state.history].slice(0, 3);
  const stagnant = stagnantCount >= 3;

  const nyState: StagnationState = {
    lastErrorSig: normaliseradSignatur,
    stagnantCount,
    history: nyHistorik,
  };

  return {
    stagnant,
    normaliseradSignatur,
    state: nyState,
  };
}

export function byggRetryAnkare(params: {
  testKod: string;
  andradeMalfiler: Record<string, string>;
  felLogg: string;
  egentligtFel?: string;
  pingPongHistorik?: string[];
  maxTecken?: number;
}): string {
  const delar: string[] = [];

  for (const [filVag, kod] of Object.entries(params.andradeMalfiler)) {
    delar.push(`--- ${filVag} ---\n${kod}`);
  }

  delar.push(`--- Testkod ---\n${params.testKod}`);
  delar.push(`--- Fellogg ---\n${params.felLogg}`);

  if (params.egentligtFel) {
    delar.push(`--- Egentligt fel ---\n${params.egentligtFel}`);
  }

  if (params.pingPongHistorik && params.pingPongHistorik.length > 0) {
    const senaste = params.pingPongHistorik.slice(-3);
    delar.push(`--- PingPong Historik ---\n${senaste.join('\n')}`);
  }

  let resultat = delar.join('\n\n');

  if (params.maxTecken !== undefined && resultat.length > params.maxTecken) {
    const suffix = ' ... [TRUNKERAD]';
    const tillgangligLangd = params.maxTecken - suffix.length;
    if (tillgangligLangd > 0) {
      resultat = resultat.substring(0, tillgangligLangd) + suffix;
    } else {
      resultat = suffix.substring(1);
    }
  }

  return resultat;
}
