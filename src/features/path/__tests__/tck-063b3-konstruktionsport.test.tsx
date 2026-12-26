import { describe, it, expect } from 'vitest';
import { filterTypeCheckTargetFiles, skapaKonstruktionsport } from '../engine/konstruktionsport';
import { KonstruktionsportOptions } from '../model/types';

describe('TCK-063B3-KONSTRUKTIONSPORT - Transient Test Suite', () => {

  it('1. Strikt produktions-TS/TSX-filtrering', () => {
    const rawFiles = [
      '/src/features/path/index.ts',
      'src/features/path/engine/konstruktionsport.tsx',
      'public/sw.js',
      'src/features/path/__tests__/fake.test.ts',
      'src/features/foo/legacy.spec.tsx',
      'other/file.jsx',
      'valid.ts'
    ];
    const virtualFiles: Record<string, string> = {};
    rawFiles.forEach(f => { virtualFiles[f] = 'export const x = 1;'; });

    const filtered = filterTypeCheckTargetFiles(virtualFiles);
    
    expect(filtered).toContain('src/features/path/index.ts');
    expect(filtered).toContain('src/features/path/engine/konstruktionsport.tsx');
    expect(filtered).toContain('valid.ts');

    expect(filtered).not.toContain('public/sw.js');
    expect(filtered).not.toContain('src/features/path/__tests__/fake.test.ts');
    expect(filtered).not.toContain('src/features/foo/legacy.spec.tsx');
    expect(filtered).not.toContain('other/file.jsx');

    const jsPortOptions: KonstruktionsportOptions = {
      matris: [],
      inspekterare: async () => ({ existerar: true, antalRader: 10, exporteradIIndex: true }),
      barrelVag: 'index.ts',
      virtualFiles: {
        'src/features/path/invalid.js': 'console.log(window.nonExistentGlobal);'
      },
      targetFiles: ['src/features/path/invalid.js']
    };

    const jsPort = skapaKonstruktionsport(jsPortOptions);
    jsPort({}).then(res => {
      expect(res.oppnad).toBe(true);
    });
  });

  it('2a. Exakta omvandelseKrav och orsak - SCOPE_VIOLATION', async () => {
    const options: KonstruktionsportOptions = {
      matris: [],
      inspekterare: async () => ({ existerar: true, antalRader: 10, exporteradIIndex: true }),
      virtualFiles: {
        'src/features/outside/other.ts': 'export const y = 2;'
      },
      targetFiles: ['src/features/outside/other.ts'],
      isMaint: false,
      allowedFiles: ['src/features/path/index.ts']
    };

    const port = skapaKonstruktionsport(options);
    const res = await port({});

    expect(res.oppnad).toBe(false);
    expect(res.omvandelseKrav).toBe('ÅTGÄRDA_OMFÅNG');
    expect(res.orsak).toContain('SCOPE_VIOLATION');
  });

  it('2b. Exakta omvandelseKrav och orsak - LINE_LIMIT', async () => {
    const longContent = new Array(130).fill('export const line = 1;').join('\n');
    const options: KonstruktionsportOptions = {
      matris: [],
      inspekterare: async () => ({ existerar: true, antalRader: 130, exporteradIIndex: true }),
      virtualFiles: {
        'src/features/path/heavy.tsx': longContent
      },
      targetFiles: ['src/features/path/heavy.tsx']
    };

    const port = skapaKonstruktionsport(options);
    const res = await port({});

    expect(res.oppnad).toBe(false);
    expect(res.omvandelseKrav).toBe('MODULÄR_EXPANSION');
    expect(res.orsak).toContain('LINE_LIMIT');
  });

  it('2c. Exakta omvandelseKrav och orsak - EMPTY_CATCH', async () => {
    const options: KonstruktionsportOptions = {
      matris: [],
      inspekterare: async () => ({ existerar: true, antalRader: 10, exporteradIIndex: true }),
      virtualFiles: {
        'src/features/path/badCatch.ts': 'try { doSomething(); } catch (e) {}'
      },
      targetFiles: ['src/features/path/badCatch.ts']
    };

    const port = skapaKonstruktionsport(options);
    const res = await port({});

    expect(res.oppnad).toBe(false);
    expect(res.omvandelseKrav).toBe('ÅTGÄRDA_KONSTRUKTION');
    expect(res.orsak).toContain('EMPTY_CATCH');
  });

  it('3. Domänscopad typkontroll i RAM även vid underhållsläge', async () => {
    const validTarget = 'src/features/path/valid.ts';
    const brokenResting = 'src/features/path/broken.ts';
    
    // Första fallet: Typfelaktig vilande fil med targetFiles satt till ren målfil och isMaint true -> oppnad true
    const options1: KonstruktionsportOptions = {
      matris: [],
      inspekterare: async () => ({ existerar: true, antalRader: 10, exporteradIIndex: true }),
      virtualFiles: {
        [validTarget]: 'export const ok = 42;',
        [brokenResting]: 'export const bad: number = "string";'
      },
      targetFiles: [validTarget],
      isMaint: true
    };

    const port1 = skapaKonstruktionsport(options1);
    const res1 = await port1({});
    expect(res1.oppnad).toBe(true);

    // Andra fallet: Odeklarerat variabelnamn i målfilen -> oppnad false, ÅTGÄRDA_TYPFEL, TS2304
    const options2: KonstruktionsportOptions = {
      matris: [],
      inspekterare: async () => ({ existerar: true, antalRader: 10, exporteradIIndex: true }),
      virtualFiles: {
        [validTarget]: 'export const val = nonExistentVariable;'
      },
      targetFiles: [validTarget],
      isMaint: true
    };

    const port2 = skapaKonstruktionsport(options2);
    const res2 = await port2({});
    expect(res2.oppnad).toBe(false);
    expect(res2.omvandelseKrav).toBe('ÅTGÄRDA_TYPFEL');
    expect(res2.orsak).toContain('TS2304');
  });

  it('4. Oanvända lokaler och godkänd fullkedja', async () => {
    const targetFile = 'src/features/path/unused.ts';
    
    const options1: KonstruktionsportOptions = {
      matris: [],
      inspekterare: async () => ({ existerar: true, antalRader: 10, exporteradIIndex: true }),
      virtualFiles: {
        [targetFile]: 'function test() { const unusedLocal = 10; return true; }'
      },
      targetFiles: [targetFile],
      checkUnusedLocals: true
    };

    const port1 = skapaKonstruktionsport(options1);
    const res1 = await port1({});
    expect(res1.oppnad).toBe(false);
    expect(res1.omvandelseKrav).toBe('ÅTGÄRDA_TYPFEL');
    expect(res1.orsak).toContain('TS6133');

    const options2: KonstruktionsportOptions = {
      matris: [],
      inspekterare: async () => ({ existerar: true, antalRader: 10, exporteradIIndex: true }),
      virtualFiles: {
        [targetFile]: 'export function test() { const used = 10; return used; }'
      },
      targetFiles: [targetFile],
      checkUnusedLocals: true
    };

    const port2 = skapaKonstruktionsport(options2);
    const res2 = await port2({});
    expect(res2.oppnad).toBe(true);
  });
});
