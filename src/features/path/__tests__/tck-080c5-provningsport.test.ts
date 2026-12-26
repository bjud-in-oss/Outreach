import { describe, it, expect } from 'vitest';
import { skapaProvningsport, isInvalidFailFirstOutput } from '../engine/provningsport';

describe('transient_TCK-080C5-PROVNINGSPORT', () => {
  it('1a. stanger porten vid trasig syntax inuti it-block och satter executed till false', async () => {
    let executed = false;
    const port = skapaProvningsport({
      testFilVag: 'src/__tests__/fixture_syntax.test.ts',
      testKod: "it('trasig syntax test', () => { const broken = ; });",
      forvantatFel: 'AssertionError: rött test',
      testExekverare: async () => {
        executed = true;
        return { passerade: false, felmeddelande: 'AssertionError: rött test' };
      },
    });

    const resultat = await port({});
    expect(resultat.oppnad).toBe(false);
    expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(resultat.orsak).toContain('Syntaxfel');
    expect(executed).toBe(false);
  });

  it('1b. bevarar ofiltrerad 0-test-sparre och stanger porten utan it-block och minTests', async () => {
    let executed = false;
    const port = skapaProvningsport({
      testFilVag: 'src/__tests__/fixture_no_it.test.ts',
      testKod: 'const a = 1;',
      forvantatFel: 'AssertionError: rött test',
      testExekverare: async () => {
        executed = true;
        return { passerade: false, felmeddelande: 'AssertionError: rött test' };
      },
    });

    const resultat = await port({});
    expect(resultat.oppnad).toBe(false);
    expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(executed).toBe(false);
  });

  it('2. rapporterar fuskfria TS-felkoder (TS2322) utan hårdkodad 2339 och satter executed till false', async () => {
    let executed = false;
    const port = skapaProvningsport({
      testFilVag: 'src/__tests__/fixture_type.test.ts',
      testKod: "import { it } from 'vitest'; it('typ', () => { const n: number = 'abc' as any; });",
      forvantatFel: 'AssertionError: rött test',
      virtualFiles: {},
      allowedMissingModules: ['vitest'],
      testExekverare: async () => {
        executed = true;
        return { passerade: false, felmeddelande: 'AssertionError: rött test' };
      },
    });

    // Skapar kod med verkligt typfel 2322 (assign string to number)
    const portWithRealTypeErr = skapaProvningsport({
      testFilVag: 'src/__tests__/fixture_type.test.ts',
      testKod: "import { it } from 'vitest'; it('typ', () => { const n: number = 'abc'; });",
      forvantatFel: 'AssertionError: rött test',
      virtualFiles: {},
      allowedMissingModules: ['vitest'],
      testExekverare: async () => {
        executed = true;
        return { passerade: false, felmeddelande: 'AssertionError: rött test' };
      },
    });

    const resultat = await portWithRealTypeErr({});
    expect(resultat.oppnad).toBe(false);
    expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(resultat.orsak).toContain('2322');
    expect(resultat.orsak).not.toContain('2339');
    expect(executed).toBe(false);
  });

  it('3. utvarderar lokal importväg stringellt i isInvalidFailFirstOutput och stanger eller oppnar porten', async () => {
    const bareErr = 'Failed to resolve import "okant-paket" from "./src/a.ts"';
    const relErr = 'Failed to resolve import "../engine/ny" from "./src/a.ts"';

    expect(isInvalidFailFirstOutput(bareErr)).toBe(true);
    expect(isInvalidFailFirstOutput(relErr)).toBe(false);

    let executedBare = false;
    const portBare = skapaProvningsport({
      testFilVag: 'src/__tests__/fixture_import.test.ts',
      forvantatFel: 'okant-paket',
      testExekverare: async () => {
        executedBare = true;
        return { passerade: false, felmeddelande: bareErr };
      },
    });

    const resBare = await portBare({});
    expect(resBare.oppnad).toBe(false);
    expect(resBare.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(executedBare).toBe(true);

    let executedRel = false;
    const portRel = skapaProvningsport({
      testFilVag: 'src/__tests__/fixture_import.test.ts',
      forvantatFel: 'engine/ny',
      testExekverare: async () => {
        executedRel = true;
        return { passerade: false, felmeddelande: relErr };
      },
    });

    const resRel = await portRel({});
    expect(resRel.oppnad).toBe(true);
    expect(executedRel).toBe(true);
  });
});
