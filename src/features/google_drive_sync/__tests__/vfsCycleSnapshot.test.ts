import { describe, it, expect } from 'vitest';
import {
  CycleIdSchema,
  CykelDiffOptionsSchema,
  CykelDiffStatusSchema,
  CykelDiffFilSchema,
  CykelDiffResultatSchema,
  createVfsCycleSnapshotStore,
} from '../model/vfsCycleSnapshot';

describe('TCK-083: VfsCycleSnapshot och CykelDiff Mekanisk Acceptans', () => {
  it('Mekanisk Acceptans 1: Isolerad VFS-butik, Zod-scheman och sökvägsnormalisering', () => {
    const store1 = createVfsCycleSnapshotStore({
      './app/demo/a.ts': 'export const a = 1;',
      'app\\demo\\sub\\..\\b.ts': 'export const b = 2;',
    });

    const store2 = createVfsCycleSnapshotStore({
      'app/demo/c.ts': 'export const c = 3;',
    });

    expect(store1.listFiles()).toEqual(['app/demo/a.ts', 'app/demo/b.ts']);
    expect(store2.listFiles()).toEqual(['app/demo/c.ts']);

    store2.setFile('app/demo/d.ts', 'export const d = 4;');
    expect(store1.hasFile('app/demo/d.ts')).toBe(false);
    expect(store2.hasFile('app/demo/d.ts')).toBe(true);

    const all1 = store1.getAllFiles();
    all1['app/demo/x.ts'] = 'tampered';
    expect(store1.hasFile('app/demo/x.ts')).toBe(false);

    expect(() => store1.setFile('../hemlig.txt', 'hack')).toThrow('OGILTIG_VFS_SOKVAG');
    expect(() => store1.setFile('', 'empty')).toThrow('OGILTIG_VFS_SOKVAG');

    expect(CycleIdSchema.parse('cykel-alfa')).toBe('cykel-alfa');
    expect(() => CycleIdSchema.parse('   ')).toThrow();

    const validDiffOpt = CykelDiffOptionsSchema.parse({ excludeTests: true });
    expect(validDiffOpt.excludeTests).toBe(true);

    expect(() => CykelDiffFilSchema.parse({})).toThrow();
    expect(() => CykelDiffResultatSchema.parse({})).toThrow();
  });

  it('Mekanisk Acceptans 2: Cykelbunden snapshot, upprepad rollback och ovillkorligt biljettskydd', () => {
    const store = createVfsCycleSnapshotStore({
      'app/demo/a.ts': 'original a',
      'app/demo/b.ts': 'original b',
      'doc/.TICKETS/TCK-083.md': '# TCK-083 original',
    });

    store.skapaSnapshot('cykel-alfa');
    expect(store.getAktivtCycleId()).toBe('cykel-alfa');

    store.setFile('app/demo/a.ts', 'ändrad a');
    store.deleteFile('app/demo/b.ts');
    store.setFile('app/demo/ny.ts', 'ny fil');
    store.setFile('app/__tests__/transient_demo.test.ts', 'test kod');
    store.setFile('doc/.TICKETS/TCK-083.md', '# TCK-083 uppdaterad');
    store.setFile('doc/.TICKETS/TCK-084A.md', '# TCK-084A ny biljett');

    store.aterstallSnapshot('cykel-alfa');

    expect(store.getFile('app/demo/a.ts')).toBe('original a');
    expect(store.getFile('app/demo/b.ts')).toBe('original b');
    expect(store.hasFile('app/demo/ny.ts')).toBe(false);
    expect(store.hasFile('app/__tests__/transient_demo.test.ts')).toBe(false);

    store.setFile('app/demo/b.ts', 'andra b');
    store.aterstallSnapshot('cykel-alfa');
    expect(store.getFile('app/demo/b.ts')).toBe('original b');
  });

  it('Mekanisk Acceptans 3: Negativt cykel- och sökvägsskydd utan sidomutering', () => {
    const store = createVfsCycleSnapshotStore({
      'app/demo/fixed.ts': 'fixed content',
    });

    const badCycleValue = undefined as unknown as string;
    expect(() => store.aterstallSnapshot(badCycleValue)).toThrow('OGILTIG_CYKEL_ROLLBACK');
    expect(() => store.hamtaCykelDiff('   ')).toThrow('OGILTIG_CYKEL_ROLLBACK');

    expect(store.getFile('app/demo/fixed.ts')).toBe('fixed content');

    store.skapaSnapshot('cykel-alfa');
    store.skapaSnapshot('cykel-beta');

    expect(() => store.aterstallSnapshot('cykel-alfa')).toThrow('OGILTIG_CYKEL_ROLLBACK');
    expect(() => store.hamtaCykelDiff('cykel-alfa')).toThrow('OGILTIG_CYKEL_ROLLBACK');

    expect(store.getFile('app/demo/fixed.ts')).toBe('fixed content');
    expect(() => store.setFile('../hemlig.txt', 'fail')).toThrow('OGILTIG_VFS_SOKVAG');
    expect(() => store.setFile('', 'fail')).toThrow('OGILTIG_VFS_SOKVAG');
  });

  it('Mekanisk Acceptans 4: Deterministisk cykeldiff med triangulerad testfiltrering', () => {
    const store = createVfsCycleSnapshotStore({
      'app/demo/a.ts': 'line 1\nline 2',
      'app/demo/b.ts': 'keep me',
    });

    store.skapaSnapshot('cykel-beta');

    store.setFile('app/demo/a.ts', 'line 1\nmodified line 2');
    store.deleteFile('app/demo/b.ts');
    store.setFile('app/demo/c.ts', 'new c');
    store.setFile('app/__tests__/transient_demo.test.ts', 'test content');
    store.setFile('app/demo/helper.spec.ts', 'spec content');

    const diffAll = store.hamtaCykelDiff('cykel-beta', { excludeTests: false });
    expect(diffAll.andeFiler || diffAll.andradeFiler).toBeDefined();
    expect(diffAll.cycleId).toBe('cykel-beta');

    const filesAll = diffAll.andradeFiler;
    expect(filesAll.map((f) => f.filVag)).toEqual([
      'app/__tests__/transient_demo.test.ts',
      'app/demo/a.ts',
      'app/demo/b.ts',
      'app/demo/c.ts',
      'app/demo/helper.spec.ts',
    ]);

    const diffNoTests = store.hamtaCykelDiff('cykel-beta', { excludeTests: true });
    expect(diffNoTests.andradeFiler.length).toBe(3);
    const paths = diffNoTests.andradeFiler.map((f) => f.filVag);
    expect(paths).toContain('app/demo/a.ts');
    expect(paths).toContain('app/demo/b.ts');
    expect(paths).toContain('app/demo/c.ts');
    expect(paths).not.toContain('app/__tests__/transient_demo.test.ts');
    expect(paths).not.toContain('app/demo/helper.spec.ts');

    const diffSame = store.hamtaCykelDiff('cykel-beta', { excludeTests: true });
    expect(diffSame.andradeFiler.length).toBe(3);

    store.aterstallSnapshot('cykel-beta');
    const diffEmpty = store.hamtaCykelDiff('cykel-beta');
    expect(diffEmpty.andradeFiler).toEqual([]);
    expect(diffEmpty.diffText).toBe('');
  });
});
