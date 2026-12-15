import { describe, it, expect } from 'vitest';
import { skapaAvsiktsport } from '../engine/avsiktsport';
import { knackaPaPorten } from '../engine/avsiktsport'; 
// Note: knackaPaPorten needs to be accessible, let's check exports in path/index.ts or import from engine directly if valid.
// Actually, knackaPaPorten is in engine/avsiktsport.ts or imported from engine/pathRunner.ts? Let's check imports.
// Ah, the ticket says "och knackaPaPorten kastar PortNekadError". Let's import PortNekadError and knackaPaPorten if needed, or just invoke the port directly to see result.
import { PortNekadError } from '../model/types';
import { Port } from '../model/types';

describe('TCK-069D-AVSIKTSPORT - Avsiktsporten', () => {
  it('skall neka tomt svar (Enter) och kräva SAMRÅD', async () => {
    const port = skapaAvsiktsport({
      prompter: async () => '',
      beskrivning: 'Bekräfta'
    });

    const resultat = await port({});
    
    expect(resultat.oppnad).toBe(false);
    expect(resultat.omvandelseKrav).toBe('SAMRÅD');
    if (!resultat.oppnad) {
      expect(resultat.orsak).toContain('Tomt svar');
    }
  });

  it('skall godkänna uttryckligt ja', async () => {
    const port = skapaAvsiktsport({
      prompter: async () => 'ja',
      beskrivning: 'Bekräfta'
    });

    const resultat = await port({});
    
    expect(resultat.oppnad).toBe(true);
  });
});
