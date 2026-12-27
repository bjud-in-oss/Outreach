import { describe, it, expect } from 'vitest';
import {
  valideraCykelRollback,
  skapaAdr019DodlagesVakt,
  korPathCykel,
  skapaPathOrkestrerare,
} from '../engine/pathOrchestrator';
import { SessionAdapter, PathRecipe } from '../model/types';
import { OrchestratorConfig } from '../contracts/pathSchema';

describe('skapaAdr019DodlagesVakt', () => {
  it('ger dodlage true direkt vid adr019Avslag utan kodmutering', () => {
    const vakt = skapaAdr019DodlagesVakt();
    const res = vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: false,
      felSignatur: 'Timeout efter 100ms',
    });
    expect(res.dodlage).toBe(true);
  });

  it('ger falskt på första försöket med kodmutering, men sant på andra i rad med samma normaliserade signatur', () => {
    const vakt = skapaAdr019DodlagesVakt();
    const r1 = vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Kollaps vid 50ms',
    });
    expect(r1.dodlage).toBe(false);

    const r2 = vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Kollaps vid 800ms',
    });
    expect(r2.dodlage).toBe(true);
  });

  it('nollställer vid ändrad felsignatur eller adr019Avslag falskt', () => {
    const vakt = skapaAdr019DodlagesVakt();
    vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Fel vid 10ms',
    });

    const r2 = vakt.registreraForsok({
      adr019Avslag: false,
      kodMuterad: true,
      felSignatur: 'Fel vid 10ms',
    });
    expect(r2.dodlage).toBe(false);

    const r3 = vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Fel vid 10ms',
    });
    expect(r3.dodlage).toBe(false);

    vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Fel A vid 10ms',
    });
    const r4 = vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Fel B vid 10ms',
    });
    expect(r4.dodlage).toBe(false);

    const r5 = vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Fel B vid 99ms',
    });
    expect(r5.dodlage).toBe(true);
  });

  it('nollstaller explicitly', () => {
    const vakt = skapaAdr019DodlagesVakt();
    vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Fel 10ms',
    });
    const r1 = vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Fel 50ms',
    });
    expect(r1.dodlage).toBe(true);

    vakt.nollstall();

    const r2 = vakt.registreraForsok({
      adr019Avslag: true,
      kodMuterad: true,
      felSignatur: 'Fel 100ms',
    });
    expect(r2.dodlage).toBe(false);
  });
});

describe('valideraCykelRollback', () => {
  it('godkänner matchande icke-tomt cycleId', () => {
    expect(() => valideraCykelRollback('c123', 'c123')).not.toThrow();
  });

  it('kastar error med OGILTIG_CYKEL_ROLLBACK om aktivtCycleId är tomt', () => {
    expect(() => valideraCykelRollback('', 'c123')).toThrow(/OGILTIG_CYKEL_ROLLBACK/);
  });

  it('kastar error med OGILTIG_CYKEL_ROLLBACK om begartCycleId är tomt', () => {
    expect(() => valideraCykelRollback('c123', '')).toThrow(/OGILTIG_CYKEL_ROLLBACK/);
  });

  it('kastar error med OGILTIG_CYKEL_ROLLBACK om ID matchar ej', () => {
    expect(() => valideraCykelRollback('c123', 'c456')).toThrow(/OGILTIG_CYKEL_ROLLBACK/);
  });
});

describe('korPathCykel', () => {
  const simpleRecipe: PathRecipe = {
    id: 'rec-simple',
    name: 'Simple',
    description: 'Desc',
    nodes: [{ id: 'step-1', name: 'Step 1', type: 'STEP', execute: async () => ({ success: true }) }],
  };

  it('behåller bakåtkompatibilitet med 2 argument', async () => {
    const res = await korPathCykel(simpleRecipe, {});
    expect(res.success).toBe(true);
    expect(res.slutfold).toBe(true);
    expect(res.logg).toContain(`Recept slutfört: ${simpleRecipe.id}`);
  });

  it('respekterar maxYttreOmvandelseForsok och agerar vid TESTBUGG_ATEROPPNA_PROVNINGSPORT max 1 gång', async () => {
    const snapshotCalls: string[] = [];
    const reopenCalls: string[] = [];
    let stepRuns = 0;

    const dynamicRecipe: PathRecipe = {
      id: 'rec-dynamic',
      name: 'Dynamic',
      description: 'Desc',
      nodes: [
        {
          id: 'step-1',
          name: 'Step 1',
          type: 'STEP',
          execute: async () => {
            stepRuns++;
            if (stepRuns === 1) throw new Error('Provningsport misslyckades initialt');
            return { success: true };
          },
        },
      ],
    };

    const mockAdapter: SessionAdapter = {
      skicka: async () => ({
        svar: JSON.stringify({
          dom: 'TESTBUGG_ATEROPPNA_PROVNINGSPORT',
          hypoteser: ['h1'],
          falsifieringsFraga: 'f',
          rotOrsak: 'r',
          egentligtFel: 'e',
          testbuggMotivering: 'testbugg hittad',
        }),
      }),
    };

    const vfsRollback = {
      skapaSnapshot: (id: string) => { snapshotCalls.push(`skapa:${id}`); },
      aterstallSnapshot: (id: string) => { snapshotCalls.push(`aterstall:${id}`); },
    };

    const yttreOmvandelse = {
      adapter: mockAdapter,
      ticketId: 'TCK-123',
      malDoman: 'path',
      hamtaKontext: () => ({ kallkodsFiler: {} }),
      onAteroppnaProvningsport: (cycleId: string, motivering: string) => {
        reopenCalls.push(`${cycleId}:${motivering}`);
      },
    };

    const res = await korPathCykel(dynamicRecipe, {}, {
      cycleId: 'cyc-1',
      maxYttreOmvandelseForsok: 2,
      vfsRollback,
      yttreOmvandelse,
    });

    expect(res.success).toBe(true);
    expect(snapshotCalls).toEqual(['aterstall:cyc-1']);
    expect(reopenCalls.length).toBe(1);
    expect(reopenCalls[0]).toContain('testbugg hittad');
  });

  it('kastar MAX_PROVNINGSPORT_ATEROPPNINGAR vid andra återöppningsförsöket i samma cykel', async () => {
    let callIndex = 0;
    const dynamicRecipe: PathRecipe = {
      id: 'rec-repeated',
      name: 'Repeated',
      description: 'Desc',
      nodes: [
        {
          id: 'step-1',
          name: 'Step 1',
          type: 'STEP',
          execute: async () => {
            callIndex++;
            throw new Error(`Krasch ${callIndex}`);
          },
        },
      ],
    };

    const mockAdapter: SessionAdapter = {
      skicka: async () => ({
        svar: JSON.stringify({
          dom: 'TESTBUGG_ATEROPPNA_PROVNINGSPORT',
          hypoteser: ['h1'],
          falsifieringsFraga: 'f',
          rotOrsak: 'r',
          egentligtFel: 'e',
          testbuggMotivering: 'motivering',
        }),
      }),
    };

    const vfsRollback = {
      skapaSnapshot: () => {},
      aterstallSnapshot: () => {},
    };

    const yttreOmvandelse = {
      adapter: mockAdapter,
      ticketId: 'TCK-123',
      malDoman: 'path',
      hamtaKontext: () => ({ kallkodsFiler: {} }),
      onAteroppnaProvningsport: () => {},
    };

    await expect(
      korPathCykel(dynamicRecipe, {}, {
        cycleId: 'cyc-2',
        maxYttreOmvandelseForsok: 5,
        vfsRollback,
        yttreOmvandelse,
      })
    ).rejects.toThrow(/MAX_PROVNINGSPORT_ATEROPPNINGAR/);
  });
});

describe('skapaPathOrkestrerare', () => {
  const dummyPort = async () => ({ oppnad: true });
  const dummyAdapter: SessionAdapter = { skicka: async () => ({ svar: 'ok' }) };

  it('hanterar MAINT med angra: rullar tillbaka, anropar ej markeraVerified, returnerar kasserad true', async () => {
    let markedVerified = false;
    let reverted = false;

    const config: OrchestratorConfig = {
      receptTyp: 'classic',
      malDoman: 'path',
      uppdrag: 'Underhåll av pathOrchestrator',
      kontextMinne: {},
      ticketId: 'TCK-999',
      uppdragsTyp: 'MAINT',
    };

    const vfsRollback = {
      skapaSnapshot: () => {},
      aterstallSnapshot: () => { reverted = true; },
    };

    const ork = skapaPathOrkestrerare({
      adapter: dummyAdapter,
      portar: { avsikt: dummyPort, provning: dummyPort, konstruktion: dummyPort, besiktning: dummyPort },
      config,
      cycleId: 'cyc-m1',
      vfsRollback,
      onMaintBesiktning: async () => 'angra',
      onMarkeraVerified: async () => { markedVerified = true; },
    });

    const res = await ork.kor();
    expect(reverted).toBe(true);
    expect(markedVerified).toBe(false);
    expect((res as any).kasserad).toBe(true);
    expect(res.success).toBe(false);
    expect(res.slutfold).toBe(false);
  });

  it('hanterar MAINT med godkann: kör besiktning före markeraVerified, returnerar verifierad true success true', async () => {
    let markedVerified = false;
    let besoktBesiktning = false;

    const config: OrchestratorConfig = {
      receptTyp: 'classic',
      malDoman: 'path',
      uppdrag: 'Underhåll av pathOrchestrator',
      kontextMinne: {},
      ticketId: 'TCK-999',
      uppdragsTyp: 'MAINT',
    };

    const ork = skapaPathOrkestrerare({
      adapter: dummyAdapter,
      portar: { avsikt: dummyPort, provning: dummyPort, konstruktion: dummyPort, besiktning: dummyPort },
      config,
      cycleId: 'cyc-m2',
      onMaintBesiktning: async () => { besoktBesiktning = true; return 'godkann'; },
      onMarkeraVerified: async () => { markedVerified = true; },
    });

    const res = await ork.kor();
    expect(besoktBesiktning).toBe(true);
    expect(markedVerified).toBe(true);
    expect((res as any).verifierad).toBe(true);
    expect(res.success).toBe(true);
  });
});
