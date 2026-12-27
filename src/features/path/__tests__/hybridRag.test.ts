import { describe, it, expect } from 'vitest';
import {
  RagChunkInputSchema,
  RagSearchResultSchema,
  RagEmbeddingCacheEntrySchema,
  skivaMarkdownTillChunks,
  beraknaSha256Hex,
  sokBm25,
  kombineraMedRrf,
  skapaHybridRagIndex,
  EmbeddingProvider,
} from '../engine/hybridRag';

describe('TCK-082B Hybrid-RAG Webbläsarrent (Steel Thread & Hermetic Test)', () => {
  // Mekanisk acceptans 1: Markdown-skivning och äkta SHA-256 i Web Crypto
  it('skivaMarkdownTillChunks delar på rubriker och hanterar maxTecken och tom sträng korrekt', async () => {
    const rawMd = `## Rubrik Ett
Innehåll för etta.
### UnderRubrik Två
Långt innehåll här...
## Rubrik Tre
`;
    const chunks = skivaMarkdownTillChunks('doc1.md', rawMd, 120);

    expect(chunks.length).toBeGreaterThan(0);
    // Alla chunks ska vara parsebara via Zod
    for (const c of chunks) {
      expect(() => RagChunkInputSchema.parse(c)).not.toThrow();
      expect(c.source).toBe('doc1.md');
    }

    const headingChunk = chunks.find((c) => c.heading === 'Rubrik Ett');
    expect(headingChunk).toBeDefined();

    expect(skivaMarkdownTillChunks('empty.md', '', 120)).toEqual([]);

    const knownHash = await beraknaSha256Hex('abc');
    expect(knownHash).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  // Mekanisk acceptans 2: Webbläsarren BM25 i RAM och exakt RRF-matematik
  it('sokBm25 och kombineraMedRrf utför exakt BM25 och rrfK=60 poängberäkning', () => {
    const chunks = [
      { id: 'c1', source: 'tck1', text: 'ADR-035 Kyrkozon arkitektur' },
      { id: 'c2', source: 'tck2', text: 'Kyrkozon och närhet till sonen' },
      { id: 'c3', source: 'tck3', text: 'Orelaterat dokument' },
    ];

    const bm25Results = sokBm25(chunks, 'ADR-035 Kyrkozon', 5);
    expect(bm25Results.length).toBeGreaterThan(0);

    for (const r of bm25Results) {
      expect(() => RagSearchResultSchema.parse(r)).not.toThrow();
    }

    const missingResults = sokBm25(chunks, 'TermSomSaknasHeLt');
    expect(missingResults).toEqual([]);

    const listA: typeof bm25Results = [
      { id: 'doc-top', source: 'doc1', text: 'hit', score: 10, bm25Score: 10, vectorScore: 0 },
      { id: 'doc-two', source: 'doc2', text: 'second', score: 5, bm25Score: 5, vectorScore: 0 },
    ];

    const listB: typeof bm25Results = [
      { id: 'doc-top', source: 'doc1', text: 'hit', score: 10, bm25Score: 0, vectorScore: 10 },
    ];

    const rrfResult = kombineraMedRrf(listA, listB, 60, 5);
    const topItem = rrfResult[0];
    expect(topItem.id).toBe('doc-top');
    expect(topItem.score).toBe(2 / 61);
  });

  // Mekanisk acceptans 3: SHA-256 delta-caching mot injicerad EmbeddingProvider
  it('skapaHybridRagIndex hanterar SHA-256 delta-caching och batch-anrop', async () => {
    const calls: Array<{ texts: string[]; taskType: string }> = [];
    let callCount = 0;

    const mockProvider: EmbeddingProvider = async (req) => {
      callCount++;
      calls.push({ texts: req.texts, taskType: req.taskType });
      return req.texts.map(() => new Array(768).fill(0.1));
    };

    const indexer = skapaHybridRagIndex({
      embeddingProvider: mockProvider,
      model: 'gemini-embedding-2',
      outputDimensionality: 768,
    });

    const chunksBatch1 = [
      { id: '1', source: 's1', text: 'Första texten' },
      { id: '2', source: 's1', text: 'Andra texten' },
      { id: '3', source: 's1', text: 'Tredje texten' },
    ];

    const res1 = await indexer.synkaChunks(chunksBatch1);
    expect(callCount).toBe(1);
    expect(res1.nyBaddade).toBe(3);
    expect(res1.cacheTraffar).toBe(0);
    expect(res1.offlineFallback).toBe(false);

    // Andra synken: 2 oförändrade, 1 ändrad (ID 3)
    const chunksBatch2 = [
      { id: '1', source: 's1', text: 'Första texten' },
      { id: '2', source: 's1', text: 'Andra texten' },
      { id: '3', source: 's1', text: 'Tredje texten ÄNDRAD' },
    ];

    const res2 = await indexer.synkaChunks(chunksBatch2);
    expect(callCount).toBe(2); // Ska endast batcha 1 ny
    expect(res2.nyBaddade).toBe(1);
    expect(res2.cacheTraffar).toBe(2);

    const searchRes = await indexer.sok('Tredje', 5);
    expect(searchRes.lage).toBe('hybrid');
    expect(searchRes.traffar.length).toBeGreaterThan(0);
  });

  // Mekanisk acceptans 4: Sömlös offline- och 429-fallback
  it('skapaHybridRagIndex faller sömlöst tillbaka på bm25 vid saknad provider eller 429', async () => {
    // 4.1 Saknad provider
    const offlineIndexer = skapaHybridRagIndex(); // Ingen embeddingProvider
    const offlineSync = await offlineIndexer.synkaChunks([
      { id: 'offline-1', source: 's1', text: 'ADR-035 Kyrkozon' },
    ]);
    expect(offlineSync.offlineFallback).toBe(true);

    const offlineSearch = await offlineIndexer.sok('ADR-035', 5);
    expect(offlineSearch.lage).toBe('bm25_fallback');
    expect(offlineSearch.traffar.length).toBe(1);
    expect(offlineSearch.traffar[0].id).toBe('offline-1');

    // 4.2 429 Resource exhausted fallback
    const failingProvider: EmbeddingProvider = async () => {
      const err = new Error('429 Resource exhausted');
      // @ts-expect-error simulering av 429 status
      err.status = 429;
      throw err;
    };

    const failingIndexer = skapaHybridRagIndex({
      embeddingProvider: failingProvider,
    });

    const fallbackSync = await failingIndexer.synkaChunks([
      { id: 'fail-1', source: 's2', text: 'TCK-082B Hybrid-RAG' },
    ]);
    expect(fallbackSync.offlineFallback).toBe(true);
    expect(fallbackSync.felOrsak).toContain('429');

    const fallbackSearch = await failingIndexer.sok('TCK-082B', 5);
    expect(fallbackSearch.lage).toBe('bm25_fallback');
    expect(fallbackSearch.felOrsak).toContain('429');
    expect(fallbackSearch.traffar.length).toBe(1);
    expect(fallbackSearch.traffar[0].id).toBe('fail-1');
  });

  it('validerar cache-struktur', async () => {
    const indexer = skapaHybridRagIndex();
    const cacheMap = indexer.hamtaCache();
    expect(cacheMap).toBeInstanceOf(Map);

    const validEntry = {
      hash: 'a'.repeat(64),
      embedding: [0.1, 0.2],
      model: 'model',
      outputDimensionality: 2,
    };
    expect(() => RagEmbeddingCacheEntrySchema.parse(validEntry)).not.toThrow();
  });
});
