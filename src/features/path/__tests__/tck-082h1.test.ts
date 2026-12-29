import { describe, it, expect } from 'vitest';
import {
  harBekraftadTestbugg,
  korFemVarforTratt,
  byggRetryAnkare,
} from '../engine/outerReconciliation';
import type { SessionAdapter, CompiledPrompt } from '../model/types';

describe('TCK-082H1: OuterReconciliation paritetspolering', () => {
  describe('harBekraftadTestbugg', () => {
    it('returnerar sant vid bekräftade testbuggar med rad- och klausulanalys', () => {
      expect(harBekraftadTestbugg('Hypotes 1 och 2 är båda **TESTBUGGAR** i testet.')).toBe(true);
      expect(harBekraftadTestbugg('Ingen kodbugg hittades; roten är en TESTBUGG i testfilen.')).toBe(true);
      expect(harBekraftadTestbugg('Ingen TESTBUGG i rad 1\nBekräftad TESTBUGG i rad 2')).toBe(true);
      expect(harBekraftadTestbugg('Domänfel kräver TESTBUGG_ATEROPPNA_PROVNINGSPORT')).toBe(true);
    });

    it('returnerar falskt vid negerade eller ogiltiga testbuggsträngar', () => {
      expect(harBekraftadTestbugg('Inga TESTBUGGAR hittades i testfilen.')).toBe(false);
      expect(harBekraftadTestbugg('Vi har inte funnit tecken på TESTBUGG, utan systemfel.')).toBe(false);
      expect(harBekraftadTestbugg('TESTBUGGARNA utesluts helt.')).toBe(false);
      expect(harBekraftadTestbugg('Detta är TESTBUGGFALSK i loggen.')).toBe(false);
    });
  });

  describe('korFemVarforTratt', () => {
    it('verifierar diff- och regressionsskydd i session 2 med injicerad adapter', async () => {
      const calls: CompiledPrompt[] = [];
      const adapter: SessionAdapter = {
        skicka: async (prompt: CompiledPrompt) => {
          calls.push(prompt);
          if (prompt.systemPrompt.includes('Svara uteslutande med giltig JSON')) {
            return {
              svar: JSON.stringify({
                dom: 'TESTBUGG_ATEROPPNA_PROVNINGSPORT',
                hypoteser: ['Hypotes 1'],
                falsifieringsFraga: 'Fråga',
                rotOrsak: 'Orsak',
                egentligtFel: 'Fel',
                testbuggMotivering: 'motivering',
              }),
            };
          }
          return { svar: 'Hypotes 1\nHypotes 2\nHypotes 3' };
        },
      };

      const input1 = {
        ticketId: 'TCK-001',
        malDoman: 'path',
        felLogg: 'Krasch i motor',
        kallkodsFiler: {},
        adrRubriker: ['ADR-001'],
        andringsDiff: '+++ radändring',
        regressionsTestKod: 'expect(true).toBe(true);',
      };

      const result1 = await korFemVarforTratt(adapter, input1);
      expect(result1.dom).toBe('KODFEL_FORTSATT');

      const input2 = {
        ticketId: 'TCK-002',
        malDoman: 'wal_logger',
        felLogg: 'VFS misslyckas',
        kallkodsFiler: {},
        adrRubriker: ['ADR-002'],
        andringsDiff: '--- VFS gammal',
      };

      const result2 = await korFemVarforTratt(adapter, input2);
      expect(result2.dom).toBe('TESTBUGG_ATEROPPNA_PROVNINGSPORT');
    });
  });

  describe('byggRetryAnkare', () => {
    it('bevarar reserverad felloggsbudget vid trunkering i fall a och b', () => {
      const långTestKod = 'function testSetup() { const x = 1; const y = 2; return x + y; } testSetup(); // Lång sträng för att överstiga max';
      const långMalfil = 'export function helper(a: number): number { return a * 2; } // Mer kod här för att garantera över 300 tecken';
      const felLogg = 'Fatal VFS error in RAM execution during state synchronization';
      const egentligtFel = 'Memory leak detected in mock driver';

      const resA = byggRetryAnkare({
        testKod: långTestKod,
        andradeMalfiler: { 'src/features/path/engine/dummy.ts': långMalfil },
        felLogg,
        egentligtFel,
        maxTecken: 260,
      });

      expect(resA.length).toBeLessThanOrEqual(260);
      expect(resA.endsWith('... [TRUNKERAD]')).toBe(true);
      expect(resA).toContain('--- FELLOGG ---');
      expect(resA).toContain(felLogg);
      expect(resA).toContain('--- EGENTLIGT FEL ---');
      expect(resA).toContain(egentligtFel);

      const resB = byggRetryAnkare({
        testKod: långTestKod,
        andradeMalfiler: { 'src/features/path/engine/dummy2.ts': långMalfil },
        felLogg,
        maxTecken: 180,
      });

      expect(resB.length).toBeLessThanOrEqual(180);
      expect(resB.endsWith('... [TRUNKERAD]')).toBe(true);
      expect(resB).toContain('--- FELLOGG ---');
      expect(resB).toContain(felLogg);
    });
  });
});
