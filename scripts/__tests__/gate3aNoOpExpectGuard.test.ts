import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findNoOpExpectLines } from '../lib/gate3aSyntaxGuard.js';

describe('Factory TDD: Gate 3a AST-spärr mot no-op expect-assertions', () => {
  it('1. fångar oanropad matcher (expect(...).toThrow;) och naket expect(...) men ignorerar strängar och anrop', () => {
    const code = [
      "const note = 'expect(() => x()).toThrow;';",
      "expect(() => store.getAktivtCycleId()).toThrow;",
      "expect(val).not.toBeTruthy;",
      "expect(val);",
      "expect(() => store.getAktivtCycleId()).toThrow('ERR');",
      "expect(val).toBe(1);",
    ].join('\n');

    expect(findNoOpExpectLines(code, 'demo.test.ts')).toEqual([2, 3, 4]);
  });

  it('2. fångar expect(() => ...).toBeTruthy()/toBeDefined() men tillåter variabelreferenser och toThrow()', () => {
    const code = [
      "expect(() => parse({ a: 1 })).toBeTruthy();",
      "expect(function () { return 1; }).toBeDefined();",
      "expect(myFn).toBeDefined();",
      "expect(result).toBeTruthy();",
      "expect(() => parse({})).toThrow();",
    ].join('\n');

    expect(findNoOpExpectLines(code, 'demo.test.ts')).toEqual([1, 2]);
  });

  it('3. scripts/drivers/ts.js --check-alibi nekar fil med no-op assertion och godkänner ren fil', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'g3a-noop-'));
    try {
      const badFile = path.join(tmpDir, 'bad.test.ts');
      const okFile = path.join(tmpDir, 'ok.test.ts');
      fs.writeFileSync(badFile, "import { it, expect } from 'vitest';\nconst run = () => 1;\nit('a', () => { expect(() => run()).toThrow; });\n", 'utf8');
      fs.writeFileSync(okFile, "import { it, expect } from 'vitest';\nconst run = () => 1;\nit('a', () => { expect(run()).toBe(1); });\n", 'utf8');

      let failedMsg = '';
      try {
        execFileSync('node', ['scripts/drivers/ts.js', '--check-alibi', '--file', badFile], { encoding: 'utf8', stdio: 'pipe' });
      } catch (err: any) {
        failedMsg = [err?.stdout, err?.stderr].filter(Boolean).join('\n');
      }
      expect(failedMsg).toContain('NO_OP_ASSERTION');

      const okOut = execFileSync('node', ['scripts/drivers/ts.js', '--check-alibi', '--file', okFile], { encoding: 'utf8', stdio: 'pipe' });
      expect(okOut).toContain('Gate 3a godkänd');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
