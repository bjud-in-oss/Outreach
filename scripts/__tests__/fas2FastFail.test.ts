import { describe, it, expect } from 'vitest';
import { formatCapturedError } from '../lib/shellAndBackup.js';
import { assertProgressOrAbort, RecoveryState } from '../lib/fas2Recovery.js';

describe('Factory TDD: formatCapturedError & assertProgressOrAbort', () => {
  it('bevarar mittenfel (FAIL/AssertionError/Expected) när Vitest-loggen överstiger 35 rader', () => {
    const log = [
      ...Array.from({ length: 14 }, (_, i) => `head line ${i}`),
      'FAIL src/__tests__/x.test.ts > test 4',
      'AssertionError: expected 1 to be 2',
      'Expected: 2',
      'Received: 1',
      ...Array.from({ length: 25 }, (_, i) => `tail line ${i}`),
    ].join('\n');
    const out = formatCapturedError(log);
    expect(out).toContain('FAIL src/__tests__/x.test.ts > test 4');
    expect(out).toContain('AssertionError: expected 1 to be 2');
    expect(out).toContain('Expected: 2');
  });

  it('kastar STAGNATION_ABORT på 3:e identiska felsignaturen men nollställer vid ny signatur', () => {
    const state: RecoveryState = { innerAttempts: 0, reversals: 0 };
    assertProgressOrAbort(state, 'AssertionError: A 12ms');
    assertProgressOrAbort(state, 'AssertionError: A 99ms');
    expect(() => assertProgressOrAbort(state, 'AssertionError: A 5ms')).toThrow('STAGNATION_ABORT');
    assertProgressOrAbort(state, 'TypeError: B');
    expect(state.stagnantCount).toBe(0);
  });
});
