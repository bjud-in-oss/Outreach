import { describe, it, expect } from 'vitest';
import { skapaProvningsport, isInvalidFailFirstOutput } from '../engine/provningsport';

describe('transient_TCK-080C4-PROVNINGSPORT', () => {
  it('1. stoppar trasig syntax inuti it-block och markerar omvandelseKrav', async () => {
    let executed = false;
    const port = skapaProvningsport({
      testFilVag: '/src/__tests__/trasig-syntax.test.ts',
      testKod: "it('trasig syntax block', () => { const broken = ; });",
      forvantatFel: 'AssertionError',
      testExekverare: async () => {
        executed = true;
        return {
          passerade: false,
          exitKod: 1,
          felmeddelande: 'Syntax failed inside block',
        };
      },
    });

    const resultat = await port({});
    expect(resultat.oppnad).toBe(false);
    expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(resultat.orsak).toContain('Syntaxfel');
    expect(executed).toBe(false);
  });

  it('2. rapporterar fuskfria TS2322 utan havdad 2339 och markerar omvandelseKrav', async () => {
    let executed = false;
    const port = skapaProvningsport({
      testFilVag: '/src/__tests__/typfel-test.test.ts',
      testKod: "import { it } from 'vitest'; it('typ', () => { const n: number = 'abc'; });",
      forvantatFel: 'AssertionError',
      virtualFiles: {
        '/src/__tests__/typfel-test.test.ts':
          "import { it } from 'vitest'; it('typ', () => { const n: number = 'abc'; });",
      },
      allowedMissingModules: ['vitest'],
      testExekverare: async () => {
        executed = true;
        return {
          passerade: false,
          exitKod: 1,
          felmeddelande: 'Type error TS2322',
        };
      },
    });

    const resultat = await port({});
    expect(resultat.oppnad).toBe(false);
    expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(resultat.orsak).toContain('2322');
    expect(resultat.orsak).not.toContain('2339');
    expect(executed).toBe(false);
  });

  it('3. strikt extraherar importerad moduls vag och ignorerar fran-sokvag i felrad', async () => {
    const outputBare = 'Failed to resolve import "okant-paket" from "./src/a.ts"';
    const outputRelative = 'Failed to resolve import "../engine/ny" from "./src/a.ts"';

    expect(isInvalidFailFirstOutput(outputBare)).toBe(true);
    expect(isInvalidFailFirstOutput(outputRelative)).toBe(false);

    let executedBare = false;
    const portBare = skapaProvningsport({
      testFilVag: '/src/__tests__/import-fel.test.ts',
      testKod: 'import { foo } from "okant-paket";',
      forvantatFel: 'okant-paket',
      testExekverare: async () => {
        executedBare = true;
        return {
          passerade: false,
          exitKod: 1,
          felmeddelande: outputBare,
        };
      },
    });

    const resultatBare = await portBare({});
    expect(resultatBare.oppnad).toBe(false);
    expect(resultatBare.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(executedBare).toBe(true);

    let executedRel = false;
    const portRel = skapaProvningsport({
      testFilVag: '/src/__tests__/import-rel.test.ts',
      testKod: 'import { foo } from "../engine/ny";',
      forvantatFel: 'engine/ny',
      testExekverare: async () => {
        executedRel = true;
        return {
          passerade: false,
          exitKod: 1,
          felmeddelande: outputRelative,
        };
      },
    });

    const resultatRel = await portRel({});
    expect(resultatRel.oppnad).toBe(true);
    expect(executedRel).toBe(true);
  });
});
