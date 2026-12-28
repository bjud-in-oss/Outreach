import { describe, it, expect } from 'vitest';
import { skapaProvningsport } from '../engine/provningsport';
import { PreFailFirstGranskare } from '../engine/preFailFirstReview';

describe('transient_TCK-082D2A-PROVNINGSPORT TDD Suite', () => {
  it('Mekanisk Acceptans 1: Synkron validering och oavvaktad async-vakt i skapaProvningsport', async () => {
    const badOptions = {
      testFilVag: '/virtual/test1.ts',
      testKod: "import { it, expect } from 'vitest'; it('unawaited async assertion', async () => { const promise = Promise.resolve(42); expect(promise).resolves.toBe(42); });",
      forvantatFel: 'AssertionError',
      testExekverare: async () => ({ passerade: false, exitKod: 1, felmeddelande: 'AssertionError' }),
      semantiskGranskare: null,
    };

    expect(() => skapaProvningsport(badOptions as never)).toThrow();
  });

  it('Mekanisk Acceptans 2: Global mutationsvakt i skapaProvningsport', async () => {
    const port = skapaProvningsport({
      testFilVag: '/virtual/test2.ts',
      testKod: "import { it } from 'vitest'; it('global mutation', () => { console.log = (() => {}); });",
      forvantatFel: 'mutation',
      testExekverare: async () => ({ passerade: false, exitKod: 1, felmeddelande: 'global mutation' }),
    });

    const res = await port({});
    expect(res.oppnad).toBe(false);
    expect(res.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(res.orsak).toBeDefined();
  });

  it('Mekanisk Acceptans 3: Semantisk förgranskning i skapaProvningsport', async () => {
    const mockGranskare: PreFailFirstGranskare = async (input) => ({
      godkand: true,
      fynd: [{ kategori: 'URVATTNAD_ASSERTION', radnummer: 3, beskrivning: 'Weak assert' }],
      tsFel: [],
    });

    const port = skapaProvningsport({
      testFilVag: '/virtual/test3.ts',
      testKod: "import { it, expect } from 'vitest';\nit('weak test', () => {\nconst a = 1;\nexpect(a).toBe(1);\n});",
      forvantatFel: 'URVATTNAD_ASSERTION',
      testExekverare: async () => ({ passerade: false, exitKod: 1, felmeddelande: 'Failed' }),
      semantiskGranskare: mockGranskare,
    });

    const res = await port({});
    expect(res.oppnad).toBe(false);
    expect(res.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(res.orsak).toBeDefined();
  });

  it('Mekanisk Acceptans 4: Typkoll före semantik och strikt Fail-First-ordning i skapaProvningsport', async () => {
    const port = skapaProvningsport({
      testFilVag: '/virtual/test4.ts',
      testKod: "import { it } from 'vitest';\nconst x: number = 'not a number';\nit('type error test', () => {\nconst a = x;\n});",
      forvantatFel: 'Type error',
      testExekverare: async () => ({ passerade: false, exitKod: 1, felmeddelande: 'Type error' }),
      virtualFiles: {},
      allowedMissingModules: ['vitest'],
    });

    const res = await port({});
    expect(res.oppnad).toBe(false);
    expect(res.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(res.orsak).toBeDefined();
  });
});
