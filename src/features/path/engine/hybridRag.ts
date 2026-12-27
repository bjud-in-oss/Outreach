import { z } from 'zod';

export const RagChunkInputSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  text: z.string(),
  heading: z.string().optional(),
});
export type RagChunkInput = z.infer<typeof RagChunkInputSchema>;

export const RagSearchResultSchema = z.object({
  id: z.string(),
  source: z.string(),
  text: z.string(),
  heading: z.string().optional(),
  score: z.number(),
  bm25Score: z.number(),
  vectorScore: z.number(),
});
export type RagSearchResult = z.infer<typeof RagSearchResultSchema>;

export const RagEmbeddingCacheEntrySchema = z.object({
  hash: z.string().length(64),
  embedding: z.array(z.number()),
  model: z.string(),
  outputDimensionality: z.number().int().positive(),
});
export type RagEmbeddingCacheEntry = z.infer<typeof RagEmbeddingCacheEntrySchema>;

export interface EmbeddingRequest {
  model: string;
  outputDimensionality: number;
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';
  texts: string[];
}
export type EmbeddingProvider = (req: EmbeddingRequest) => Promise<number[][]>;

export function skivaMarkdownTillChunks(s: string, mk: string, maxTecken = 2400): RagChunkInput[] {
  if (!mk || !mk.trim()) return [];
  const lines = mk.split('\n');
  const chunks: RagChunkInput[] = [];
  let heading: string | undefined;
  let textBuf: string = '';
  let idx = 0;

  const flush = (content: string) => {
    const trimmed = content.trimEnd();
    if (!trimmed) return;
    let remaining = trimmed;
    while (remaining.length > 0) {
      const chunkText = remaining.slice(0, maxTecken);
      remaining = remaining.slice(maxTecken);
      chunks.push({
        id: `${s}#${idx++}`,
        source: s,
        text: chunkText,
        ...(heading ? { heading } : {}),
      });
    }
  };

  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('### ')) {
      if (textBuf) { flush(textBuf); textBuf = ''; }
      heading = t.slice(4).trim();
    } else if (t.startsWith('## ')) {
      if (textBuf) { flush(textBuf); textBuf = ''; }
      heading = t.slice(3).trim();
    } else {
      if (textBuf.length > 0) textBuf += '\n';
      textBuf += line;
      if (textBuf.length >= maxTecken) {
        flush(textBuf);
        textBuf = '';
      }
    }
  }
  if (textBuf) {
    flush(textBuf);
  }
  return chunks;
}

export async function beraknaSha256Hex(text: string): Promise<string> {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function sokBm25(chunks: RagChunkInput[], query: string, topK = 5): RagSearchResult[] {
  if (!query || !query.trim() || chunks.length === 0) return [];
  const tokenize = (str: string) => str.match(/[a-z0-9åäö_-]+/gi)?.map((t) => t.toLowerCase()) || [];
  const queryTerms = tokenize(query);
  if (queryTerms.length === 0) return [];

  const k1 = 1.5, b = 0.75, N = chunks.length;
  const docTokens = chunks.map((c) => tokenize(`${c.heading ? c.heading + ' ' : ''}${c.text}`));
  const avgDl = docTokens.reduce((acc, t) => acc + t.length, 0) / N;

  const dfMap = new Map<string, number>();
  docTokens.forEach((toks) => new Set(toks).forEach((t) => dfMap.set(t, (dfMap.get(t) || 0) + 1)));

  const idfMap = new Map<string, number>();
  dfMap.forEach((df, term) => idfMap.set(term, Math.log(1 + (N - df + 0.5) / (df + 0.5))));

  const res: RagSearchResult[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i], toks = docTokens[i], len = toks.length;
    let score = 0;
    queryTerms.forEach((term) => {
      const weight = idfMap.get(term) || 0;
      if (weight <= 0) return;
      const tf = toks.filter((t) => t === term).length;
      if (tf > 0) score += weight * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (len / avgDl)));
    });
    if (score > 0) res.push({ id: c.id, source: c.source, text: c.text, heading: c.heading, score, bm25Score: score, vectorScore: 0 });
  }
  return res.sort((a, b) => b.bm25Score - a.bm25Score || a.id.localeCompare(b.id)).slice(0, topK);
}

export function kombineraMedRrf(bm25: RagSearchResult[], vek: RagSearchResult[], rrfK = 60, topK = 5): RagSearchResult[] {
  const map = new Map<string, { bm: RagSearchResult; vk?: RagSearchResult; bmS: number; vkS: number; rrf: number }>();
  bm25.forEach((item, i) => map.set(item.id, { bm: item, bmS: item.bm25Score, vkS: 0, rrf: 1 / (rrfK + i + 1) }));
  vek.forEach((item, i) => {
    const rrf = 1 / (rrfK + i + 1);
    const existing = map.get(item.id);
    if (existing) { existing.vk = item; existing.vkS = item.vectorScore; existing.rrf += rrf; }
    else map.set(item.id, { bm: item, vk: item, bmS: 0, vkS: item.vectorScore, rrf });
  });
  return Array.from(map.values()).map((v) => ({
    id: v.bm.id, source: v.bm.source, text: v.bm.text, heading: v.bm.heading, score: v.rrf, bm25Score: v.bmS, vectorScore: v.vkS,
  })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, topK);
}

function cosine(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0, nA = 0, nB = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; nA += a[i] * a[i]; nB += b[i] * b[i]; }
  return nA === 0 || nB === 0 ? 0 : dot / (Math.sqrt(nA) * Math.sqrt(nB));
}

export function skapaHybridRagIndex(opt?: { embeddingProvider?: EmbeddingProvider; model?: string; outputDimensionality?: number; cache?: Map<string, RagEmbeddingCacheEntry> }) {
  const model = opt?.model || 'gemini-embedding-2', outputDimensionality = opt?.outputDimensionality || 768;
  const provider = opt?.embeddingProvider, cache = opt?.cache || new Map();
  let stored: RagChunkInput[] = [];
  let senasteSynkFel: string | undefined;

  const synkaChunks = async (chunks: RagChunkInput[]) => {
    try { chunks.forEach((c) => RagChunkInputSchema.parse(c)); } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid schema';
      senasteSynkFel = msg;
      return { indexerade: 0, nyBaddade: 0, cacheTraffar: 0, offlineFallback: true, felOrsak: msg };
    }
    stored = [...chunks];
    if (!provider) {
      senasteSynkFel = 'No provider';
      return { indexerade: chunks.length, nyBaddade: 0, cacheTraffar: 0, offlineFallback: true, felOrsak: 'No provider' };
    }
    const hashes = await Promise.all(chunks.map((c) => beraknaSha256Hex(c.text)));
    const toEmbedIdx: number[] = [], cacheTraffar = chunks.reduce((acc, _, i) => {
      const e = cache.get(hashes[i]);
      if (e && e.model === model && e.outputDimensionality === outputDimensionality && e.embedding.length === outputDimensionality) return acc + 1;
      toEmbedIdx.push(i);
      return acc;
    }, 0);

    if (toEmbedIdx.length === 0) {
      senasteSynkFel = undefined;
      return { indexerade: chunks.length, nyBaddade: 0, cacheTraffar, offlineFallback: false };
    }
    try {
      const embs = await provider({ model, outputDimensionality, taskType: 'RETRIEVAL_DOCUMENT', texts: toEmbedIdx.map((i) => chunks[i].text) });
      if (embs.length !== toEmbedIdx.length) throw new Error('Mismatched count');
      embs.forEach((eb, idx) => {
        if (eb.length !== outputDimensionality) throw new Error('Dimension mismatch');
        cache.set(hashes[toEmbedIdx[idx]], { hash: hashes[toEmbedIdx[idx]], embedding: eb, model, outputDimensionality });
      });
      senasteSynkFel = undefined;
      return { indexerade: chunks.length, nyBaddade: toEmbedIdx.length, cacheTraffar, offlineFallback: false };
    } catch (err: any) {
      const msg = err?.message || String(err);
      senasteSynkFel = msg.includes('429') ? '429 Resource exhausted: ' + msg : msg;
      return { indexerade: chunks.length, nyBaddade: 0, cacheTraffar, offlineFallback: true, felOrsak: senasteSynkFel };
    }
  };

  const sok = async (query: string, topK = 5) => {
    const bm25 = sokBm25(stored, query, topK);
    const hashes = await Promise.all(stored.map((c) => beraknaSha256Hex(c.text)));
    const validVectorIndices: number[] = [];
    stored.forEach((_, i) => {
      const e = cache.get(hashes[i]);
      if (e && e.model === model && e.outputDimensionality === outputDimensionality && e.embedding.length === outputDimensionality) {
        validVectorIndices.push(i);
      }
    });

    if (validVectorIndices.length === 0) {
      return { traffar: bm25, lage: 'bm25_fallback' as const, felOrsak: senasteSynkFel || 'Inga cachade vektorer' };
    }

    if (!provider) return { traffar: bm25, lage: 'bm25_fallback' as const, felOrsak: 'Missing provider' };
    try {
      const qEmbs = await provider({ model, outputDimensionality, taskType: 'RETRIEVAL_QUERY', texts: [query] });
      if (!qEmbs || qEmbs.length === 0) return { traffar: bm25, lage: 'bm25_fallback' as const, felOrsak: 'Empty query embeddings' };
      const qVec = qEmbs[0], vek: RagSearchResult[] = [];
      for (const i of validVectorIndices) {
        const c = stored[i], e = cache.get(hashes[i]);
        if (e) {
          const sim = cosine(qVec, e.embedding);
          if (sim > 0) vek.push({ id: c.id, source: c.source, text: c.text, heading: c.heading, score: sim, bm25Score: 0, vectorScore: sim });
        }
      }
      vek.sort((a, b) => b.vectorScore - a.vectorScore || a.id.localeCompare(b.id));
      return { traffar: kombineraMedRrf(bm25, vek.slice(0, topK), 60, topK), lage: 'hybrid' as const };
    } catch (err: any) {
      const msg = err?.message || String(err);
      return { traffar: bm25, lage: 'bm25_fallback' as const, felOrsak: msg.includes('429') ? '429 Resource exhausted: ' + msg : msg };
    }
  };

  return { synkaChunks, sok, hamtaCache: () => cache };
}
