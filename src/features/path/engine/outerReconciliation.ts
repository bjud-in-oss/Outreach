import { z } from 'zod';
import type { SessionAdapter, CompiledPrompt } from '../model/types';

export const ReconciliationVerdictSchema = z.enum([
  'KODFEL_FORTSATT',
  'TESTBUGG_ATEROPPNA_PROVNINGSPORT'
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

export const FiveWhyInputSchema = z.object({
  ticketId: z.string(),
  malDoman: z.string(),
  felLogg: z.string(),
  kallkodsFiler: z.record(z.string(), z.string()),
  testFilVag: z.string().optional(),
  testKod: z.string().optional(),
  adrRubriker: z.array(z.string()).optional(),
});

export type FiveWhyInput = z.infer<typeof FiveWhyInputSchema>;

export const StagnationStateSchema = z.object({
  lastErrorSig: z.string().optional(),
  stagnantCount: z.number().int().default(0),
  history: z.array(z.string()).default([]),
});

export type StagnationState = z.infer<typeof StagnationStateSchema>;

export function harBekraftadTestbugg(diagnosText: string): boolean {
  if (!diagnosText) return false;
  const lines = diagnosText.split('\n');
  return lines.some((line) => {
    const hasTestbugg = line.includes('TESTBUGG') || line.includes('TESTBUGG_ATEROPPNA_PROVNINGSPORT');
    if (!hasTestbugg) return false;
    const isNegated = /(\bingen|\binte|utesluts|saknas)/i.test(line);
    return !isNegated;
  });
}

function ensureState(state?: StagnationState): StagnationState {
  if (!state) {
    return { stagnantCount: 0, history: [] };
  }
  return {
    ...state,
    stagnantCount: typeof state.stagnantCount === 'number' ? state.stagnantCount : 0,
    history: Array.isArray(state.history) ? state.history : [],
  };
}

export function uppdateraStagnationsVakt(
  state: Partial<StagnationState>,
  felLogg: string
): {
  stagnant: boolean;
  normaliseradSignatur: string;
  state: StagnationState;
  stagnantCount: number;
  history: string[];
} {
  const safeState = ensureState(state as StagnationState);
  const normaliseradSignatur = felLogg.replace(/\b\d+ms\b/g, 'Xms');

  if (normaliseradSignatur === safeState.lastErrorSig) {
    const stagnantCount = safeState.stagnantCount + 1;
    const history = [normaliseradSignatur, ...safeState.history].slice(0, 3);
    const newState: StagnationState = {
      ...safeState,
      stagnantCount,
      history,
    };
    return {
      stagnant: stagnantCount >= 3,
      normaliseradSignatur,
      state: newState,
      stagnantCount,
      history,
    };
  } else {
    const stagnantCount = 1;
    const history = [normaliseradSignatur, ...safeState.history].slice(0, 3);
    const newState: StagnationState = {
      ...safeState,
      lastErrorSig: normaliseradSignatur,
      stagnantCount,
      history,
    };
    return {
      stagnant: stagnantCount >= 3,
      normaliseradSignatur,
      state: newState,
      stagnantCount,
      history,
    };
  }
}

export async function korFemVarforTratt(
  adapter: SessionAdapter,
  input: FiveWhyInput
): Promise<FiveWhyResult> {
  const validatedInput = FiveWhyInputSchema.parse(input);

  const prompt1: CompiledPrompt = {
    systemPrompt: 'Du är en systemarkitekt och kodingenjör som utför rotorsaksanalys för Outreach Coordination Engine.',
    userPrompt: `TicketId: ${validatedInput.ticketId}
FelLogg:
${validatedInput.felLogg}

Instruktion: Analysera felloggen genom metoden 3 varför-frågor. Formulera 3 ortogonala hypoteser (Varför 1, Varför 2, Varför 3) för varför detta fel uppstår.`,
    thinkingLevel: 'HIGH',
  };

  const res1 = await adapter.skicka(prompt1);

  const källkodJson = JSON.stringify(validatedInput.kallkodsFiler || {}, null, 2);
  const adrJson = JSON.stringify(validatedInput.adrRubriker || [], null, 2);

  const userPrompt2 = `Du har utfört Svar 1 på hypotesanalys för ticket ${validatedInput.ticketId} under domänen ${validatedInput.malDoman}.
Resultat från session 1 (Session 1 hypoteser):
${res1.svar}

Måldomän: ${validatedInput.malDoman}
ADR-rubriker: ${adrJson}
Källkodsfiler:
${källkodJson}
Testkod:
${validatedInput.testKod || 'Ej angiven'}
Fellogg:
${validatedInput.felLogg}

INSTUKTIONER FÖR SESSION 2:
Baserat på session 1, måldomän, ADR-rubriker, källkodsfiler och testkod, utför en fördjupad rotorsaksanalys (inklusive falsifieringsfråga).
STRIKT FÖRBUD: Det är absolut förbjudet att hitta på experiment eller kodändringar som inte är verifierbara i minnet.
Du MÅSTE avgöra om felet är ett kodfel ('KODFEL_FORTSATT') eller en bekräftad testbugg ('TESTBUGG_ATEROPPNA_PROVNINGSPORT').

Svara uteslutande med ett JSON-objekt exakt enligt JSON-schemat för FiveWhyResult:
{
  "dom": "KODFEL_FORTSATT" | "TESTBUGG_ATEROPPNA_PROVNINGSPORT",
  "hypoteser": ["str1", ...],
  "falsifieringsFraga": "str",
  "rotOrsak": "str",
  "egentligtFel": "str",
  "testbuggMotivering": "str" (valfri, obligatorisk om dom är TESTBUGG_ATEROPPNA_PROVNINGSPORT)
}
Ingen inledande eller avslutande förklaring utanför JSON-blocket.`.trim();

  const prompt2: CompiledPrompt = {
    systemPrompt: 'Du är en systemarkitekt och kodingenjör. Svara uteslutande med giltig JSON utan markdown-inpackning.',
    userPrompt: userPrompt2,
    thinkingLevel: 'HIGH',
  };

  const res2 = await adapter.skicka(prompt2);

  let jsonStr = res2.svar.trim();
  if (jsonStr.startsWith('```')) {
    const match = jsonStr.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    if (match && match[1]) {
      jsonStr = match[1].trim();
    } else {
      jsonStr = jsonStr.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/i, '').trim();
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch (_err) {
    throw new Error('Ogiltig JSON erhållen från session 2');
  }

  return FiveWhyResultSchema.parse(parsed);
}

export function byggRetryAnkare(params: {
  testKod: string;
  andradeMalfiler: Record<string, string>;
  felLogg: string;
  egentligtFel?: string;
  pingPongHistorik?: string[];
  maxTecken?: number;
}): string {
  const lines: string[] = [];

  if (params.andradeMalfiler) {
    for (const [filVag, innehall] of Object.entries(params.andradeMalfiler)) {
      lines.push(`--- ${filVag} ---`);
      lines.push(innehall);
    }
  }

  if (params.testKod !== undefined) {
    lines.push(`--- TESTKOD ---`);
    lines.push(params.testKod);
  }

  if (params.felLogg !== undefined) {
    lines.push(`--- FELLOGG ---`);
    lines.push(params.felLogg);
  }

  if (params.egentligtFel !== undefined) {
    lines.push(`--- EGENTLIGT FEL ---`);
    lines.push(params.egentligtFel);
  }

  if (Array.isArray(params.pingPongHistorik) && params.pingPongHistorik.length > 0) {
    const senasteTre = params.pingPongHistorik.slice(-3);
    lines.push(`--- PING PONG HISTORIK ---`);
    senasteTre.forEach((post) => lines.push(post));
  }

  const fullText = lines.join('\n');

  if (params.maxTecken !== undefined && params.maxTecken > 0) {
    if (fullText.length > params.maxTecken) {
      const suffix = '... [TRUNKERAD]';
      const availableLength = params.maxTecken - suffix.length;
      if (availableLength <= 0) {
        return suffix;
      }
      return fullText.slice(0, availableLength) + suffix;
    }
  }

  return fullText;
}