import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { dumpCrashDiff, rollbackFailedDomainBuild } from '../lib/shellAndBackup.js';

function initTmpRepo(prefix: string): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  execFileSync('git', ['init', '-q'], { cwd: tmp });
  execFileSync('git', ['config', 'user.email', 't@t'], { cwd: tmp });
  execFileSync('git', ['config', 'user.name', 't'], { cwd: tmp });
  return tmp;
}

describe('Factory TDD (Spår 2A): Auto-rollback av domän & transient test efter dumpCrashDiff', () => {
  it('1. bevarar CRASH_DIFF.patch, återställer kraschad domän + transient test och skyddar grannar/doc', () => {
    const tmp = initTmpRepo('crash-rb-');
    try {
      fs.mkdirSync(path.join(tmp, 'src/features/alpha/engine'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'src/features/beta/engine'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'src/__tests__'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'doc'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'src/features/alpha/engine/a.ts'), 'export const a = 1;\n');
      fs.writeFileSync(path.join(tmp, 'src/features/beta/engine/b.ts'), 'export const b = 1;\n');
      fs.writeFileSync(path.join(tmp, 'doc/note.md'), '# ok\n');
      execFileSync('git', ['add', '.'], { cwd: tmp });
      execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: tmp });

      fs.writeFileSync(path.join(tmp, 'src/features/alpha/engine/a.ts'), 'export const a = 999;\n');
      fs.writeFileSync(path.join(tmp, 'src/features/alpha/engine/ny.ts'), 'export const ny = 2;\n');
      fs.writeFileSync(path.join(tmp, 'src/features/beta/engine/b.ts'), 'export const b = 777;\n');
      fs.writeFileSync(path.join(tmp, 'src/__tests__/transient_TCK-099.test.ts'), '// transient\n');
      fs.writeFileSync(path.join(tmp, 'src/__tests__/keep.test.ts'), '// behåll\n');
      fs.writeFileSync(path.join(tmp, 'doc/utkast.md'), '# spara\n');

      dumpCrashDiff(tmp);
      const res = rollbackFailedDomainBuild('alpha', 'TCK-099', tmp);
      expect(res.rolledBack).toBe(true);
      expect(res.removedTransient).toEqual(['src/__tests__/transient_TCK-099.test.ts']);

      const patch = path.join(tmp, 'doc', 'LAST_CYCLE', 'CRASH_DIFF.patch');
      expect(fs.existsSync(patch) && fs.statSync(patch).size > 0).toBe(true);
      expect(execFileSync('git', ['diff', '--', 'src/features/alpha/engine/a.ts'], { cwd: tmp, encoding: 'utf8' })).toBe('');
      expect(fs.existsSync(path.join(tmp, 'src/features/alpha/engine/ny.ts'))).toBe(false);
      expect(fs.existsSync(path.join(tmp, 'src/__tests__/transient_TCK-099.test.ts'))).toBe(false);
      expect(fs.existsSync(path.join(tmp, 'src/__tests__/keep.test.ts'))).toBe(true);
      expect(execFileSync('git', ['diff', '--', 'src/features/beta/engine/b.ts'], { cwd: tmp, encoding: 'utf8' })).toContain('777');
      expect(fs.existsSync(path.join(tmp, 'doc/utkast.md'))).toBe(true);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('2. rensar grönfältsdomän utan HEAD-historik och avvisar path traversal / tomt domännamn', () => {
    const tmp = initTmpRepo('crash-rb-gf-');
    try {
      fs.writeFileSync(path.join(tmp, 'README.md'), 'init\n');
      execFileSync('git', ['add', '.'], { cwd: tmp });
      execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: tmp });
      fs.mkdirSync(path.join(tmp, 'src/features/ny_doman/engine'), { recursive: true });
      fs.mkdirSync(path.join(tmp, 'src/__tests__'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'src/features/ny_doman/engine/x.ts'), 'export const x = 1;\n');
      fs.writeFileSync(path.join(tmp, 'src/__tests__/transient_TCK-100.test.ts'), '// t\n');

      expect(rollbackFailedDomainBuild('../doc', 'TCK-100', tmp)).toEqual({ rolledBack: false, removedTransient: [] });
      expect(rollbackFailedDomainBuild('', 'TCK-100', tmp)).toEqual({ rolledBack: false, removedTransient: [] });
      expect(fs.existsSync(path.join(tmp, 'src/features/ny_doman/engine/x.ts'))).toBe(true);

      const res = rollbackFailedDomainBuild('ny_doman', 'TCK-100', tmp);
      expect(res.rolledBack).toBe(true);
      expect(fs.existsSync(path.join(tmp, 'src/features/ny_doman/engine/x.ts'))).toBe(false);
      expect(fs.existsSync(path.join(tmp, 'src/__tests__/transient_TCK-100.test.ts'))).toBe(false);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});
