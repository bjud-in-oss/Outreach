import { describe, it, expect } from 'vitest';
import {
  hanteraTestbuggAteroppning,
  buildDiagnosticSourceContext,
  RecoveryState,
} from '../lib/fas2Recovery.js';

describe('Factory TDD: Engångs-återöppning vid TESTBUGG & diff i 5-Varför', () => {
  it('1. återöppnar Prövningsporten exakt 1 gång vid TESTBUGG och kastar TESTBUGG_ABORT på 2:a försöket', async () => {
    const state: RecoveryState = { innerAttempts: 2, reversals: 1, stagnantCount: 1, lastErrorSig: 'err' };
    const calls: string[] = [];
    const reopen = async (diag: string) => { calls.push(diag); };

    const first = await hanteraTestbuggAteroppning(state, 'Bekräftad TESTBUGG i test 3.', 'FAIL rad 154', reopen);
    expect(first).toBe(true);
    expect(calls).toHaveLength(1);
    expect(state.testReopenCount).toBe(1);
    expect(state.innerAttempts).toBe(0);
    expect(state.stagnantCount).toBe(0);

    await expect(
      hanteraTestbuggAteroppning(state, 'Ny TESTBUGG i test 1.', 'FAIL rad 66', reopen)
    ).rejects.toThrow(/TESTBUGG_ABORT/);
    expect(calls).toHaveLength(1);
  });
  it('2. bevarar normalt flöde utan TESTBUGG och kastar TESTBUGG_ABORT utan reopen-callback', async () => {
    const state: RecoveryState = { innerAttempts: 1, reversals: 1 };
    let called = false;

    const noBug = await hanteraTestbuggAteroppning(
      state,
      'Ingen TESTBUGG; roten sitter i produktionskoden.',
      'FAIL',
      async () => { called = true; }
    );
    expect(noBug).toBe(false);
    expect(called).toBe(false);

    await expect(
      hanteraTestbuggAteroppning(state, 'Bekräftad TESTBUGG i testfilen.', 'FAIL')
    ).rejects.toThrow(/TESTBUGG_ABORT/);
  });

  it('3. inkluderar GIT DIFF i 5-Varför-kontexten när diff finns och utelämnar den annars', () => {
    const withDiff = buildDiagnosticSourceContext(
      [{ path: 'src/features/path/engine/a.ts', content: 'export const x = 1;' }],
      'src/__tests__/transient_X.test.ts',
      'expect(x).toBe(1);',
      '+ const sneaky = true;'
    );
    expect(withDiff).toContain('GIT DIFF');
    expect(withDiff).toContain('+ const sneaky = true;');

    const withoutDiff = buildDiagnosticSourceContext(
      [{ path: 'src/features/path/engine/a.ts', content: 'export const x = 1;' }],
      'src/__tests__/transient_X.test.ts',
      'expect(x).toBe(1);'
    );
    expect(withoutDiff).not.toContain('GIT DIFF');
  });
});
