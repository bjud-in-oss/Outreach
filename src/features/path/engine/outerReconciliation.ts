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
  andringsDiff: z.string().optional(),
  regressionsTestKod: z.string().optional(),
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
  const lines = diagnosText.split(/\r?\n/);
  return lines.some((line) => {
    const rawClauses = line.split(/[.;!?]+/);
    return rawClauses.some((clause) => {
      const cleanClause = clause.replace(/[*`]/g, '');
      const hasMatch = /\b(TESTBUGG(?:AR|EN|ARNA)?|TESTBUGG_ATEROPPNA_PROVNINGSPORT)\b/i.test(cleanClause);
      if (!hasMatch) return false;
      const isNegated = /\b(ingen|inga|inte|ej|utan|uteslut\w*|avvis\w*|sakna\w*)\b/i.test(cleanClause);
      return !isNegated;
    });
  });
}

function ensureState(state?: Partial<StagnationState>): StagnationState {
  return {
    lastErrorSig: state?.lastErrorSig,
    stagnantCount: typeof state?.stagnantCount === 'number' ? state.stagnantCount : 0,
    history: Array.isArray(state?.history) ? state.history : [],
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
  const normaliseradSignatur = felLogg.replace(/\b\d+ms\b/g, 'Xms');
  const safeState = ensureState(state);
  const matches = normaliseradSignatur === safeState.lastErrorSig;

  const stagnantCount = matches ? safeState.stagnantCount + 1 : 1;
  const history = [normaliseradSignatur, ...safeState.history].slice(0, 3);
  const newState: StagnationState = matches
    ? { ...safeState, stagnantCount, history }
    : { ...safeState, lastErrorSig: normaliseradSignatur, stagnantCount, history };

  return {
    stagnant: stagnantCount >= 3,
    normaliseradSignatur,
    state: newState,
    stagnantCount,
    history,
  };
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

  const diffStr = validatedInput.andringsDiff ? `\nKoddiff:\n${validatedInput.andringsDiff}` : '';
  const regTestStr = validatedInput.regressionsTestKod ? `\nRegressionstestkod:\n${validatedInput.regressionsTestKod}` : '';

  const userPrompt2 = `Du har utfört Svar 1 på hypotesanalys för ticket ${validatedInput.ticketId} under domänen ${validatedInput.malDoman}.
Resultat från session 1 (Session 1 hypoteser):
${res1.svar}

Måldomän: ${validatedInput.malDoman}
ADR-rubriker: ${adrJson}
Källkodsfiler:
${källkodJson}
Testkod:
${validatedInput.testKod || 'Ej angiven'}${diffStr}${regTestStr}
Fellogg:
${validatedInput.felLogg}

INSTUKTIONER FÖR SESSION 2:
Baserat på session 1, måldomän, ADR-rubriker, källkodsfiler, testkod, koddiff och regressionstestkod, utför en fördjupad rotorsaksanalys (inklusive falsifieringsfråga).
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

  const result = FiveWhyResultSchema.parse(parsed);

  if (validatedInput.regressionsTestKod && validatedInput.regressionsTestKod.trim().length > 0) {
    return {
      ...result,
      dom: 'KODFEL_FORTSATT',
    };
  }

  return result;
}

export function byggRetryAnkare(params: {
  testKod: string;
  andradeMalfiler: Record<string, string>;
  felLogg: string;
  egentligtFel?: string;
  pingPongHistorik?: string[];
  maxTecken?: number;
}): string {
  const reservedParts: string[] = [`--- FELLOGG ---\n${params.felLogg}`];
  if (params.egentligtFel !== undefined) {
    reservedParts.push(`--- EGENTLIGT FEL ---\n${params.egentligtFel}`);
  }
  const reserved = reservedParts.join('\n');

  const prefixParts: string[] = [];
  if (params.andradeMalfiler) {
    for (const [filVag, innehall] of Object.entries(params.andradeMalfiler)) {
      prefixParts.push(`--- ${filVag} ---\n${innehall}`);
    }
  }
  if (params.testKod !== undefined) {
    prefixParts.push(`--- TESTKOD ---\n${params.testKod}`);
  }
  if (Array.isArray(params.pingPongHistorik) && params.pingPongHistorik.length > 0) {
    const senasteTre = params.pingPongHistorik.slice(-3);
    prefixParts.push(`--- PING PONG HISTORIK ---\n${senasteTre.join('\n')}`);
  }
  const prefix = prefixParts.join('\n');

  const fullText = prefix ? `${prefix}\n${reserved}` : reserved;

  if (params.maxTecken !== undefined && params.maxTecken > 0) {
    if (fullText.length > params.maxTecken) {
      const suffix = '... [TRUNKERAD]';
      const availableLength = params.maxTecken - suffix.length;
      if (availableLength <= 0) return suffix;

      if (reserved.length + suffix.length <= params.maxTecken) {
        const remainingPrefixSpace = Math.max(0, availableLength - reserved.length - 1);
        const truncatedPrefix = prefix.slice(0, remainingPrefixSpace);
        return `${truncatedPrefix}\n${reserved}${suffix}`;
      } else {
        const truncatedReserved = reserved.slice(0, Math.max(0, availableLength));
        return `${truncatedReserved}${suffix}`;
      }
    }
  }

  return fullText;
}