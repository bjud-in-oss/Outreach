import { describe, it, expect } from 'vitest';
import { skivaMarkdownTillChunks, skapaHybridRagIndex, EmbeddingRequest } from '../engine/hybridRag';

describe('TCK-082B2 Transient Test Suite', () => {
  it('skiner genom förlustfri delning av långa markdown-stycken utan textförlust', () => {
    const source = 'test-source';
    const longParagraph = 'START_MARKOR ' + 'ord '.repeat(50) + 'SLUT_MARKOR'; // Sufficiently long
    const markdown = `## Långt kapitel\n${longParagraph}`;
    const maxTecken = 100;

    const chunks = skivaMarkdownTillChunks(source, markdown, maxTecken);

    expect(chunks.length).toBeGreaterThanOrEqual(3);
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(maxTecken);
      expect(chunk.heading).toBe('Långt kapitel');
      expect(chunk.id).toContain(source);
    }

    const reconstructed = chunks.map((c) => c.text).join(' ');
    expect(reconstructed).toContain('START_MARKOR');
    expect(reconstructed).toContain('SLUT_MARKOR');
  });

  it('hanterar korta sektioner utan extra delning', () => {
    const source = 'short-source';
    const markdown = `## Kort 1\nKort text ett\n## Kort 2\nKort text två`;
    const chunks = skivaMarkdownTillChunks(source, markdown, 100);

    expect(chunks.length).toBe(2);
    expect(chunks[0].heading).toBe('Kort 1');
    expect(chunks[1].heading).toBe('Kort 2');
  });

  it('ger ärlig 0-vektor-fallback utan att anropa embeddingProvider i onödan', async () => {
    let callCount = 0;
    const mockProvider = async (req: EmbeddingRequest): Promise<number[][]> => {
      callCount++;
      if (req.taskType === 'RETRIEVAL_DOCUMENT') {
        throw new Error('429 Resource exhausted');
      }
      return [[0.1, 0.2]];
    };

    const index = skapaHybridRagIndex({
      embeddingProvider: mockProvider,
      outputDimensionality: 2,
    });

    const initialResult = await index.sok('fråga');
    expect(initialResult.lage).toBe('bm25_fallback');
    expect(initialResult.felOrsak).toBeDefined();
    expect(callCount).toBe(0);

    const chunksToSync = [{ id: 'c1', source: 's1', text: 'någon text att synka' }];
    const syncResult = await index.synkaChunks(chunksToSync);
    expect(syncResult.offlineFallback).toBe(true);
    expect(syncResult.felOrsak).toContain('429');

    const postSyncResult = await index.sok('fråga');
    expect(postSyncResult.lage).toBe('bm25_fallback');
    expect(postSyncResult.felOrsak).toContain('429');
    expect(callCount).toBe(1); // Only called during synkaChunks
  });

  it('aktiverar hybrid-läge efter lyckad synkronisering med giltiga vektorer', async () => {
    let callCount = 0;
    const mockProvider = async (req: EmbeddingRequest): Promise<number[][]> => {
      callCount++;
      if (req.taskType === 'RETRIEVAL_DOCUMENT') {
        return [[1.0, 0.0]];
      }
      return [[0.9, 0.1]];
    };

    const index = skapaHybridRagIndex({
      embeddingProvider: mockProvider,
      outputDimensionality: 2,
    });

    const chunksToSync = [{ id: 'c1', source: 's1', text: 'perfekt synkad text' }];
    const syncResult = await index.synkaChunks(chunksToSync);
    expect(syncResult.offlineFallback).toBe(false);

    const postSyncResult = await index.sok('text');
    expect(postSyncResult.lage).toBe('hybrid');
    expect(postSyncResult.traffar.length).toBeGreaterThan(0);
  });
});
