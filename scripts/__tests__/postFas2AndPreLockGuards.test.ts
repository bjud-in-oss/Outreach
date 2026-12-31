import { describe, it, expect } from 'vitest';
import { assertScopedTypeCheck } from '../lib/fas2Loop.js';
import { detectAssertionStripping } from '../lib/gate3aSyntaxGuard.js';
import { guardPreLockRepairAssertions } from '../lib/fas2TestReview.js';

describe('Factory TDD: Post-Fas 2 test-typkoll & Pre-Lock assertion-skydd', () => {
  it('1. assertScopedTypeCheck fångar TS2339 i extraFiles-testfil men bevarar bakåtkompatibilitet', () => {
    const tscOut = [
      "src/__tests__/transient_TCK-083.test.ts(111,20): error TS2339: Property 'andeFiler' does not exist on type 'CykelDiffResultat'.",
    ].join('\n');

    expect(() => assertScopedTypeCheck(['src/features/demo/a.ts'], () => tscOut)).not.toThrow();
    expect(() =>
      assertScopedTypeCheck(['src/features/demo/a.ts'], () => tscOut, ['src/__tests__/transient_TCK-083.test.ts'])
    ).toThrow(/TS2339|andeFiler/);
    expect(() =>
      assertScopedTypeCheck(['src/features/demo/a.ts'], () => '', ['src/__tests__/transient_TCK-083.test.ts'])
    ).not.toThrow();
  });

  it('2. detectAssertionStripping fångar raderade assertions (TCK-083) & tömt block men tillåter legitim lagning', () => {
    const before = [
      "it('skydd', () => {",
      "  const note = 'expect(fake).toBe(1)';",
      "  expect(a).toBe(1); expect(b).toBe(2); expect(c).toBe(3); expect(d).toBe(4);",
      '});',
    ].join('\n');
    const strippedTwo = "it('skydd', () => { expect(a).toBe(1); expect(b).toBe(2); });";
    const emptied = "it('skydd', () => { const x = 1; });";
    const minorFix = "it('skydd', () => { expect(a).toBe(1); expect(b).toBe(2); expect(c).toBe(3); });";

    const r1 = detectAssertionStripping(before, strippedTwo, 't.test.ts');
    expect(r1.stripped).toBe(true);
    expect(r1.beforeTotal).toBe(4);
    expect(r1.afterTotal).toBe(2);

    const r2 = detectAssertionStripping("it('x', () => { expect(a).toBe(1); });", emptied, 't.test.ts');
    expect(r2.stripped).toBe(true);
    expect(r2.emptiedBlocks).toBe(1);

    const r3 = detectAssertionStripping(before, minorFix, 't.test.ts');
    expect(r3.stripped).toBe(false);
  });

  it('3. guardPreLockRepairAssertions återställer vid semantiskt falsklarm men kastar vid TS-fel', () => {
    const before = "it('a', () => { expect(1).toBe(1); expect(2).toBe(2); expect(3).toBe(3); });";
    const afterStripped = "it('a', () => { expect(1).toBe(1); });";
    const afterValid = "it('a', () => { expect(1).toBe(1); expect(2).toBe(2); expect(3).toBe(4); });";

    const semRes = guardPreLockRepairAssertions(before, afterStripped, 't.test.ts', false);
    expect(semRes.accepted).toBe(false);
    expect(semRes.restoredCode).toBe(before);

    expect(() => guardPreLockRepairAssertions(before, afterStripped, 't.test.ts', true)).toThrow(/PRE_LOCK_ASSERTION_STRIP_ABORT/);

    const okRes = guardPreLockRepairAssertions(before, afterValid, 't.test.ts', true);
    expect(okRes.accepted).toBe(true);
    expect(okRes.restoredCode).toBe(afterValid);
  });
});
