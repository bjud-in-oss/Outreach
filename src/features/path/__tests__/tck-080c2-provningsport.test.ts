import { describe, it, expect } from 'vitest';
import {
  skapaProvningsport,
  isInvalidFailFirstOutput,
  extractCompactErrorSignature,
} from '../engine/provningsport';
import { ProvningsportOptionsSchema } from '../contracts/pathSchema';

describe('TCK-080C2-PROVNINGSPORT transient test suite', () => {
  it('1. Synkron schemavalidering samt syntax- och alibispärr före testkörning', () => {
    const invalidOptions = {
      testFilVag: 'test.ts',
      forvantatFel: 'Error',
      testExekverare: 'not a function',
    };

    expect(() => skapaProvningsport(invalidOptions as never)).toThrow();
    expect(ProvningsportOptionsSchema.safeParse(invalidOptions).success).toBe(false);
  });

  it('verifierar asynkront att trasig syntax stoppar porten', async () => {
    let executed = false;
    const options = {
      testFilVag: 'broken.ts',
      forvantatFel: 'FAIL',
      testKod: 'const broken = ;',
      testExekverare: async () => {
        executed = true;
        return { passerade: false, felmeddelande: 'FAIL: Syntax error' };
      },
    };

    const port = skapaProvningsport(options);
    const result = await port({});

    expect(result.oppnad).toBe(false);
    expect(result.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(executed).toBe(false);
  });

  it('2. In-memory typkontroll före ADR-019-låsning', async () => {
    let executed = false;
    const virtualFiles = {
      'HostSession.ts': 'export interface HostSession { phone: string; expiresAtMs: number; }',
    };
    const testKod = `
      import { HostSession } from './HostSession';
      const session: HostSession = { phone: '123', expiresAtMs: 1000, authenticatedAtMs: 2000 };
    `;

    const options = {
      testFilVag: 'testSession.ts',
      forvantatFel: 'Type error',
      virtualFiles,
      testKod,
      allowedMissingModules: ['vitest'],
      testExekverare: async () => {
        executed = true;
        return { passerade: false, felmeddelande: '' };
      },
    };

    const port = skapaProvningsport(options);
    const result = await port({});

    expect(result.oppnad).toBe(false);
    expect(result.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(executed).toBe(false);
    expect(result.orsak).toContain('2339');
  });

  it('3. Skärpt Fail-First för externa paket och blandade TypeError', async () => {
    const outputExternal = 'Failed to resolve import "okant-externt-paket"';
    expect(isInvalidFailFirstOutput(outputExternal)).toBe(true);

    const outputLocal = "Failed to resolve import '../engine/ny'";
    expect(isInvalidFailFirstOutput(outputLocal)).toBe(false);

    const outputFatalType = 'TypeError: Cannot read properties of undefined';
    expect(isInvalidFailFirstOutput(outputFatalType)).toBe(true);

    const outputMixedType = 'Error: something\nTypeError: runStep is not a function\nother issue';
    expect(isInvalidFailFirstOutput(outputMixedType)).toBe(false);
  });

  it('4. ANSI-strippning och kompakt felsignatur', () => {
    const ansiLog = '\u001b[31mFAIL:\u001b[0m Error: Ovantat byggfel\n\tat main (test.ts:1:1)\n\tat Object.<anonymous> (test.ts:2:2)';
    const clean = extractCompactErrorSignature(ansiLog, 15);
    expect(clean).not.toContain('\u001b[31m');
    expect(clean).toContain('FAIL: Error: Ovantat byggfel');
  });
});
