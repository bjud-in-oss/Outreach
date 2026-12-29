import { describe, it, expect } from 'vitest';
import {
  hasConfirmedTransientTestBug,
  hanteraTestbuggAteroppning,
  buildDiagnosticSourceContext,
  RecoveryState,
} from '../lib/fas2Recovery.js';

describe('Factory TDD: Transient testkrock mot permanent regressionstest', () => {
  it('1. skiljer klausulvis på transient testbugg och skyddat permanent test', () => {
    expect(hasConfirmedTransientTestBug('Bekräftad TESTBUGG i transient_TCK-082H3.test.ts mot tck-079a2.test.ts.')).toBe(true);
    expect(hasConfirmedTransientTestBug('Bekräftad TESTBUGG i det transienta testet som saknar semikolon.')).toBe(true);
    expect(hasConfirmedTransientTestBug('Bekräftad TRANSIENT_TESTBUGG i krav 2.')).toBe(true);
    expect(hasConfirmedTransientTestBug('Det transienta testet är OK. Bekräftad TESTBUGG i tck-079a2.test.ts.')).toBe(false);
    expect(hasConfirmedTransientTestBug('Ingen TESTBUGG i transient_TCK-082H3.test.ts.')).toBe(false);
    expect(hasConfirmedTransientTestBug('Bekräftad TESTBUGG i testsviten.')).toBe(false);
  });
  it('2. tillåter 1/1-återöppning vid transient krock, stoppar 2:a och behåller spärr vid allmän testbugg', async () => {
    const permLog = 'FAIL src/features/path/__tests__/tck-079a2.test.ts:52:26';
    let calls = 0;
    const reopen = async () => { calls++; };

    const s1: RecoveryState = { innerAttempts: 2, reversals: 1 };
    const blocked = await hanteraTestbuggAteroppning(s1, 'Bekräftad TESTBUGG i testsviten.', permLog, reopen);
    expect(blocked).toBe(false);
    expect(calls).toBe(0);

    const allowed = await hanteraTestbuggAteroppning(s1, 'Bekräftad TESTBUGG i transient_TCK-082H3.test.ts.', permLog, reopen);
    expect(allowed).toBe(true);
    expect(calls).toBe(1);

    await expect(
      hanteraTestbuggAteroppning(s1, 'Bekräftad TESTBUGG i det transienta testet.', permLog, reopen)
    ).rejects.toThrow(/TESTBUGG_ABORT/);
    expect(calls).toBe(1);
  });

  it('3. inkluderar biljettkontrakt i buildDiagnosticSourceContext när det anges', () => {
    const out = buildDiagnosticSourceContext(
      [{ path: 'src/features/path/engine/a.ts', content: 'export const a = 1;' }],
      'src/__tests__/transient_X.test.ts', 'expect(a).toBe(1);', '', '', 'KONTRAKT: radbaserad indexloop'
    );
    expect(out).toContain('BILJETTKONTRAKT');
    expect(out).toContain('radbaserad indexloop');
  });
});
