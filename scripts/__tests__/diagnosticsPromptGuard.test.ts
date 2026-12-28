import { describe, it, expect } from 'vitest';
import { buildDiagnosticsSynthesisInstruction } from '../lib/channelRunner.js';
import { assertNoTestBugOrAbort } from '../lib/fas2Recovery.js';

describe('Factory TDD: 5-Varför Kanal 2 & TESTBUGG_ABORT', () => {
  it('kräver prövning mot läst kod, förbjuder påhittade experiment och nämner TESTBUGG', () => {
    const instr = buildDiagnosticsSynthesisInstruction();
    expect(instr).not.toContain('falsifieringsresultatet');
    expect(instr).toMatch(/lästa käll- och testkoden/i);
    expect(instr).toMatch(/hitta ALDRIG på körda experiment/i);
    expect(instr).toContain('TESTBUGG');
  });

  it('kastar TESTBUGG_ABORT på bekräftad TESTBUGG men ignorerar negerade formuleringar', () => {
    expect(() =>
      assertNoTestBugOrAbort('Hypotes 2 bekräftad, inklusive identifierad **TESTBUGG** i Test 1.')
    ).toThrow(/TESTBUGG_ABORT/);
    expect(() =>
      assertNoTestBugOrAbort('Ingen TESTBUGG hittades; felet sitter i produktionskoden.')
    ).not.toThrow();
    expect(() =>
      assertNoTestBugOrAbort('TESTBUGG utesluts eftersom testet följer kontraktet.')
    ).not.toThrow();
    expect(() =>
      assertNoTestBugOrAbort('Hypotes ett och två är båda TESTBUGGAR i testet.')
    ).toThrow(/TESTBUGG_ABORT/);
    expect(() =>
      assertNoTestBugOrAbort('Inga TESTBUGGAR hittades i testfilen.')
    ).not.toThrow();
    expect(() =>
      assertNoTestBugOrAbort('Vi har inte funnit några tecken på att detta är en så kallad TESTBUGG, utan systemfel.')
    ).not.toThrow();
    expect(() =>
      assertNoTestBugOrAbort('Ingen kodbugg hittades; roten är en TESTBUGG i testfilen.')
    ).toThrow(/TESTBUGG_ABORT/);
  });
});
