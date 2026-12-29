import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  extractPermanentRegressionFiles,
  buildPermanentRegressionContext,
} from '../lib/ticketAndAnchor.js';
import {
  hanteraTestbuggAteroppning,
  buildDiagnosticSourceContext,
  RecoveryState,
} from '../lib/fas2Recovery.js';

describe('Factory TDD: Permanenta regressionstester i 5-Varför & retry', () => {
  it('1. extraherar permanenta testvägar (ej transient) och bygger radfönster', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'perm-reg-'));
    try {
      const rel = 'src/features/path/__tests__/tck-067b.test.ts';
      const full = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      const lines = Array.from({ length: 80 }, (_, i) => `// rad ${i + 1}`);
      lines[59] = 'expect(res).toThrow(/MAX_PROVNINGSPORT/);';
      fs.writeFileSync(full, lines.join('\n'), 'utf8');

      const log = `\x1b[31mFAIL\x1b[0m ${rel}:60:5\nsrc/__tests__/transient_TCK-082H1.test.ts:10:1`;
      expect(extractPermanentRegressionFiles(log)).toEqual([rel]);
      const ctx = buildPermanentRegressionContext(log, tmp, 4000);
      expect(ctx).toContain('PERMANENT REGRESSIONSTEST');
      expect(ctx).toContain(rel);
      expect(ctx).toContain('MAX_PROVNINGSPORT');
      expect(buildPermanentRegressionContext('FAIL src/__tests__/transient_X.test.ts:5', tmp)).toBe('');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('2. stoppar TESTBUGG_ABORT och återöppning vid permanent regressionstestfel', async () => {
    const state: RecoveryState = { innerAttempts: 2, reversals: 1 };
    let reopenCalls = 0;
    const permLog = 'FAIL src/features/path/__tests__/tck-067b.test.ts:255:6\nReceived: "Krasch 5"';

    const permRes = await hanteraTestbuggAteroppning(
      state, 'Bekräftad TESTBUGG i testsviten.', permLog, async () => { reopenCalls++; }
    );
    expect(permRes).toBe(false);
    expect(reopenCalls).toBe(0);

    const transLog = 'FAIL src/__tests__/transient_TCK-082H1.test.ts:93:49';
    const transRes = await hanteraTestbuggAteroppning(
      state, 'Bekräftad TESTBUGG i testfilen.', transLog, async () => { reopenCalls++; }
    );
    expect(transRes).toBe(true);
    expect(reopenCalls).toBe(1);
  });

  it('3. bäddar in permanent regressionstest i buildDiagnosticSourceContext', () => {
    const out = buildDiagnosticSourceContext(
      [{ path: 'src/features/path/engine/a.ts', content: 'export const a = 1;' }],
      'src/__tests__/transient_X.test.ts',
      'expect(a).toBe(1);',
      '+ const b = 2;',
      '--- PERMANENT REGRESSIONSTEST: tck-067b.test.ts ---\nexpect(x).toBe(2);'
    );
    expect(out).toContain('PERMANENT REGRESSIONSTEST');
    expect(out).toContain('expect(x).toBe(2);');
  });
});
