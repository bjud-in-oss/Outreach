import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  restoreProdFilesBeforeTestReopen,
  assertReopenedTestFailsFirst,
} from '../lib/shellAndBackup.js';
import { isInvalidFailFirstOutput } from '../lib/fas2Loop.js';

describe('Factory TDD: 1/1-återöppning rullar tillbaka prod-kod & kräver Fail-First', () => {
  it('1. återställer spårad prod-fil, raderar ospårad ny prod-fil och rör aldrig test/doc', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reopen-rb-'));
    try {
      execFileSync('git', ['init', '-q'], { cwd: tmp });
      execFileSync('git', ['config', 'user.email', 't@t'], { cwd: tmp });
      execFileSync('git', ['config', 'user.name', 't'], { cwd: tmp });
      fs.mkdirSync(path.join(tmp, 'src/features/path/engine'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'src/__tests__'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'doc'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'src/features/path/engine/a.ts'), 'export const a = 1;\n');
      execFileSync('git', ['add', '.'], { cwd: tmp });
      execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: tmp });
      fs.writeFileSync(path.join(tmp, 'src/features/path/engine/a.ts'), 'export const a = 999;\n');
      fs.writeFileSync(path.join(tmp, 'src/features/path/engine/ny.ts'), 'export const ny = 1;\n');
      fs.writeFileSync(path.join(tmp, 'src/__tests__/transient_X.test.ts'), '// test\n');
      fs.writeFileSync(path.join(tmp, 'doc/note.md'), '# ok\n');

      const res = restoreProdFilesBeforeTestReopen(
        ['src/features/path/engine/a.ts', 'src/features/path/engine/ny.ts', 'src/__tests__/transient_X.test.ts', 'doc/note.md'],
        tmp
      );
      expect(res.restored).toEqual(['src/features/path/engine/a.ts']);
      expect(res.removed).toEqual(['src/features/path/engine/ny.ts']);
      expect(execFileSync('git', ['diff', '--', 'src/features/path/engine/a.ts'], { cwd: tmp, encoding: 'utf8' })).toBe('');
      expect(fs.existsSync(path.join(tmp, 'src/features/path/engine/ny.ts'))).toBe(false);
      expect(fs.existsSync(path.join(tmp, 'src/__tests__/transient_X.test.ts'))).toBe(true);
      expect(fs.existsSync(path.join(tmp, 'doc/note.md'))).toBe(true);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('2. stoppar grönt eller trasigt återöppnat test men godkänner äkta rött Fail-First', () => {
    expect(() => assertReopenedTestFailsFirst('t.test.ts', isInvalidFailFirstOutput, () => ({ passed: true, output: '' }))).toThrow(/TESTBUGG_REOPEN_FAILFIRST_ABORT/);
    expect(() => assertReopenedTestFailsFirst('t.test.ts', isInvalidFailFirstOutput, () => ({ passed: false, output: 'SyntaxError: bad' }))).toThrow(/TESTBUGG_REOPEN_FAILFIRST_ABORT/);
    expect(() => assertReopenedTestFailsFirst('t.test.ts', isInvalidFailFirstOutput, () => ({ passed: false, output: 'AssertionError: expected 1 to be 2' }))).not.toThrow();
  });
});
