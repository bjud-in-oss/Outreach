import { describe, it, expect } from 'vitest';
import { 
  omprioriteraBatchQueue, 
  korBevisbaseradGranskning, 
  BevisbaseradGranskningInput,
  SessionAdapter 
} from '..';

describe('TCK-066A Bevisbaserad granskning och papperskorg', () => {
  it('skall tömma papperskorgen och sortera om kön korrekt', () => {
    const papperskorg = [{ id: 'gammal-1' }];
    const queue = [
      { id: 'lag-1', prioritet: 'LAG' },
      { id: 'hog-1', prioritet: 'HOG' },
      { id: 'medel-1', prioritet: 'MEDEL' },
      { id: 'inakt-1', prioritet: 'HOG' }
    ];
    const inaktuellaIds = ['inakt-1'];

    const resultat = omprioriteraBatchQueue(queue, papperskorg, inaktuellaIds);

    expect(resultat.papperskorg.length).toBe(1);
    expect(resultat.papperskorg[0].id).toBe('inakt-1');
    expect(resultat.aktiva.map((item: { id: string }) => item.id)).toEqual(['hog-1', 'medel-1', 'lag-1']);
  });

  it('skall hantera godkänd kod utan brist i ett enda steg', async () => {
    let anropsAntal = 0;
    const adapter: SessionAdapter = {
      skicka: async (prompt) => {
        anropsAntal++;
        expect(prompt.thinkingLevel).toBe('HIGH');
        const promptText = prompt.userPrompt || prompt.systemInstruction || '';
        expect(promptText).toContain('1:');
        
        const svarObjekt = {
          harBrist: false,
          filnamn: 'virtual/clean.ts',
          radnummer: 1,
          bristBeskrivning: undefined,
          kontraktsCitat: undefined
        };
        return { svar: JSON.stringify(svarObjekt) };
      }
    };

    const input: BevisbaseradGranskningInput = {
      ticketId: 'TCK-066A',
      biljettKontrakt: 'Testkontrakt',
      kallkodsFiler: {
        'virtual/clean.ts': 'export const ok = true;'
      }
    };

    const resultat = await korBevisbaseradGranskning(adapter, input);

    expect(anropsAntal).toBe(1);
    expect(resultat.harBrist).toBe(false);
    expect(resultat.steg2Kord).toBe(false);
    expect(resultat.slutligKritik).toBeNull();
  });

  it('skall avvisa falsklarm i steg 2 och sätta harBrist till false', async () => {
    let anropsAntal = 0;
    const adapter: SessionAdapter = {
      skicka: async (prompt) => {
        anropsAntal++;
        expect(prompt.thinkingLevel).toBe('HIGH');
        const promptText = prompt.userPrompt || prompt.systemInstruction || '';
        expect(promptText).toContain('1:');

        if (anropsAntal === 1) {
          const steg1Svar = {
            harBrist: true,
            filnamn: 'virtual/falsealarm.ts',
            radnummer: 1,
            bristBeskrivning: 'Falsk bristflagga',
            kontraktsCitat: 'Något citat'
          };
          return { svar: JSON.stringify(steg1Svar) };
        } else {
          const steg2Svar = {
            bekraftad: false,
            bedomning: 'AVVISAD_FELAKTIG',
            kritikText: 'Falsklarm',
            motivering: 'Godkänd av Gate 3a'
          };
          return { svar: JSON.stringify(steg2Svar) };
        }
      }
    };

    const input: BevisbaseradGranskningInput = {
      ticketId: 'TCK-066A',
      biljettKontrakt: 'Testkontrakt',
      kallkodsFiler: {
        'virtual/falsealarm.ts': 'export const test = 123;'
      },
      adrRubriker: ['ADR-033']
    };

    const resultat = await korBevisbaseradGranskning(adapter, input);

    expect(anropsAntal).toBe(2);
    expect(resultat.harBrist).toBe(false);
    expect(resultat.steg2Kord).toBe(true);
    if (resultat.slutligKritik) {
      expect(resultat.slutligKritik.bedomning).toBe('AVVISAD_FELAKTIG');
    } else {
      throw new Error('slutligKritik borde inte vara null');
    }
  });

  it('skall bekräfta en giltig brist och returnera strikt kontrakt', async () => {
    let anropsAntal = 0;
    const adapter: SessionAdapter = {
      skicka: async (prompt) => {
        anropsAntal++;
        expect(prompt.thinkingLevel).toBe('HIGH');
        const promptText = prompt.userPrompt || prompt.systemInstruction || '';
        expect(promptText).toContain('1:');

        if (anropsAntal === 1) {
          const steg1Svar = {
            harBrist: true,
            filnamn: 'virtual/demo.ts',
            radnummer: 2,
            bristBeskrivning: 'Saknad null-skydd',
            kontraktsCitat: 'Ingen nullhantering'
          };
          return { svar: JSON.stringify(steg1Svar) };
        } else {
          const steg2Svar = {
            bekraftad: true,
            bedomning: 'LITEM_BATCH',
            kritikText: 'Saknad guard',
            motivering: 'Rad 2 saknar null-skydd',
            prioritet: 'HOG',
            filnamn: 'virtual/demo.ts',
            radnummer: 2
          };
          return { svar: JSON.stringify(steg2Svar) };
        }
      }
    };

    const input: BevisbaseradGranskningInput = {
      ticketId: 'TCK-066A',
      biljettKontrakt: 'Testkontrakt',
      kallkodsFiler: {
        'virtual/demo.ts': 'line 1\nlet x = null;\nline 3'
      }
    };

    const resultat = await korBevisbaseradGranskning(adapter, input); // Wait, typo! 'internal' instead of 'input'.

    expect(anropsAntal).toBe(2);
    expect(resultat.harBrist).toBe(true);
    expect(resultat.steg2Kord).toBe(true);
    if (resultat.slutligKritik) {
      expect(resultat.slutligKritik.bedomning).toBe('LITEM_BATCH');
      expect(resultat.slutligKritik.prioritet).toBe('HOG');
    } else {
      throw new Error('slutligKritik borde inte vara null');
    }
    expect(resultat.filnamn).toBe('virtual/demo.ts');
    expect(resultat.radnummer).toBe(2);
  });
});
