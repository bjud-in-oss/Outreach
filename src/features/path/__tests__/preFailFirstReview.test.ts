import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { SessionAdapter } from '../model/types';
import {
  PreFailFirstIssueKindSchema,
  PreFailFirstFindingSchema,
  PreFailFirstReviewResultSchema,
  findUnawaitedAsyncAssertionLines,
  findGlobalMutationLines,
  byggForgranskningsAnkare,
  korSemantiskTestGranskning,
} from '../engine/preFailFirstReview';

describe('TCK-082D1: Webbläsarren AST- & semantisk förgranskningsmotor - Kontrakt och Typer', () => {
  it('skall exportera och validera Zod-scheman korrekt', () => {
    const validFinding = PreFailFirstFindingSchema.parse({
      kategori: 'LOGISK_MOTSAGELSE',
      radnummer: 10,
      beskrivning: 'Ogiltig logik',
    });
    expect(validFinding.kategori).toBe('LOGISK_MOTSAGELSE');

    const validResult = PreFailFirstReviewResultSchema.parse({
      godkand: false,
      fynd: [validFinding],
      sammanfattning: 'Testet misslyckades',
    });
    expect(validResult.godkand).toBe(false);
    expect(validResult.fynd.length).toBe(1);

    const expectedCategories = [
      'LOGISK_MOTSAGELSE',
      'GRANSBROTT_MIN_MAX',
      'SKIFTLAGESKANSLIG_PROSA',
      'PAHITTAT_KONTRAKT',
      'SAKNAD_NEGATIV_TACKNING',
      'URVATTNAD_ASSERTION',
      'GLOBAL_KAPNING',
    ];

    expectedCategories.forEach((cat) => {
      expect(() => PreFailFirstIssueKindSchema.parse(cat)).not.toThrow();
    });
  });

  it('skall identifiera oavvaktade async-assertions korrekt via findUnawaitedAsyncAssertionLines', () => {
    const testCodeLines = [
      "import { test } from 'vitest';",
      "async function run() {",
      "  const promise = Promise.resolve();",
      "  promise.then(() => {});",
      "  Promise.reject(new Error('fail'));",
      "  await Promise.resolve();",
      "  return Promise.resolve();",
      "  'some string literal here';",
      "}",
    ];
    const testCode = testCodeLines.join('\n');
    const lines = findUnawaitedAsyncAssertionLines(testCode, 'dummy.test.ts');
    
    expect(lines).toContain(4);
    expect(lines).toContain(5);
    expect(lines).not.toContain(6);
    expect(lines).not.toContain(7);
    expect(lines).not.toContain(8);
  });

  it('skall upptäcka otillåtna globala mutationer via findGlobalMutationLines', () => {
    const testCodeLines = [
      "import { describe } from 'vitest';",
      "console.log('vanlig läsning');",
      "console.log = () => {};",
      "window.location = 'http://example.com';",
      "globalThis.myVar = 10;",
      "const localIdent = 5;",
      "'end string';",
    ];
    const testCode = testCodeLines.join('\n');
    const lines = findGlobalMutationLines(testCode, 'dummy.test.ts');
    
    expect(lines).toContain(3);
    expect(lines).toContain(4);
    expect(lines).toContain(5);
    expect(lines).not.toContain(1);
    expect(lines).not.toContain(2);
    expect(lines).not.toContain(6);
    expect(lines).not.toContain(7);
  });

  it('skall bygga ett oförvanslat förgranskningsankare via byggForgranskningsAnkare', () => {
    const kontrakt = "Kontrakt för TCK-082D1 avseende målfil src/features/path/engine/preFailFirstReview.ts";
    const testKod = [
      "import { test } from 'vitest';",
      "test('enkelt test', () => { expect(1).toBe(1); });",
    ].join('\n');
    const befintligaMalfiler = {
      'src/features/path/engine/preFailFirstReview.ts': 'export const dummy = 1;',
    };

    const ankare = byggForgranskningsAnkare({
      biljettKontrakt: kontrakt,
      testFilVag: 'dummy.test.ts',
      testKod: testKod,
      befintligaMalfiler: befintligaMalfiler,
    });

    expect(ankare).toContain('SKRIVSKYDDAD REFERENS');
    expect(ankare).not.toContain('src/features/path/engine/preFailFirstReview.ts');
    expect(ankare).toContain("1. import { test } from 'vitest';");
  });

  it('skall utföra semantisk testgranskning och hantera resultat korrekt via korSemantiskTestGranskning', async () => {
    const mockAdapter: SessionAdapter = {
      skicka: async () => {
        const jsonResult = {
          godkand: false,
          fynd: [
            {
              kategori: 'URVATTNAD_ASSERTION',
              radnummer: 1,
              beskrivning: 'Urvattnad assertion identifierad',
            },
          ],
          sammanfattning: 'Hittade problem',
        };
        return { svar: `\`\`\`json\n${JSON.stringify(jsonResult)}\n\`\`\`` };
      },
    };

    const result = await korSemantiskTestGranskning(mockAdapter, {
      biljettKontrakt: 'Testkontrakt',
      testFilVag: 'dummy.test.ts',
      testKod: 'expect(true).toBe(true);',
    });

    expect(result.godkand).toBe(false);
    expect(result.fynd.length).toBe(1);
    expect(result.fynd[0].kategori).toBe('URVATTNAD_ASSERTION');
  });
});
