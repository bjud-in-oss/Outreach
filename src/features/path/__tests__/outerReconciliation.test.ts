import { describe, it, expect } from 'vitest';
import type { ZodError } from 'zod';
import {
  harBekraftadTestbugg,
  korFemVarforTratt,
  uppdateraStagnationsVakt,
  byggRetryAnkare,
} from '../engine/outerReconciliation';
import type { SessionAdapter, CompiledPrompt } from '../model/types';

describe('TCK-067A - outerReconciliation hermetic tests', () => {
  describe('harBekraftadTestbugg', () => {
    it('returnerar false för text utan relevanta termer', () => {
      expect(harBekraftadTestbugg('Vanligt fel inträffade vid exekvering')).toBe(false);
    });

    it('returnerar true vid direkt bekräftad TESTBUGG', () => {
      expect(harBekraftadTestbugg('Kritisk status: BEKRÄFTAD TESTBUGG upptäckt i testsviten.')).toBe(true);
    });

    it('returnerar true vid TESTBUGG_ATEROPPNA_PROVNINGSPORT', () => {
      expect(harBekraftadTestbugg('Domänfel kräver TESTBUGG_ATEROPPNA_PROVNINGSPORT')).toBe(true);
    });

    it('returnerar false när termen negeras på samma rad', () => {
      expect(harBekraftadTestbugg('Ingen TESTBUGG observerades i körningen.')).toBe(false);
      expect(harBekraftadTestbugg('Det finns inte TESTBUGG i den modulen.')).toBe(false);
      expect(harBekraftadTestbugg('TESTBUGG utesluts från analysen.')).toBe(false);
      expect(harBekraftadTestbugg('TESTBUGG saknas i denna logg.')).toBe(false);
      expect(harBekraftadTestbugg('Varning: inte TESTBUGG_ATEROPPNA_PROVNINGSPORT.')).toBe(false);
    });

    it('hanterar flerradign text korrekt där en rad negeras men en annan bekräftar', () => {
      const flerradig = 'Ingen TESTBUGG i rad 1\nBekräftad TESTBUGG i rad 2';
      expect(harBekraftadTestbugg(flerradig)).toBe(true);
    });

    it('returnerar false när alla rader negeras', () => {
      const allaNegerade = 'Ingen TESTBUGG i rad 1\ninte TESTBUGG i rad 2\nTESTBUGG saknas i rad 3';
      expect(harBekraftadTestbugg(allaNegerade)).toBe(false);
    });
  });

  describe('korFemVarforTratt', () => {
    it('utför två anrop med thinkingLevel HIGH och Zod-validerar session 2', async () => {
      const anropLogg: CompiledPrompt[] = [];
      const mockAdapter: SessionAdapter = {
        skicka: async (prompt: CompiledPrompt) => {
          anropLogg.push(prompt);
          if (anropLogg.length === 1) {
            return {
              svar: 'Hypotes 1: ...\nHypotes 2: ...\nHypotes 3: ...',
              tokensAnvanda: 120,
            };
          } else {
            return {
              svar: JSON.stringify({
                dom: 'TESTBUGG_ATEROPPNA_PROVNINGSPORT',
                hypoteser: ['Hypotes 1', 'Hypotes 2', 'Hypotes 3'],
                falsifieringsFraga: 'Går testet igen utan mocks?',
                rotOrsak: 'Trasig testfixture',
                egentligtFel: 'Felaktig assertion',
                testbuggMotivering: 'Testet förutsatte fel state',
              }),
              tokensAnvanda: 340,
            };
          }
        },
      };

      const resultat = await korFemVarforTratt(mockAdapter, {
        ticketId: 'TCK-067A',
        malDoman: 'path',
        felLogg: 'Timeout 500ms',
        kallkodsFiler: { 'src/features/path/engine/outerReconciliation.ts': '// kod' },
        testKod: '// testkod',
        adrRubriker: ['ADR-013', 'ADR-020'],
      });

      expect(anropLogg).toHaveLength(2);
      expect(anropLogg[0].thinkingLevel).toBe('HIGH');
      expect(anropLogg[1].thinkingLevel).toBe('HIGH');
      expect(anropLogg[1].userPrompt).toContain('Hypotes 1');
      expect(anropLogg[1].userPrompt).toContain('path');
      expect(anropLogg[1].userPrompt).toContain('ADR-013');

      expect(resultat.dom).toBe('TESTBUGG_ATEROPPNA_PROVNINGSPORT');
      expect(resultat.hypoteser).toHaveLength(3);
    });

    it('kastar error vid ogiltig JSON eller schemabrott i Session 2', async () => {
      let anropCount = 0;
      const mockAdapter: SessionAdapter = {
        skicka: async (prompt: CompiledPrompt) => {
          if (anropCount++ === 0) {
            return { svar: 'Hypoteser...' };
          }
          return { svar: 'Ej giltig JSON { { malformed' };
        },
      };

      await expect(
        korFemVarforTratt(mockAdapter, {
          ticketId: 'TCK-067A',
          malDoman: 'path',
          felLogg: 'Crash',
          kallkodsFiler: {},
        })
      ).rejects.toThrow();
    });
  });

  describe('uppdateraStagnationsVakt', () => {
    it('normaliserar ms till Xms och spårar stagnation immutabelt', () => {
      const state0 = { stagnantCount: 0, history: [] };

      // Facit 1: same fel med olika ms (stagnar upp till 3)
      const res1 = uppdateraStagnationsVakt(state0, 'Timeout 10ms');
      expect(res1.normaliseradSignatur).toBe('Timeout Xms');
      expect(res1.stagnantCount).toBe(1);
      expect(res1.stagnant).toBe(false);

      const res2 = uppdateraStagnationsVakt(res1.state, 'Timeout 99ms');
      expect(res2.normaliseradSignatur).toBe('Timeout Xms');
      expect(res2.stagnantCount).toBe(2);
      expect(res2.stagnant).toBe(false);

      const res3 = uppdateraStagnationsVakt(res2.state, 'Timeout 500ms');
      expect(res3.normaliseradSignatur).toBe('Timeout Xms');
      expect(res3.stagnantCount).toBe(3);
      expect(res3.stagnant).toBe(true);

      expect(state0.stagnantCount).toBe(0); // immutabel
    });

    it('Facit 2: olika fel med ms nollställer räknaren till 1', () => {
      const res1 = uppdateraStagnationsVakt({ stagnantCount: 3, stagnant: true, history: [] } as any, 'Timeout 10ms');
      const res2 = uppdateraStagnationsVakt(res1.state, 'Krasch 99ms');
      expect(res2.stagnantCount).toBe(1);
      expect(res2.stagnant).toBe(false);
    });

    it('Facit 3: identiskt fel utan ms tre gånger ger stagnant true', () => {
      let state = { stagnantCount: 0, history: [] };
      state = uppdateraStagnationsVakt(state, 'TypeError: saknas').state;
      state = uppdateraStagnationsVakt(state, 'TypeError: saknas').state;
      const res = uppdateraStagnationsVakt(state, 'TypeError: saknas');
      expect(res.stagnantCount).toBe(3);
      expect(res.stagnant).toBe(true);
    });

    it('behåller högst 3 poster i history', () => {
      let state = { stagnantCount: 0, history: [] };
      state = uppdateraStagnationsVakt(state, 'Fel 1').state;
      state = uppdateraStagnationsVakt(state, 'Fel 2').state;
      state = uppdateraStagnationsVakt(state, 'Fel 3').state;
      state = uppdateraStagnationsVakt(state, 'Fel 4').state;
      expect(state.history.length).toBeLessThanOrEqual(3);
    });
  });

  describe('byggRetryAnkare', () => {
    it('(a) formaterar utan trunkering, utelämnar Ping 1 och behåller Ping 2..4', () => {
      const resultat = byggRetryAnkare({
        testKod: '// test fil',
        andradeMalfiler: {
          'file1.ts': 'export const a = 1;',
          'file2.ts': 'export const b = 2;',
          'file3.ts': 'export const c = 3;',
          'file4.ts': 'export const d = 4;',
        },
        felLogg: 'Fel uppstått',
        egentligtFel: 'Orsakad av...',
        pingPongHistorik: ['Ping 1', 'Ping 2', 'Ping 3', 'Ping 4'],
      });

      expect(resultat).toContain('--- file1.ts ---');
      expect(resultat).toContain('--- file4.ts ---');
      expect(resultat).not.toContain('Ping 1');
      expect(resultat).toContain('Ping 2');
      expect(resultat).toContain('Ping 3');
      expect(resultat).toContain('Ping 4');
      expect(resultat).not.toContain('[TRUNKERAD]');
    });

    it('(b) trunkerar säkert när maxTecken överskrids', () => {
      const resultat = byggRetryAnkare({
        testKod: 'Mycket lång testkod som tar plats...',
        andradeMalfiler: {
          'filA.ts': 'lång fil A...',
          'filB.ts': 'lång fil B...',
          'filC.ts': 'lång fil C...',
          'filD.ts': 'lång fil D...',
        },
        felLogg: 'lång fellogg...',
        maxTecken: 120,
      });

      expect(resultat.length).toBeLessThanOrEqual(120);
      expect(resultat.endsWith('... [TRUNKERAD]')).toBe(true);
    });
  });
});
