import { expect, it, describe } from 'vitest';
import {
  byggForgranskningsAnkare,
  findGlobalMutationLines,
  findUnawaitedAsyncAssertionLines,
  korSemantiskTestGranskning,
} from '../engine/preFailFirstReview';
import type { SessionAdapter, CompiledPrompt } from '../model/types';

describe('TCK-082D1B Mekanisk Acceptans', () => {
  it('skall utföra generisk maskering, visa basnamn och filinnehåll samt trunkera kontrakt', () => {
    const kontrakt = `Rubrik: TCK Test
Målfiler: src/features/foo/bar.ts och src/features/other/target.ts
Testar generisk maskering.`;
    const testKod = 'describe("test", () => {\n  expect(true).toBe(true);\n});';
    const befintligaMalfiler = {
      'src/features/foo/bar.ts': 'export const bar = 123;',
      'src/features/other/target.ts': 'export function target() {}',
    };

    const resultat = byggForgranskningsAnkare({
      biljettKontrakt: kontrakt,
      testFilVag: 'virtual.test.ts',
      testKod,
      befintligaMalfiler,
      maxKontraktTecken: 100,
    });

    expect(resultat).includes('SKRIVSKYDDAD REFERENS');
    expect(resultat).not.includes('src/features/foo/bar.ts');
    expect(resultat).not.includes('src/features/other/target.ts');
    expect(resultat).includes('bar.ts');
    expect(resultat).includes('export const bar = 123;');
    expect(resultat).includes('target.ts');
    expect(resultat).includes('export function target() {}');
    expect(resultat).includes('BEFINTLIGA MÅLFILER (SKRIVSKYDDAD REFERENS)');
    expect(resultat).includes('1. describe("test", () => {');
    expect(resultat).includes('... [KONTRAKT TRUNKERAT VID MAXGRÄNS]');
  });

  it('skall hitta utökade AST-gränsfall för globala mutationer och filtrera bort lokala', () => {
    const testKod = `
window.location.href = 'http://example.com';
(globalThis as unknown as Record<string, string>).foo = 'bar';
Object.assign(window, { title: 'test' });
Object.defineProperty(global, 'myGlobal', { value: 42 });

function localScope() {
  const obj = {};
  Object.assign(obj, { localVal: 1 });
}
    `.trim();

    const mutLines = findGlobalMutationLines(testKod);
    expect(mutLines).includes(1);
    expect(mutLines).includes(2);
    expect(mutLines).includes(3);
    expect(mutLines).includes(4);
    expect(mutLines).not.includes(8);
  });

  it('skall returnera tom array för yttre test-block kring avvaktade assertions', () => {
    const testKod = `
describe('async test', () => {
  it('averts correctly', async () => {
    await expect(Promise.resolve(true)).resolves.toBe(true);
  });
});
    `.trim();

    const unawaitedLines = findUnawaitedAsyncAssertionLines(testKod);
    expect(unawaitedLines).toEqual([]);
  });

  it('skall utföra skärpt semantisk granskning, tvinga godkand false vid fynd och kasta fel vid trasig JSON', async () => {
    let internalThinkingLevel = '';
    const dummyAdapter: SessionAdapter = {
      skicka: async (prompt: CompiledPrompt) => {
        internalThinkingLevel = prompt.thinkingLevel || '';
        return {
          svar: JSON.stringify({
            godkand: true,
            fynd: [{ kategori: 'GRANSBROTT_MIN_MAX', radnummer: 1, beskrivning: 'Felaktig gräns' }],
          }),
        };
      },
    };

    const resultat = await korSemantiskTestGranskning(dummyAdapter, {
      biljettKontrakt: 'Test',
      testFilVag: 'test.ts',
      testKod: 'const x = 1;',
    });

    expect(internalThinkingLevel).toBe('MINIMAL');
    expect(resultat.godkand).toBe(false);
    expect(resultat.fynd.length).toBe(1);

    const brokenJsonAdapter: SessionAdapter = {
      skicka: async () => ({ svar: 'felaktig json' }),
    };

    await expect(
      korSemantiskTestGranskning(brokenJsonAdapter, {
        biljettKontrakt: 'Test',
        testFilVag: 'test.ts',
        testKod: 'const x = 1;',
      })
    ).rejects.toThrow(/Semantisk granskning misslyckades/);
  });
});
