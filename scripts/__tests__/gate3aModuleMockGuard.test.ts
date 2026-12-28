import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findModuleMockAndAmbientLines } from '../lib/gate3aSyntaxGuard.js';

describe('Factory TDD: Gate 3a spärr mot vi.mock och declare module', () => {
  const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');

  it('1. fångar vi.mock, vi.doMock, jest.mock och declare module men friar strängliteraler', () => {
    const code = [
      'const s = "vi.mock(\'./x\') declare module \'y\'";',
      "declare module '../features/path/engine/ny' { export const a: number; }",
      "vi.mock('../features/path/engine/ny', () => ({ a: 1 }));",
      "vi.doMock('./other', () => ({}));",
      "jest.mock('./legacy');",
    ].join('\n');
    expect(findModuleMockAndAmbientLines(code)).toEqual([2, 3, 4, 5]);
    expect(findModuleMockAndAmbientLines('const ok = "vi.mock()";')).toEqual([]);
  });

  it('2. stoppar testfil med vi.mock i ts.js CLI', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-mock-'));
    try {
      const bad = path.join(tmp, 'mock.test.ts');
      fs.writeFileSync(bad, "import { it, expect, vi } from 'vitest';\nvi.mock('../features/path/x', () => ({}));\nit('a', () => { expect(1 + 1).toBe(2); });\n");
      expect(() => execFileSync('node', [tsScript, '--check-alibi', '--file', bad], { stdio: 'pipe' })).toThrow();
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});
