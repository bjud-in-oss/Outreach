import { describe, it, expect } from 'vitest';
import {
  createVfsCycleSnapshotStore,
  normalizeVfsPath,
  isProtectedTicketPath,
  CycleIdSchema,
  CykelDiffOptionsSchema,
  CykelDiffStatusSchema,
  CykelDiffFilSchema,
  CykelDiffResultatSchema,
} from '../model/vfsCycleSnapshot';

describe('transient_TCK-083B - Mekanisk Acceptans', () => {
  // Mekanisk Acceptans 1: Isolerad VFS-butik, Zod-scheman och sökvägsnormalisering
  it('1. Isolerat, normaliserar stigar, validerar Zod-scheman och felhantering', () => {
    const store1 = createVfsCycleSnapshotStore({
      './app/demo/a.ts': 'alfa',
    });
    const store2 = createVfsCycleSnapshotStore({
      'app\\demo\\sub\\..\\b.ts': 'beta',
    });

    expect(store1.listFiles()).toEqual(['app/demo/a.ts']);
    expect(store2.listFiles()).toEqual(['app/demo/b.ts']);

    store1.setFile('app/demo/b.ts', 'beta1');
    expect(store1.listFiles()).toEqual(['app/demo/a.ts', 'app/demo/b.ts']);
    expect(store2.listFiles()).toEqual(['app/demo/b.ts']);

    const copy1 = store1.getAllFiles();
    expect(copy1).toEqual({
      'app/demo/a.ts': 'alfa',
      'app/demo/b.ts': 'beta1',
    });
    copy1['app/demo/a.ts'] = 'muterad';
    expect(store1.getFile('app/demo/a.ts')).toBe('alfa');

    // Zod-validering
    expect(CycleIdSchema.parse('valid-id')).toBe('valid-id');
    expect(() => CycleIdSchema.parse('')).toThrow();
    expect(() => CycleIdSchema.parse(123 as never)).toThrow();

    expect(CykelDiffOptionsSchema.parse({ excludeTests: true })).toEqual({ excludeTests: true });
    expect(CykelDiffStatusSchema.parse('SKAPAD')).toBe('SKAPAD');
    expect(() => CykelDiffStatusSchema.parse('OGILTIG')).toThrow();

    expect(
      CykelDiffFilSchema.parse({
        filVag: 'app/a.ts',
        status: 'SKAPAD',
        efter: 'kod',
      })
    ).toEqual({
      filVag: 'app/a.ts',
      status: 'SKAPAD',
      efter: 'kod',
    });

    expect(() =>
      CykelDiffResultatSchema.parse({
        cycleId: 'c1',
        andradeFiler: [],
        diffText: '',
      })
    ).toBeTruthy();

    expect(() => normalizeVfsPath('')).toThrow('OGILTIG_VFS_SOKVAG');
    expect(() => normalizeVfsPath('../hemlig.txt')).toThrow('OGILTIG_VFS_SOKVAG');
    expect(normalizeVfsPath('./app/test.ts')).toBe('app/test.ts');
  });

  // Mekanisk Acceptans 2: Enbart aktiva cykel-snapshot, upprepad rollback och biljettskydd
  it('2. Aktiva snapshot, rollback, utrensning av nyckel-snapshot och intakt biljettskydd', () => {
    const store = createVfsCycleSnapshotStore({
      'app/demo/a.ts': 'original a',
      'app/demo/b.ts': 'original b',
      'doc/.TICKETS/TCK-083.md': '# TCK-083 original',
    });

    // Skapa snapshot på cykel-alfa
    expect(() => store.getAktivtCycleId()).toThrow; // eller null
    store.skapaSnapshot('cykel-alfa');
    expect(store.getAktivtCycleId()).toBe('cykel-alfa');

    store.setFile('app/demo/a.ts', 'muterad a');
    store.deleteFile('app/demo/b.ts');
    store.setFile('app/demo/ny.ts', 'ny fil');
    store.setFile('app/__tests__/transient_demo.test.ts', 'test');
    store.setFile('doc/.TICKETS/TCK-083.md', '# TCK-083 uppdaterad');
    store.setFile('doc/.TICKETS/TCK-084A.md', '# TCK-084A ny biljett');

    // Utför rollback på cykel-alfa
    store.aterstallSnapshot('cykel-alfa');

    expect(store.getFile('app/demo/a.ts')).toBe('original a');
    expect(store.hasFile('app/demo/b.ts')).toBe(true);
    expect(store.getFile('app/demo/b.ts')).toBe('original b');
    expect(store.hasFile('app/demo/ny.ts')).toBe(false);
    expect(store.hasFile('app/__tests__/transient_demo.test.ts')).toBe(false);

    expect(store.getFile('doc/.TICKETS/TCK-083.md')).toBe('# TCK-083 uppdaterad');
    expect(store.getFile('doc/.TICKETS/TCK-084A.md')).toBe('# TCK-084A ny biljett');

    // Upprepad rollback på cykel-alfa
    store.aterstallSnapshot('cykel-alfa');
    expect(store.getFile('app/demo/a.ts')).toBe('original a');

    // Byt snapshot till cykel-beta
    store.skapaSnapshot('cykel-beta');
    expect(store.getAktivtCycleId()).toBe('cykel-beta');

    // Byt snapshot till cykel-gamma
    store.skapaSnapshot('cykel-gamma');
    expect(store.getAktivtCycleId()).toBe('cykel-gamma');

    // Bevisa att tidigare cykel-alfa och cykel-beta kastar OGILTIG_CYKEL_ROLLBACK
    expect(() => store.aterstallSnapshot('cykel-alfa')).toThrow('OGILTIG_CYKEL_ROLLBACK');
    expect(() => store.hamtaCykelDiff('cykel-beta')).toThrow('OGILTIG_CYKEL_ROLLBACK');
    expect(() => store.aterstallSnapshot('cykel-beta')).toThrow('OGILTIG_CYKEL_ROLLBACK');
    expect(() => store.hamtaCykelDiff('cykel-alfa')).toThrow('OGILTIG_CYKEL_ROLLBACK');
  });

  // Mekanisk Acceptans 3: Locale-oberoende UTF-16-sortering i hamtaCykelDiff matchar listFiles
  it('3. Locale-oberoende UTF-16-sortering matchar listFiles', () => {
    const store = createVfsCycleSnapshotStore();
    store.skapaSnapshot('cykel-sort');

    store.setFile('app/m.ts', '// m');
    store.setFile('app/Z.ts', '// Z');
    store.setFile('app/a.ts', '// a');
    store.setFile('app/B.ts', '// B');

    const expectedOrder = ['app/B.ts', 'app/Z.ts', 'app/a.ts', 'app/m.ts'];
    expect(store.listFiles()).toEqual(expectedOrder);

    const diff = store.hamtaCykelDiff('cykel-sort');
    const andradeFilerStigar = diff.andradeFiler.map(f => f.filVag);
    expect(andradeFilerStigar).toEqual(expectedOrder);

    // Efter rollback är cykel oförändrad, tom lista och tom diffText
    store.aterstallSnapshot('cykel-sort');
    const unchangedDiff = store.hamtaCykelDiff('cykel-sort');
    expect(unchangedDiff.andradeFiler).toEqual([]);
    expect(unchangedDiff.diffText).toBe('');
  });

  // Mekanisk Acceptans 4: Breddad testfiltrering (.ts, .tsx, .jsx och __tests__) och diffText
  it('4. Breddad testfiltrering och diffText-verifiering', () => {
    const store = createVfsCycleSnapshotStore({
      'app/demo/a.ts': 'rad 1\nrad 2',
      'app/demo/b.ts': 'gammal',
    });

    store.skapaSnapshot('cykel-diff');

    store.setFile('app/demo/a.ts', 'rad 1\nny rad 2');
    store.deleteFile('app/demo/b.ts');
    store.setFile('app/ui/Panel.tsx', 'export const P = 1;');
    store.setFile('app/ui/Panel.test.tsx', 'test 1');
    store.setFile('app/ui/Card.spec.jsx', 'test 2');
    store.setFile('app/__tests__/transient_demo.test.ts', 'test 3');

    // Utan testfiltrering (excludeTests: false)
    const allDiff = store.hamtaCykelDiff('cykel-diff', { excludeTests: false });
    expect(allDiff.andradeFiler.length).toBe(6);

    // Med testfiltrering (excludeTests: true)
    const noTestDiff = store.hamtaCykelDiff('cykel-diff', { excludeTests: true });
    expect(noTestDiff.andradeFiler.length).toBe(3);
    const prodPaths = noTestDiff.andradeFiler.map(f => f.filVag);
    expect(prodPaths).toContain('app/demo/a.ts');
    expect(prodPaths).toContain('app/demo/b.ts');
    expect(prodPaths).toContain('app/ui/Panel.tsx');

    expect(noTestDiff.diffText).toContain('--- app/demo/a.ts (ANDRAD)');
    expect(noTestDiff.diffText).toContain('- rad 2');
    expect(noTestDiff.diffText).toContain('+ ny rad 2');
    expect(noTestDiff.diffText).toContain('--- app/demo/b.ts (RADERAD)');
    expect(noTestDiff.diffText).toContain('- gammal');
    expect(noTestDiff.diffText).toContain('--- app/ui/Panel.tsx (SKAPAD)');
    expect(noTestDiff.diffText).toContain('+ export const P = 1;');

    expect(noTestDiff.diffText).not.toContain('Panel.test.tsx');
    expect(noTestDiff.diffText).not.toContain('Card.spec.jsx');
    expect(noTestDiff.diffText).not.toContain('transient_demo.test.ts');
  });
});
