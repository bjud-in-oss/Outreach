import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findDeadBranchLines } from '../lib/gate3aSyntaxGuard.js';
import { filterTestTscDiagnostics } from '../lib/fas2TestReview.js';

describe('Factory TDD: Dött kodblock i test & brownfield unknown-TS2345', () => {
  const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');

  it('1. stoppar if (false) och if (0) i AST/CLI men friar if (x === false) och strängliteral', () => {
    const code = [
      'if (x === false) { ok(); }',
      'if (false) { korPathCykel(); }',
      'const s = "if (false) {}";',
      'if (0) { dead(); }',
    ].join('\n');
    expect(findDeadBranchLines(code)).toEqual([2, 4]);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-dead-'));
    try {
      const bad = path.join(tmp, 'dead.test.ts');
      fs.writeFileSync(bad, "import { it, expect } from 'vitest';\nit('a', () => { if (false) { ok(); } expect(1 + 1).toBe(2); });\n");
      expect(() => execFileSync('node', [tsScript, '--check-alibi', '--file', bad], { stdio: 'pipe' })).toThrow();
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('2. klassar TS2345 med unknown is not assignable som hardError även i brownfield', () => {
    const tf = 'src/__tests__/transient_TCK-X.test.ts';
    const out = `${tf}(71,5): error TS2345: Argument of type 'unknown' is not assignable to parameter of type 'SessionAdapter'.`;
    const res = filterTestTscDiagnostics(out, tf, ['src/features/path/engine/provningsport.ts'], []);
    expect(res.hardErrors).toHaveLength(1);
    expect(res.hardErrors[0]).toContain('TS2345');
  });
});
