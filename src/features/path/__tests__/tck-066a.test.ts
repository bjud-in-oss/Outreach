import { describe, test, expect } from 'vitest';
import { SessionAdapter, CompiledPrompt } from '../model/types';
import { 
  omprioriteraBatchQueue, 
  korBevisbaseradGranskning, 
  BevisbaseradGranskningInput 
} from '../engine/metaReflection';

interface TestBatchItem {
  id: string;
  prioritet: 'HOG' | 'MEDEL' | 'LAG';
}

interface MockResponsePayload {
  svar: string;
  tokensAnvanda?: number;
}

class TestSessionAdapter implements SessionAdapter {
  private responses: MockResponsePayload[];
  private callIndex = 0;
  public capturedPrompts: CompiledPrompt[] = [];

  constructor(responses: MockResponsePayload[]) {
    this.responses = responses;
  }

  async skicka(prompt: CompiledPrompt): Promise<MockResponsePayload> {
    this.capturedPrompts.push(prompt);
    if (this.callIndex >= this.responses.length) {
      throw new Error(`Unexpected adapter call #${this.callIndex + 1}. No response configured.`);
    }
    const response = this.responses[this.callIndex];
    this.callIndex++;
    return response;
  }

  public getCallCount(): number {
    return this.callIndex;
  }
}

describe('TCK-066A: Tömd papperskorg och 2-stegs bevisbaserad granskning', () => {

  test('Mekanisk Acceptans 1: Tömd papperskorg och sortering', () => {
    const gammalItem: TestBatchItem = { id: 'gammal-1', prioritet: 'LAG' };
    const hogItem: TestBatchItem = { id: 'hog-1', prioritet: 'HOG' };
    const medelItem: TestBatchItem = { id: 'medel-1', prioritet: 'MEDEL' };
    const lagItem: TestBatchItem = { id: 'lag-1', prioritet: 'LAG' };
    const inaktItem: TestBatchItem = { id: 'inakt-1', prioritet: 'HOG' };

    const queue: TestBatchItem[] = [lagItem, hogItem, medelItem, inaktItem];
    const papperskorg: TestBatchItem[] = [gammalItem];
    const inaktuellaIds: string[] = ['inakt-1'];

    const resultat = omprioriteraBatchQueue(queue, papperskorg, inaktuellaIds);

    expect(resultat.papperskorg.length).toBe(1);
    expect(resultat.papperskorg[0].id).toBe('inakt-1');
    expect(resultat.aktiva.length).toBe(3);
    expect(resultat.aktiva[0].id).toBe('hog-1');
    expect(resultat.aktiva[1].id).toBe('medel-1');
    expect(resultat.aktiva[2].id).toBe('lag-1');
  });

  test('Mekanisk Acceptans 2: Ren godkänd kod och falsklarm i 2 steg', async () => {
    const adapterA = new TestSessionAdapter([
      {
        svar: JSON.stringify({ harBrist: false })
      }
    ]);

    const inputA: BevisbaseradGranskningInput = {
      ticketId: 'TCK-066A',
      biljettKontrakt: 'Testar ren kod',
      källkodsFiler: {
        'clean.ts': 'export const x = 1;'
      }
    };

    const resultatA = await korBevisbaseradGranskning(adapterA, inputA);

    expect(adapterA.getCallCount()).toBe(1);
    expect(resultatA.harBrist).toBe(false);
    expect(resultatA.steg2Kord).toBe(0); // eller false enligt spec
    expect(resultatA.slutligKritik).toBeNull();
    if (adapterA.capturedPrompts[0]) {
      expect(adapterA.capturedPrompts[0].thinkingLevel).toBe('HIGH');
    }

    const steg1FalskBristResponse = {
      harBrist: true,
      filnamn: 'falsk.ts',
      radnummer: 1,
      bristBeskrivning: 'Påstådd brist',
      kontraktsCitat: 'Något citat'
    };

    const steg2AvvisadResponse = {
      bekraftad: false,
      bedomning: 'AVVISAD_FELAKTIG',
      kritikText: 'Falsklarm',
      motivering: 'Godkänd av Gate 3a',
      filnamn: 'falsk.ts',
      radnummer: 1
    };

    const adapterB = new TestSessionAdapter([
      { svar: JSON.stringify(steg1FalskBristResponse) },
      { svar: `\`\`\`json\n${JSON.stringify(steg2AvvisadResponse)}\n\`\`\`` }
    ]);

    const inputB: BevisbaseradGranskningInput = {
      ticketId: 'TCK-066A',
      biljettKontrakt: 'Testar falsklarm',
      källkodsFiler: {
        'falsk.ts': 'export const y = 2;'
      },
      adrRubriker: ['ADR-033']
    };

    const resultatB = await korBevisbaseradGranskning(adapterB, inputB);

    expect(adapterB.getCallCount()).toBe(2);
    expect(resultatB.harBrist).toBe(false);
    expect(resultatB.steg2Kord).toBe(true);
    expect(resultatB.slutligKritik).not.toBeNull();
    if (resultatB.slutligKritik) {
      expect(resultatB.slutligKritik.bedomning).toBe('AVVISAD_FELAKTIG');
      expect(resultatB.slutligKritik.kritikText).toBe('Falsklarm');
      expect(resultatB.slutligKritik.motivering).toBe('Godkänd av Gate 3a');
    }
  });

  test('Mekanisk Acceptans 3: Bekräftad brist med strikt kontrakt', async () => {
    const steg1BristResponse = {
      harBrist: true,
      filnamn: 'virtual/demo.ts',
      radnummer: 2,
      bristBeskrivning: 'Saknad guard',
      kontraktsCitat: 'Null-skydd krävs'
    };

    const steg2BekraftadResponse = {
      bekraftad: true,
      bedomning: 'LITEM_BATCH',
      kritikText: 'Saknad guard',
      motivering: 'Rad 2 saknar null-skydd',
      prioritet: 'HOG',
      filnamn: 'virtual/demo.ts',
      radnummer: 2
    };

    const adapter = new TestSessionAdapter([
      { svar: JSON.stringify(steg1BristResponse) },
      { svar: JSON.stringify(steg2BekraftadResponse) }
    ]);

    const input: BevisbaseradGranskningInput = {
      ticketId: 'TCK-066A',
      biljettKontrakt: 'Testar bekräftad brist',
      källkodsFiler: {
        'virtual/demo.ts': 'line1\nline2\nline3'
      },
      testKod: 'testLine1\ntestLine2'
    };

    const resultat = await korBevisbaseradGranskning(adapter, input);

    expect(adapter.getCallCount()).toBe(2);
    expect(resultat.harBrist).toBe(true);
    expect(resultat.steg2Kord).toBe(true);
    expect(resultat.filnamn).toBe('virtual/demo.ts');
    expect(resultat.radnummer).toBe(2);
    expect(resultat.slutligKritik).not.toBeNull();
    if (resultat.slutligKritik) {
      expect(resultat.slutligKritik.bedomning).toBe('LITEM_BATCH');
      expect(resultat.slutligKritik.kritikText).toBe('Saknad guard');
      expect(resultat.slutligKritik.motivering).toBe('Rad 2 saknar null-skydd');
      expect(resultat.slutligKritik.prioritet).toBe('HOG');
    }
  });

});
