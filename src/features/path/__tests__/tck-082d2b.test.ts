import { describe, it, expect, beforeEach } from 'vitest';
import { korPathCykel, CykelRollbackPort, YttreOmvandelseOptions } from '../engine/pathOrchestrator';
import { PortNekadError } from '../engine/pathRunner';
import { SessionAdapter, PathRecipe } from '../model/types';

let adapterSkickaCount = 0;
let onAteroppnaProvningsportCount = 0;
let aterstallSnapshotCount = 0;
let lastRollbackCycleId = '';

const mockAdapter: SessionAdapter = {
  skicka: async (prompt) => {
    adapterSkickaCount++;
    return {
      svar: JSON.stringify({
        dom: 'KODFEL_FORTSATT',
        hypoteser: ['h1'],
        falsifieringsFraga: 'f',
        rotOrsak: 'r',
        egentligtFel: 'e'
      }),
      tokensAnvanda: 10
    };
  }
};

const mockRollback: CykelRollbackPort = {
  skapaSnapshot: async (cycleId: string) => {},
  aterstallSnapshot: async (cycleId: string) => {
    aterstallSnapshotCount++;
    lastRollbackCycleId = cycleId;
  }
};

const mockYttreOmvandelse: YttreOmvandelseOptions = {
  adapter: mockAdapter,
  ticketId: 'TCK-082D2B',
  malDoman: 'src/features/path',
  hamtaKontext: () => ({
    kallkodsFiler: {},
    testFilVag: 'src/__tests__/transient_TCK-082D2B.test.ts',
    testKod: 'some test code'
  }),
  onAteroppnaProvningsport: async (cycleId: string, motivering: string) => {
    onAteroppnaProvningsportCount++;
  }
};

beforeEach(() => {
  adapterSkickaCount = 0;
  onAteroppnaProvningsportCount = 0;
  aterstallSnapshotCount = 0;
  lastRollbackCycleId = '';
});

describe('TCK-082D2B terminalt snabbstopp i korPathCykel', () => {
  it('skall utföra terminalt snabbstopp vid AVBRYT och inte anropa rollback eller yttre omvandelse', async () => {
    let attemptCount = 0;
    const recipeAVBRYT: PathRecipe = {
      id: 'recipe-avbryt',
      name: 'Recipe for AVBRYT',
      description: 'Tests immediate abort on AVBRYT',
      nodes: [
        {
          id: 'p1',
          name: 'Port 1 AVBRYT',
          type: 'PORT',
          port: async (kontext) => {
            attemptCount++;
            throw new PortNekadError('Manually aborted', 'AVBRYT');
          }
        }
      ]
    };

    let caughtError: PortNekadError | null = null;
    try {
      await korPathCykel(recipeAVBRYT, {}, {
        cycleId: 'cyc-avbryt',
        maxYttreOmvandelseForsok: 3,
        yttreOmvandelse: mockYttreOmvandelse,
        vfsRollback: mockRollback
      });
    } catch (err: unknown) {
      if (err instanceof PortNekadError) {
        caughtError = err;
      }
    }

    expect(attemptCount).toBe(1);
    expect(caughtError).not.toBeNull();
    if (caughtError) {
      expect(caughtError.omvandelseKrav).toBe('AVBRYT');
    }
    expect(adapterSkickaCount).toBe(0);
    expect(onAteroppnaProvningsportCount).toBe(0);
    expect(aterstallSnapshotCount).toBe(0);
  });

  it('skall utföra terminalt snabbstopp vid OGILTIG_PORT och inte anropa rollback eller yttre omvandelse', async () => {
    let attemptCount = 0;
    const recipeOGILTIG: PathRecipe = {
      id: 'recipe-ogiltig',
      name: 'Recipe for OGILTIG_PORT',
      description: 'Tests immediate abort on OGILTIG_PORT',
      nodes: [
        {
          id: 'p1',
          name: 'Port 1 OGILTIG',
          type: 'PORT',
          port: async (kontext) => {
            attemptCount++;
            throw new PortNekadError('Invalid port detected', 'OGILTIG_PORT');
          }
        }
      ]
    };

    let caughtError: PortNekadError | null = null;
    try {
      await korPathCykel(recipeOGILTIG, {}, {
        cycleId: 'cyc-ogiltig',
        maxYttreOmvandelseForsok: 3,
        yttreOmvandelse: mockYttreOmvandelse,
        vfsRollback: mockRollback
      });
    } catch (err: unknown) {
      if (err instanceof PortNekadError) {
        caughtError = err;
      }
    }

    expect(attemptCount).toBe(1);
    expect(caughtError).not.toBeNull();
    if (caughtError) {
      expect(caughtError.omvandelseKrav).toBe('OGILTIG_PORT');
    }
    expect(adapterSkickaCount).toBe(0);
    expect(onAteroppnaProvningsportCount).toBe(0);
    expect(aterstallSnapshotCount).toBe(0);
  });

  it('skall bevara yttre omvändelse och rollback vid icke-terminalt PortNekadError', async () => {
    let attemptCount = 0;
    const recipeRETRY: PathRecipe = {
      id: 'recipe-retry',
      name: 'Recipe for Retry',
      description: 'Tests retry behavior on non-terminal error',
      nodes: [
        {
          id: 'p1',
          name: 'Port 1 Retry',
          type: 'PORT',
          port: async (kontext) => {
            attemptCount++;
            if (attemptCount === 1) {
              throw new PortNekadError('Syntax error in test', 'ÅTGÄRDA_TESTSYNTAX');
            }
            return { oppnad: true };
          }
        }
      ]
    };

    let resultRETRY: { success: boolean; slutfold: boolean; logg?: string[] } = { success: false, slutfold: false };
    resultRETRY = await korPathCykel(recipeRETRY, {}, {
      cycleId: 'cyc-retry',
      maxYttreOmvandelseForsok: 3,
      yttreOmvandelse: mockYttreOmvandelse,
      vfsRollback: mockRollback
    });

    expect(attemptCount).toBe(2);
    expect(resultRETRY.success).toBe(true);
    expect(resultRETRY.slutfold).toBe(true);
    expect(adapterSkickaCount).toBeGreaterThanOrEqual(1);
    expect(aterstallSnapshotCount).toBe(1);
    expect(lastRollbackCycleId).toBe('cyc-retry');
  });
});
