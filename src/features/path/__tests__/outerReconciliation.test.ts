import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import type { SessionAdapter, CompiledPrompt } from '../model/types';
import {
  harBekraftadTestbugg,
  korFemVarforTratt,
  uppdateraStagnationsVakt,
  byggRetryAnkare,
  ReconciliationVerdictSchema,
  FiveWhyResultSchema,
  FiveWhyInput,
  StagnationState
} from '../engine/outerReconciliation';

describe('TCK-067A outerReconciliation.ts hermetiskt enhetstest', () => {
  describe('harBekraftadTestbugg', () => {
    it('ska returnera true vid bekräftad TESTBUGG eller TESTBUGG_ATEROPPNA_PROVNINGSPORT', () => {
      expect(harBekraftadTestbugg('Det finns en TESTBUGG i systemet')).toBe(true);
      expect(harBekraftadTestbugg('Status: TESTBUGG_ATEROPPNA_PROVNINGSPORT')).toBe(true);
    });

    it('ska returnera false vid negerade påståenden', () => {
      expect(harBekraftadTestbugg('Ingen TESTBUGG hittades')).toBe(false);
      expect(harBekraftadTestbugg('inte TESTBUGG i denna modul')).toBe(false);
      expect(harBekraftadTestbugg('TESTBUGG utesluts från felanalysen')).toBe(false);
      expect(harBekraftadTestbugg('Misstänkt TESTBUGG saknas')).toBe(false);
    });
  });

  describe('korFemVarforTratt', () => {
    it('ska göra exakt två anrop till adapter.skicka med thinkingLevel HIGH och returnera validerat resultat', async () => {
      const calls: { prompt: CompiledPrompt }[] = [];
      const manualAdapter: SessionAdapter = {
        async skicka(prompt: CompiledPrompt) {
          calls.push({ prompt });
          if (calls.length === 1) {
            return {
              svar: JSON.stringify({
                steg: 1,
                hypoteser: ['H1', 'H2', 'H3']
              })
            };
          } else {
            const validResult = {
              dom: 'TESTBUGG_ATEROPPNA_PROVNINGSPORT' as const,
              hypoteser: ['Hypotes 1', 'Hypotes 2', 'Hypotes 3'],
              falsifieringsFraga: 'Kan vi motbevisa hypotes 1?',
              rotOrsak: 'Felaktig assertion i testet',
              egentligtFel: 'Testet förväntar sig felaktigt värde',
              testbuggMotivering: 'Hårdkodat förväntat värde stämmer ej'
            };
            return { svar: JSON.stringify(validResult) };
          }
        }
      };

      const input: FiveWhyInput = {
        ticketId: 'TCK-067A',
        malDoman: 'path',
        felLogg: 'Testet misslyckades med felaktigt värde 12ms',
        kallkodsFiler: {
          'src/features/path/engine/pathOrchestrator.ts': 'export const dummy = 1;'
        },
        testFilVag: 'src/__tests__/transient_TCK-067A.test.ts',
        testKod: 'describe("test", () => {});',
        adrRubriker: ['ADR-013', 'ADR-020']
      };

      const result = await korFemVarforTratt(manualAdapter, input);

      expect(calls.length).toBe(2);
      expect(calls[0].prompt.thinkingLevel).toBe('HIGH');
      expect(calls[1].prompt.thinkingLevel).toBe('HIGH');
      expect(result.dom).toBe('TESTBUGG_ATEROPPNA_PROVNINGSPORT');
      expect(FiveWhyResultSchema.safeParse(result).success).toBe(true);
    });

    it('ska kasta ett Error om session 2 returnerar ogiltig JSON', async () => {
      const calls: { prompt: CompiledPrompt }[] = [];
      const manualAdapter: SessionAdapter = {
        async skicka(prompt: CompiledPrompt) {
          calls.push({ prompt });
          if (calls.length === 1) {
            return { svar: 'Ok' };
          }
          return { svar: 'Ogiltig JSON sträng' };
        }
      };

      const input: FiveWhyInput = {
        ticketId: 'TCK-067A',
        malDoman: 'path',
        felLogg: 'Något fel',
        kallkodsFiler: {}
      };

      await expect(korFemVarforTratt(manualAdapter, input)).rejects.toThrow();
    });
  });

  describe('uppdateraStagnationsVakt', () => {
    it('ska normalisera millisekunder och behålla max 3 poster utan att mutera inkommande tillstånd', () => {
      const initialState: StagnationState = {
        lastErrorSig: 'Error vid 10ms',
        stagnantCount: 1,
        history: [' gammal 1']
      };

      const res1 = uppdateraStagnationsVakt(initialState, 'Krasch efter 99ms');
      expect(res1.normaliseradSignatur).toContain('Xms');
      expect(res1.state.stagnantCount).toBe(2);
      expect(res1.state.history.length).toBe(2);
      expect(initialState.stagnantCount).toBe(1);

      const res2 = uppdateraStagnationsVakt(res1.state, 'Timeout vid 500ms');
      expect(res2.state.stagnantCount).toBe(3);
      expect(res2.stagnant).toBe(true);
      expect(res2.state.history.length).toBe(3);

      const res3 = uppdateraStagnationsVakt(res2.state, 'Helt annan feltyp');
      expect(res3.state.stagnantCount).toBe(1);
      expect(res3.stagnant).toBe(false);
    });
  });

  describe('byggRetryAnkare', () => {
    it('ska formatera målfiler med rubriker, ta högst 3 poster ur pingPongHistorik och trunkera inom maxTecken', () => {
      const params = {
        testKod: 'describe("ankare", () => {});',
        andradeMalfiler: {
          'src/features/path/engine/outerReconciliation.ts': 'export const test = 1;'
        },
        felLogg: 'Ett kritiskt fel inträffade',
        egentligtFel: 'Faktiska felet',
        pingPongHistorik: ['Ping 1', 'Pong 1', 'Ping 2', 'Pong 2'],
        maxTecken: 120
      };

      const resultat = byggRetryAnkare(params);
      expect(resultat).toContain('--- src/features/path/engine/outerReconciliation.ts ---');
      expect(resultat.length).toBeLessThanOrEqual(120);
      expect(resultat).toMatch(/\.\.\. \[TRUNKERAD\]$/);
    });
  });
});
