import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';

describe('Factory TDD: Gate 3a samlar alla AST-fel i en körning', () => {
  const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');

  it('rapporterar saknade anrop, lokal skuggning och för få testfall samtidigt', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-agg-'));
    try {
      const bad = path.join(tmp, 'multi.test.ts');
      fs.writeFileSync(bad, [
        "import { it, expect } from 'vitest';",
        'function fnA() { return 1; }',
        "it('bara ett fall', () => { expect(fnA()).toBe(1); });",
      ].join('\n'));
      let stderr = '';
      try {
        execFileSync('node', [tsScript, '--check-alibi', '--file', bad, '--require-calls', 'fnA,fnB', '--min-tests', '4'], { encoding: 'utf8', stdio: 'pipe' });
      } catch (err: any) {
        stderr = String(err?.stderr || '') + String(err?.stdout || '');
      }
      expect(stderr).toContain('Utlovade funktioner anropas inte');
      expect(stderr).toContain('LOKAL SKUGGNING');
      expect(stderr).toContain('För få testfall (1 < 4');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});
