import { describe, it, expect } from 'vitest';
import { findGlobalMutationLines, byggForgranskningsAnkare } from '../engine/preFailFirstReview';
import {
  TestFixtureFactSchema,
  extractTestFixtureFacts,
  formatTestFixtureFacts,
} from '../engine/testFixtureFacts';

describe('TCK-082H2 - ElementAccessExpression-skydd & AST-baserad extractTestFixtureFacts', () => {
  // Mekanisk acceptans 1: ElementAccessExpression i global mutationsdetektering
  it('detekterar globala mutationer via hakparenteser korrekt och friar ren lasning samt lokal mutation', () => {
    const testKod = [
      'const val = globalThis["process"];', // rad 1: ren laning ur globalThis
      'const obj = {}; obj["key"] = 1;', // rad 2: muterar lokalt obj med hakparentes
      'globalThis["process"] = { env: {} };', // rad 3: tilldelar globalThis med hakparentes
      'window["nested"]["prop"] = true;', // rad 4: tilldelar nastlad egenskap pa window med hakparenteser
      'console["log"] = () => {};', // rad 5: tilldelar console-metod via hakparentes
      '(globalThis as Record<string, unknown>)["valuta"] = "SEK";', // rad 6: tilldelar typkastad globalThis med Record-typ
      'Object["assign"](globalThis, { foo: "bar" });', // rad 7: anropar Object.assign via hakparentes med globalThis som mal
      'Object["defineProperty"](global, "custom", { value: 42 });', // rad 8: anropar Object.defineProperty pa en hakparentes-egenskap pa global
      'console.log("vanligt anrop");', // rad 9: vanligt console.log-anrop
    ].join('\n');

    const lines = findGlobalMutationLines(testKod);
    expect(lines).toEqual([3, 4, 5, 6, 7, 8]);
  });

  // Mekanisk acceptans 2: Triangulerad AST-extraktion av statiska fixtures och negativ kontrast
  it('extraherar statiska testfixtures och validerar mot TestFixtureFactSchema samtidigt som dynamisk kod hoppas over', () => {
    const testKodSettA = [
      'const kodA = ["radA", "radB", "radC"].join("\\n");', // rad 1: array join
      'const repA = "X".repeat(40);', // rad 2: repeat
      'const multA = `ett\\ntva`.trim();', // rad 3: trimmad template literal
      'const dynA = doSomethingDynamic();', // rad 4: dynamiskt funktionsanrop (ska hoppas over)
      'const interpA = `fakta: ${dynA}`;', // rad 5: template-interpolering (ska hoppas over)
    ].join('\n');

    const factsA = extractTestFixtureFacts(testKodSettA);
    expect(factsA.length).toBe(3);

    // Validera varje post mot schema
    factsA.forEach((factor) => {
      expect(() => TestFixtureFactSchema.parse(factor)).not.toThrow();
    });

    // Kontrollera facit för kodA
    const kodAFact = factsA.find((f) => f.variabelNamn === 'kodA');
    expect(kodAFact).toBeDefined();
    if (kodAFact) {
      expect(kodAFact.deklarationsRad).toBe(1);
      expect(kodAFact.teckenLangd).toBe(14);
      expect(kodAFact.antalRader).toBe(3);
      expect(kodAFact.rader).toEqual(['radA', 'radB', 'radC']);
    }

    // Kontrollera facit för repA
    const repAFact = factsA.find((f) => f.variabelNamn === 'repA');
    expect(repAFact).toBeDefined();
    if (repAFact) {
      expect(repAFact.deklarationsRad).toBe(2);
      expect(repAFact.teckenLangd).toBe(40);
      expect(repAFact.antalRader).toBe(1);
      expect(repAFact.rader).toEqual(['XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX']);
    }

    // Kontrollera facit för multA
    const multAFact = factsA.find((f) => f.variabelNamn === 'multA');
    expect(multAFact).toBeDefined();
    if (multAFact) {
      expect(multAFact.deklarationsRad).toBe(3);
      expect(multAFact.teckenLangd).toBe(7);
      expect(multAFact.antalRader).toBe(2);
      expect(multAFact.rader).toEqual(['ett', 'tva']);
    }

    // Set B
    const testKodSettB = [
      'const litB = "ab\\ncde";', // rad 1: literal
      'const repB = "Z".repeat(15);', // rad 2: repeat 15
    ].join('\n');

    const factsB = extractTestFixtureFacts(testKodSettB);
    expect(factsB.length).toBe(2);
    factsB.forEach((factor) => {
      expect(() => TestFixtureFactSchema.parse(factor)).not.toThrow();
    });

    const litBFact = factsB.find((f) => f.variabelNamn === 'litB');
    expect(litBFact).toBeDefined();
    if (litBFact) {
      expect(litBFact.teckenLangd).toBe(6);
      expect(litBFact.antalRader).toBe(2);
    }

    const repBFact = factsB.find((f) => f.variabelNamn === 'repB');
    expect(repBFact).toBeDefined();
    if (repBFact) {
      expect(repBFact.teckenLangd).toBe(15);
      expect(repBFact.antalRader).toBe(1);
    }
  });

  // Mekanisk acceptans 3: Deterministisk formatering av fixture-fakta
  it('formaterar fixture-fakta deterministiskt inklusive radbegransningar och trunkering', () => {
    // Tom lista
    expect(formatTestFixtureFacts([])).toBe('');

    const kodA: ReturnType<typeof extractTestFixtureFacts>[number] = {
      variabelNamn: 'kodA',
      deklarationsRad: 1,
      teckenLangd: 14,
      antalRader: 3,
      rader: ['radA', 'radB', 'radC'],
    };

    const repA: ReturnType<typeof extractTestFixtureFacts>[number] = {
      variabelNamn: 'repA',
      deklarationsRad: 2,
      teckenLangd: 40,
      antalRader: 1,
      rader: ['X'.repeat(40)],
    };

    // 3-raders fixturen kodA
    const formattedA = formatTestFixtureFacts([kodA]);
    expect(formattedA).toContain('- kodA (rad 1): 14 tecken, 3 rader');
    expect(formattedA).toContain('  1: radA');
    expect(formattedA).toContain('  2: radB');
    expect(formattedA).toContain('  3: radC');

    // 1-raders fixturen repA (skriver endast rubrikraden utan inre radlista)
    const formattedRep = formatTestFixtureFacts([repA]);
    expect(formattedRep).toBe('- repA (rad 2): 40 tecken, 1 rader');

    // 5-raders fixture med maxRaderPerFixture satt till 2
    const fiveRowFixture: ReturnType<typeof extractTestFixtureFacts>[number] = {
      variabelNamn: 'storFixture',
      deklarationsRad: 5,
      teckenLangd: 50,
      antalRader: 5,
      rader: ['r1', 'r2', 'r3', 'r4', 'r5'],
    };
    const formattedTrunc = formatTestFixtureFacts([fiveRowFixture], 2);
    expect(formattedTrunc).toContain('  1: r1');
    expect(formattedTrunc).toContain('  2: r2');
    expect(formattedTrunc).not.toContain('  3: r3');
    expect(formattedTrunc).toContain('  ... (+3 rader)');
  });

  // Mekanisk acceptans 4: Integration i förgranskningsankare och bakåtkompatibilitet
  it('inkluderar FIXTURE-FAKTA (AST) i forgranskningsankaret och utelamnar det nar inga statiska fixtures finns', () => {
    const testKodWithFixture = 'const kodA = ["radA", "radB", "radC"].join("\\n");\nconst x = 10;';
    const ankare = byggForgranskningsAnkare({
      biljettKontrakt: 'Målfiler: src/features/path/engine/preFailFirstReview.ts',
      testFilVag: 'virtual.test.ts',
      testKod: testKodWithFixture,
    });

    expect(ankare).toContain('FIXTURE-FAKTA (AST):');
    expect(ankare).toContain('- kodA (rad 1): 14 tecken, 3 rader');
    expect(ankare).toContain('  3: radC');
    expect(ankare).toContain('SKRIVSKYDDAD REFERENS');
    expect(ankare).toContain('1. const kodA = ["radA", "radB", "radC"].join("\\n");');
    expect(ankare).toContain('2. const x = 10;');

    // Negativ kontrast: saknar statiska fixtures
    const ankareWithout = byggForgranskningsAnkare({
      biljettKontrakt: 'Målfiler: src/features/path/engine/preFailFirstReview.ts',
      testFilVag: 'virtual.test.ts',
      testKod: 'const x = Math.random();\nconsole.log(x);',
    });
    expect(ankareWithout).not.toContain('FIXTURE-FAKTA (AST):');
  });
});
