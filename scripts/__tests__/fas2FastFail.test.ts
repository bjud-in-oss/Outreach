import { describe, it, expect } from 'vitest';
import { formatCapturedError, dumpCrashDiff } from '../lib/shellAndBackup.js';
import { execSync } from 'node:child_process';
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

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createFas2ToolExecutor } from '../lib/fas2Tooling.js';
import { buildDiagnosticSourceContext } from '../lib/fas2Recovery.js';
import { isInvalidFailFirstOutput } from '../lib/fas2Loop.js';

describe('Factory TDD: pre-write catch-spärr, Fail-First & 5-Varför-kontext', () => {
  it('avvisar tomt catch-block före skrivning i createFas2ToolExecutor men godkänner loggat catch', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'catch-guard-'));
    try {
      const tck = path.join(tmp, 'TCK-X.md');
      fs.writeFileSync(tck, '**Målfiler:** `src/features/path/engine/a.ts`\n');
      const exec = createFas2ToolExecutor(false, 'path', [], [], { value: false }, '', tck, tmp);
      expect(() => exec('save_code', { file_path: 'src/features/path/engine/a.ts', code: 'export function f(){ try { return 1; } catch {} }' })).toThrow(/GATE 2c BROTT/);
      expect(exec('save_code', { file_path: 'src/features/path/engine/a.ts', code: 'export function f(){ try { return 1; } catch (e) { throw e; } }' })).toContain('Fil sparad');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('stoppar Transform failed/SyntaxError i Fail-First men släpper igenom lokala saknade moduler och AssertionError', () => {
    expect(isInvalidFailFirstOutput('\x1b[31mError: Transform failed with 1 error\x1b[0m')).toBe(true);
    expect(isInvalidFailFirstOutput('SyntaxError: Unexpected token')).toBe(true);
    expect(isInvalidFailFirstOutput('AssertionError: expected 1 to be 2')).toBe(false);
    expect(isInvalidFailFirstOutput('Failed to resolve import "../features/path/engine/ny"')).toBe(false);
    expect(isInvalidFailFirstOutput('TypeError: hasControlTokenInToolCall is not a function')).toBe(false);
    expect(isInvalidFailFirstOutput("TypeError: Cannot read properties of undefined (reading 'closed')")).toBe(true);
    expect(isInvalidFailFirstOutput('TypeError: session.receiveStream(...) is not a function or its return value is not async iterable')).toBe(false);
    expect(isInvalidFailFirstOutput("TypeError: session.receiveStream(...) is not a function\nTypeError: Cannot read properties of undefined (reading 'onmessage')")).toBe(false);
    expect(isInvalidFailFirstOutput("AssertionError: expected undefined to be defined\nTypeError: Cannot read properties of undefined (reading 'onmessage')")).toBe(false);
  });

  it('inkluderar både transient testfil och källkodsfilnamn i 5-Varför-kontexten', () => {
    const out = buildDiagnosticSourceContext([{ path: 'src/features/path/engine/a.ts', content: 'export const x = 1;' }], 'src/__tests__/transient_TCK-X.test.ts', 'expect(x).toBe(2);');
    expect(out).toContain('--- src/__tests__/transient_TCK-X.test.ts (TESTFIL) ---');
    expect(out).toContain('expect(x).toBe(2);');
    expect(out).toContain('--- src/features/path/engine/a.ts ---');
  });
  it('dumpCrashDiff lämnar inte transienta testfiler fast i git-index efter krasch', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crash-diff-'));
    try {
      execSync('git init -q && git config user.email t@t && git config user.name t', { cwd: tmp });
      fs.writeFileSync(path.join(tmp, 'README.md'), 'ok\n');
      execSync('git add README.md && git commit -q -m init', { cwd: tmp });
      fs.mkdirSync(path.join(tmp, 'src', '__tests__'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'src', '__tests__', 'transient_TCK-X.test.ts'), 'export const x = 1;\n');
      dumpCrashDiff(tmp);
      const patchPath = path.join(tmp, 'doc', 'LAST_CYCLE', 'CRASH_DIFF.patch');
      expect(fs.existsSync(patchPath) && fs.statSync(patchPath).size > 0).toBe(true);
      const st = execSync('git status --porcelain -uall', { cwd: tmp, encoding: 'utf8' });
      expect(st).toContain('?? src/__tests__/transient_TCK-X.test.ts');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
  it('dumpCrashDiff lämnar inte nyskapade domänfiler i src/features fast i git-index efter krasch', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crash-diff-feat-'));
    try {
      execSync('git init -q && git config user.email t@t && git config user.name t', { cwd: tmp });
      fs.writeFileSync(path.join(tmp, 'README.md'), 'ok\n');
      execSync('git add README.md && git commit -q -m init', { cwd: tmp });
      fs.mkdirSync(path.join(tmp, 'src', 'features', 'path', 'engine'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'src', 'features', 'path', 'engine', 'ny.ts'), 'export const a = 1;\n');
      dumpCrashDiff(tmp);
      const st = execSync('git status --porcelain -uall', { cwd: tmp, encoding: 'utf8' });
      expect(st).toContain('?? src/features/path/engine/ny.ts');
      expect(st).not.toContain(' A src/features/path/engine/ny.ts');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});
