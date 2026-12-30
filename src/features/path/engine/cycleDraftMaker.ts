import { z } from 'zod';
import { skivaMarkdownTillChunks, skapaHybridRagIndex, EmbeddingProvider, RagSearchResult, RagChunkInput } from './hybridRag';
import { formateraProcessMinneKontext } from './processMemoryParser';
import { extraheraBesiktningsFelrubriker } from './besiktningsport';
import { SessionAdapter, Prompter } from '../model/types';

export const UtkastMenyValSchema = z.enum(['spara_och_kor', 'spara_till_senare', 'kassera']);
export type UtkastMenyVal = z.infer<typeof UtkastMenyValSchema>;

export const TvasparsForslagSchema = z.object({
  spar: z.enum(['vagen', 'kirurgisk_scripts']),
  rubrik: z.string().min(1),
  nyttaNu: z.string().min(1),
  prisAttGora: z.string().min(1),
  prisAttAvsta: z.string().min(1),
});
export type TvasparsForslag = z.infer<typeof TvasparsForslagSchema>;

export const DelBiljettForslagSchema = z.object({
  biljettId: z.string().min(1),
  titel: z.string().min(1),
  malfiler: z.array(z.string().min(1)).min(1),
  biljettMarkdown: z.string().min(1),
});
export type DelBiljettForslag = z.infer<typeof DelBiljettForslagSchema>;

export const MellanCykelUtkastSchema = z.object({
  biljettId: z.string().min(1),
  biljettMarkdown: z.string().min(1),
  rekommenderatVal: UtkastMenyValSchema,
  resonemangForlikas: z.string().min(1),
  tvasparsForslag: z.array(TvasparsForslagSchema).default([]),
  delBiljetter: z.array(DelBiljettForslagSchema).optional(),
  ersatterBiljettId: z.string().min(1).optional(),
});
export type MellanCykelUtkast = z.infer<typeof MellanCykelUtkastSchema>;

export const MellanCykelKontextInputSchema = z.object({
  sokFraga: z.string().min(1),
  korningLogg: z.string().optional(),
  gitDiff: z.string().optional(),
  andradeFiler: z.record(z.string(), z.string()).optional(),
  processImprovementsMd: z.string().optional(),
  ticketsMd: z.string().optional(),
  ragDokument: z.record(z.string(), z.string()).optional(),
  maxAvvisade: z.number().default(5),
  maxTecken: z.number().min(10).default(18000),
  topK: z.number().min(1).default(5),
});
export type MellanCykelKontextInput = z.infer<typeof MellanCykelKontextInputSchema>;

export function tolkaUtkastMenyVal(raaSvar: string): { val: UtkastMenyVal | 'CHATTA' | 'OGILTIG'; raaText: string } {
  if (raaSvar === undefined || raaSvar === null || !raaSvar.trim()) {
    return { val: 'OGILTIG', raaText: raaSvar };
  }
  const t = raaSvar.trim().toLowerCase();
  if (['1', 'spara_och_kor', 'spara & kör', 'spara och kör', 'kör', 'kor'].includes(t)) {
    return { val: 'spara_och_kor', raaText: raaSvar };
  }
  if (['2', 'spara_till_senare', 'spara', 'spara till senare', 'senare'].includes(t)) {
    return { val: 'spara_till_senare', raaText: raaSvar };
  }
  if (['3', 'kassera', 'kassera utkastet', 'avbryt', 'nej'].includes(t)) {
    return { val: 'kassera', raaText: raaSvar };
  }
  return { val: 'CHATTA', raaText: raaSvar };
}

export function truncateContextText(text: string, maxTecken: number): string {
  if (text.length <= maxTecken) return text;
  const suffix = '... [TRUNKERAD]';
  const allowed = Math.max(0, maxTecken - suffix.length);
  return text.substring(0, allowed) + suffix;
}

export function formateraFilRadFakta(filer: Record<string, string>): string {
  if (!filer || Object.keys(filer).length === 0) return '';
  return Object.entries(filer)
    .map(([filVag, innehall]) => {
      const rader = innehall === '' ? 0 : innehall.split('\n').length;
      const isTsx = filVag.toLowerCase().endsWith('.tsx');
      const tak = isTsx ? 125 : 250;
      const troskel = isTsx ? 90 : 180;
      let markering = '';
      if (rader > tak) markering = ' [ÖVER TAKET]';
      else if (rader > troskel) markering = ' [NÄRA TAKET]';
      return `- ${filVag}: ${rader} / ${tak} rader${markering}`;
    })
    .join('\n');
}

export async function byggMellanCykelKontext(
  input: MellanCykelKontextInput,
  options?: { embeddingProvider?: EmbeddingProvider; model?: string; outputDimensionality?: number }
): Promise<{ kontextText: string; ragLage: 'hybrid' | 'bm25_fallback'; ragTraffar: RagSearchResult[]; felOrsak?: string }> {
  const sanitized = MellanCykelKontextInputSchema.parse(input);
  const cleanedLog = sanitized.korningLogg ? extraheraBesiktningsFelrubriker(sanitized.korningLogg) : '';
  const formattedProcess = sanitized.processImprovementsMd ? formateraProcessMinneKontext(sanitized.processImprovementsMd, sanitized.maxAvvisade) : '';

  let ragLage: 'hybrid' | 'bm25_fallback' = 'bm25_fallback';
  let ragTraffar: RagSearchResult[] = [];
  let felOrsak: string | undefined;

  if (sanitized.ragDokument && Object.keys(sanitized.ragDokument).length > 0) {
    const allChunks: RagChunkInput[] = [];
    for (const [source, mk] of Object.entries(sanitized.ragDokument)) {
      const chunks = skivaMarkdownTillChunks(source, mk, 2400);
      allChunks.push(...chunks);
    }
    const index = skapaHybridRagIndex({
      embeddingProvider: options?.embeddingProvider,
      model: options?.model,
      outputDimensionality: options?.outputDimensionality,
    });
    const synkRes = await index.synkaChunks(allChunks);
    const sokRes = await index.sok(sanitized.sokFraga, sanitized.topK);
    
    if (synkRes.offlineFallback) {
      ragLage = 'bm25_fallback';
      felOrsak = synkRes.felOrsak || 'Offline fallback';
    } else {
      ragLage = sokRes.lage;
      felOrsak = sokRes.felOrsak;
    }
    ragTraffar = sokRes.traffar;
  } else {
    felOrsak = 'Inga RAG-dokument angivna';
  }

  const parts: string[] = [];
  parts.push(`# Mellancykelkontext`);
  parts.push(`Sökfråga: ${sanitized.sokFraga}`);
  if (cleanedLog) parts.push(`## Körlogg\n${cleanedLog}`);
  if (formattedProcess) parts.push(`## Processminne\n${formattedProcess}`);
  if (sanitized.gitDiff) parts.push(`## Git Diff\n${sanitized.gitDiff}`);
  if (sanitized.ticketsMd) parts.push(`## Tickets\n${sanitized.ticketsMd}`);
  if (sanitized.andradeFiler && Object.keys(sanitized.andradeFiler).length > 0) {
    const fileRadFakta = formateraFilRadFakta(sanitized.andradeFiler);
    if (fileRadFakta) parts.push(`## Filrader\n${fileRadFakta}`);
    const fileStr = Object.entries(sanitized.andradeFiler).map(([k, v]) => `### Fil: ${k}\n${v}`).join('\n');
    parts.push(`## Ändrade Filer\n${fileStr}`);
  }
  if (ragTraffar.length > 0) {
    const ragStr = ragTraffar.map(t => `### RAG Träff: ${t.source} (${t.id})\n${t.text}`).join('\n');
    parts.push(`## RAG Träff\n${ragStr}`);
  }

  const fullContext = parts.join('\n\n').trim();
  const kontextText = truncateContextText(fullContext, sanitized.maxTecken);

  return { kontextText, ragLage, ragTraffar, felOrsak };
}

export async function genereraMellanCykelUtkast(adapter: SessionAdapter, kontextText: string): Promise<MellanCykelUtkast> {
  try {
    const resp = await adapter.skicka({
      thinkingLevel: 'HIGH', userPrompt: kontextText,
      instructions: 'Du är en systemarkitekt som tar fram ett Zod-validerat biljettutkast med tvåspårs-förslag baserat på den givna kontexten.',
    });
    let s = resp.svar.trim();
    if (!s) throw new Error('Tomt svar fr. adapter');
    const match = s.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (match?.[1]) s = match[1].trim();
    return MellanCykelUtkastSchema.parse(JSON.parse(s));
  } catch (err: any) {
    throw new Error('Misslyckades gen/val MellanCykelUtkast: ' + (err?.message || err));
  }
}

export async function korUtkastMeny(options: {
  utkast: MellanCykelUtkast;
  prompter: Prompter;
  chattaMedAi?: (fraga: string, utkast: MellanCykelUtkast) => Promise<string>;
  maxChatRundor?: number;
  onOutput?: (text: string) => void;
}): Promise<{ beslut: UtkastMenyVal; utkast: MellanCykelUtkast; chatHistorik: Array<{ fraga: string; svar: string }> }> {
  try { MellanCykelUtkastSchema.parse(options.utkast); }
  catch (err: any) { throw new Error('Ogiltigt utkast: ' + err.message); }

  const rec = options.utkast.rekommenderatVal;
  const r1 = `[1] Spara & kör direkt${rec === 'spara_och_kor' ? ' (rekommenderat)' : ''}`;
  const r2 = `[2] Spara till senare (kör inget nu)${rec === 'spara_till_senare' ? ' (rekommenderat)' : ''}`;
  const r3 = `[3] Kassera utkastet${rec === 'kassera' ? ' (rekommenderat)' : ''}`;
  const r4 = `[Valfri text] Chatta med AI:n`;

  let foreslagStr = '';
  if (options.utkast.tvasparsForslag?.length) {
    foreslagStr += '\n\nTvåspårsförslag:\n' + options.utkast.tvasparsForslag.map(f =>
      `- ${f.rubrik} (${f.spar}): Nytta nu: ${f.nyttaNu}. Pris att göra: ${f.prisAttGora}. Pris att avstå: ${f.prisAttAvsta}.`
    ).join('\n');
  }
  if (options.utkast.ersatterBiljettId) {
    foreslagStr += `\n\nErsätter (SUPERSEDED): ${options.utkast.ersatterBiljettId}`;
  }
  if (options.utkast.delBiljetter?.length) {
    foreslagStr += '\n\nKlyvningsförslag:\n' + options.utkast.delBiljetter.flatMap(d => [
      `- ID: ${d.biljettId}, Titel: ${d.titel}`,
      `  Målfiler: ${d.malfiler.join(', ')}`,
      `  Markdown: ${d.biljettMarkdown.slice(0, 50)}...`
    ]).join('\n');
  }

  const basMenyText = `MellanCykelUtkast (ID: ${options.utkast.biljettId})\nResonemang (Förlikas): ${options.utkast.resonemangForlikas}${foreslagStr}\n\nVälj handling:\n${r1}\n${r2}\n${r3}\n${r4}`;

  let nuvarandeFraga = basMenyText;
  let ogiltigaForsok = 0;
  let chattRundor = 0;
  const maxRundor = options.maxChatRundor ?? 5;
  const chatHistorik: Array<{ fraga: string; svar: string }> = [];
  const out = options.onOutput || console.log;

  while (true) {
    out(nuvarandeFraga);
    const svar = await options.prompter(nuvarandeFraga);
    const tolk = tolkaUtkastMenyVal(svar);

    if (tolk.val === 'spara_och_kor' || tolk.val === 'spara_till_senare' || tolk.val === 'kassera') {
      return { beslut: tolk.val, utkast: options.utkast, chatHistorik };
    }

    if (tolk.val === 'OGILTIG') {
      ogiltigaForsok++;
      if (ogiltigaForsok >= 3) {
        return { beslut: 'kassera', utkast: options.utkast, chatHistorik };
      }
      nuvarandeFraga = `Ogiltigt val (tomt/blankt). Försök ${ogiltigaForsok}/3.\n\n` + basMenyText;
      continue;
    }

    if (tolk.val === 'CHATTA') {
      chattRundor++;
      if (chattRundor > maxRundor || !options.chattaMedAi) {
        return { beslut: 'kassera', utkast: options.utkast, chatHistorik };
      }
      try {
        const aiSvar = await options.chattaMedAi(tolk.raaText, options.utkast);
        chatHistorik.push({ fraga: tolk.raaText, svar: aiSvar });
        nuvarandeFraga = `[Chattrunda ${chattRundor}/${maxRundor}]\nSenaste fråga: "${tolk.raaText}"\nAI-svar: "${aiSvar}"\n\nVälj handling igen:\n${r1}\n${r2}\n${r3}\n${r4}`;
      } catch (err: any) {
        const felMsg = err instanceof Error ? err.message : String(err);
        chatHistorik.push({ fraga: tolk.raaText, svar: `Fel under chatt: ${felMsg}` });
        return { beslut: 'kassera', utkast: options.utkast, chatHistorik };
      }
      continue;
    }
  }
}
