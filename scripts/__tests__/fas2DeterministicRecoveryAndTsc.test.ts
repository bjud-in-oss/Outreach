import { describe, it, expect } from 'vitest';
import { shouldEscalateToOuterReversal } from '../lib/fas2Recovery.js';
import { selectRelevantRetryFiles, buildRetryAnchor } from '../lib/ticketAndAnchor.js';
import {
  extractNeighborSignatures,
  filterTestTscDiagnostics,
  verifyPostRepairTestTsc,
} from '../lib/fas2TestReview.js';

describe('Factory TDD: Deterministisk eskalering, retry-ankare & brownfield-TS', () => {
  it('1. eskalerar till 5-Varför på 2:a identiska felet före STAGNATION_ABORT', () => {
    expect(shouldEscalateToOuterReversal({ innerAttempts: 1, reversals: 0, stagnantCount: 0 })).toBe(false);
    expect(shouldEscalateToOuterReversal({ innerAttempts: 2, reversals: 0, stagnantCount: 1 })).toBe(true);
    expect(shouldEscalateToOuterReversal({ innerAttempts: 4, reversals: 0, stagnantCount: 0 })).toBe(true);
  });
  it('2. matchar camelCase, ignorerar transient_-namn, skivar ej på testrad och bevarar FELLOGG', () => {
    const cands = ['src/features/path/engine/provningsport.ts', 'src/features/path/engine/pathOrchestrator.ts'];
    expect(selectRelevantRetryFiles(cands, 'FAIL src/__tests__/transient_TCK-082D2-PROVNINGSPORT.test.ts')).toEqual(cands);
    expect(selectRelevantRetryFiles(cands, 'TypeError in pathOrchestrator')).toEqual([cands[1]]);

    const src = Array.from({ length: 120 }, (_, i) => `const r${i + 1} = ${i + 1};`).join('\n');
    const a1 = buildRetryAnchor('test', src, 'FAIL src/__tests__/transient_X.test.ts:115:5', 24000);
    expect(a1).not.toContain('TRUNKERAT RADINTERVALL');
    const a2 = buildRetryAnchor('T'.repeat(3000), 'S'.repeat(3000), 'UNIK_FELLOGG_SLUT', 2000);
    expect(a2).toContain('UNIK_FELLOGG_SLUT');
  });

  it('3. fångar flerradiga exportsignaturer och fäller påhittade brownfield-fält i TS2353/TS2339', () => {
    const sigs = extractNeighborSignatures(process.cwd(), 'path', ['src/features/path/engine/provningsport.ts']);
    expect(sigs).toContain('maxOmvandelseForsok?: number');

    const tf = 'src/__tests__/transient_TCK-082D2.test.ts';
    const ticket = 'Utöka med semantiskGranskare på provningsport.';
    const out = [
      `${tf}(22,10): error TS2353: Object literal may only specify known properties, and 'passede' does not exist in type 'TestKorselResultat'.`,
      `${tf}(45,5): error TS2353: Object literal may only specify known properties, and 'semantiskGranskare' does not exist in type 'ProvningsportOptions'.`,
    ].join('\n');
    const res = filterTestTscDiagnostics(out, tf, ['src/features/path/engine/provningsport.ts'], [], ticket);
    expect(res.hardErrors).toHaveLength(1);
    expect(res.hardErrors[0]).toContain('passede');
    expect(res.advisoryWarnings).toHaveLength(1);
    expect(verifyPostRepairTestTsc(out, tf, ['src/features/path/engine/provningsport.ts'], [], ticket).ok).toBe(false);
  });
});
