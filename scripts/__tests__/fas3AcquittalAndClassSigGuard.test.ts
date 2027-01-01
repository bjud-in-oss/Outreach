import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { countLines, getLineLimitForFile } from '../lib/sizeGate.js';
import { shouldRecordFas3Critique } from '../lib/fas3Review.js';
import { extractNeighborSignatures } from '../lib/fas2TestReview.js';

describe('Factory TDD: Fas 3-prosafrikännande (med motsägelsevakt) & klassmetoder i GRANNKONTRAKT', () => {
  it('1. frikänner otvetydigt prosafrikännande men blockerar alltid blandade domar och bekräftade brister', () => {
    const cleanAcquittal = [
      'Efter granskning av koden och kontraktet kan vi konstatera att Steg 1 är ett falsklarm.',
      'I kontraktet föreskrivs uttryckligen uttrycket på rad 97, vilket gör påståendet om en defekt ogiltigt.',
      'Ingen justering krävs då koden följer kontraktet.',
    ].join('\n');
    expect(shouldRecordFas3Critique(cleanAcquittal)).toBe(false);
    expect(shouldRecordFas3Critique('Samtliga påståenden är falsklarm. Ingen åtgärd krävs.')).toBe(false);

    expect(shouldRecordFas3Critique('Påstående 1 i Steg 1 är ett falsklarm, men på rad 99 finns en hårdkodad kontroll.')).toBe(true);
    expect(shouldRecordFas3Critique('Steg 1 är ett falsklarm för rad 97. Bekräftad avvikelse på rad 120 kvarstår.')).toBe(true);
    expect(shouldRecordFas3Critique('Steg 1 är ett falsklarm för rad 97. Rad 99 strider direkt mot kontraktet.')).toBe(true);
    expect(shouldRecordFas3Critique('Det stämmer. Rad 99 har fusk-kod och bekräftar därmed den påstådda bristen.')).toBe(true);
    expect(shouldRecordFas3Critique('Ingen justering krävs för rad 97. Dock saknas query-propertyn på rad 166.')).toBe(true);
  });

  it('2. extraherar publika klassmetoder bortom rad 5 (McpServer.handleJsonRpcRequest) utan privata fält', () => {
    const sigs = extractNeighborSignatures(process.cwd(), 'mcp_bridge', []);
    expect(sigs).toContain('export class McpServer');
    expect(sigs).toContain('public registerTool(');
    expect(sigs).toContain('public async handleJsonRpcRequest(rawRequest: unknown): Promise<McpResponse>');
    expect(sigs).not.toContain('private tools');

    for (const rel of ['scripts/lib/fas3Review.ts', 'scripts/lib/fas2TestReview.ts']) {
      expect(countLines(path.resolve(process.cwd(), rel))).toBeLessThanOrEqual(getLineLimitForFile(rel));
    }
  });
});
