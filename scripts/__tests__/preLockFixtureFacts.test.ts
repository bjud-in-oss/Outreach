import { describe, it, expect } from 'vitest';
import { extractTestFixtureFacts } from '../lib/gate3aSyntaxGuard.js';
import { buildPreFailFirstTestReviewContext } from '../lib/fas2TestReview.js';

describe('Factory TDD: Deterministiska fixture-fakta (teckenlängd & inre radnummer)', () => {
  it('1. räknar exakt teckenlängd och markerar tomma rader i mallsträng och array-join', () => {
    const sample = [
      'const kort = `rad1',
      'Målfiler: a.ts',
      'slut`;',
      'const mut = `',
      '// Rad 2',
      'window.x = 1;',
      '`;',
      "const arr = ['radA', 'radB'].join('\\n');",
    ].join('\n');

    const facts = extractTestFixtureFacts(sample, 'sample.test.ts');
    expect(facts).toContain('kort: 24 tecken, 3 rader');
    expect(facts).toContain('mut:');
    expect(facts).toContain('4 rader');
    expect(facts).toContain('1:<TOM>');
    expect(facts).toContain('3:window.x = 1;');
    expect(facts).toContain('4:<TOM>');
    expect(facts).toContain('arr: 9 tecken, 2 rader');
    expect(facts).toContain('2:radB');
    const trimmed = extractTestFixtureFacts('const tr = `\nrad1\nrad2\n`.trim();');
    expect(trimmed).toContain('tr: 9 tecken, 2 rader');
    expect(trimmed).toContain('2:rad2');
  });

  it('2. bäddar in FIXTURE-FAKTA i Pre-Lock-kontexten utan extra prosainstruktion', () => {
    const testCode = 'const mut = `\nwindow.x = 1;\n`;\nexpect(mut).toBeDefined();';
    const ctx = buildPreFailFirstTestReviewContext('Kontrakt', 't.test.ts', testCode, { hardErrors: [], advisoryWarnings: [] });
    expect(ctx).toContain('FIXTURE-FAKTA');
    expect(ctx).toContain('1:<TOM>');
    expect(ctx).toContain('3:<TOM>');
  });
});
