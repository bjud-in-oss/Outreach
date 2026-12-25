import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  filterTscDiagnosticsForFiles,
  assertScopedTypeCheck,
  countAcceptanceItems,
} from '../lib/fas2Loop.js';

describe('Factory TDD: Kandidat A (scopad tsc) & Kandidat B (--min-tests)', () => {
  it('Kandidat A: ignorerar TS-fel i andra filer men kastar på TS-fel i ändrad målfil', () => {
    const sample = [
      'src/features/other/old.ts(10,2): error TS2304: Old error',
      'src/features/path/engine/runner.ts(47,9): error TS2304: Cannot find name resolvePromise.',
    ].join('\n');
    expect(filterTscDiagnosticsForFiles(sample, ['src/features/path/engine/ok.ts'])).toEqual([]);
    expect(() =>
      assertScopedTypeCheck(['src/features/path/engine/ok.ts'], () => sample)
    ).not.toThrow();
    expect(() =>
      assertScopedTypeCheck(['src/features/path/engine/runner.ts'], () => sample)
    ).toThrow(/TS2304/);
  });

  it('Kandidat B: räknar numrerade acceptanspunkter och spärrar underbemannade tester i Gate 3a', () => {
    const ticket = '**Mekanisk Acceptans:**\n1. Ett\n2. Två\n3. Tre\n4. Fyra\n## Annat\n1. Ignoreras\n';
    expect(countAcceptanceItems(ticket)).toBe(4);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-min-'));
    const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');
    try {
      const oneTest = path.join(tmp, 'one.test.ts');
      fs.writeFileSync(oneTest, "import { it, expect } from 'vitest';\nit('a', () => { const x = 1; expect(x).toBe(1); });\n");
      expect(() =>
        execFileSync('node', [tsScript, '--check-alibi', '--file', oneTest, '--min-tests', '4'], { stdio: 'pipe' })
      ).toThrow();

      const fourTests = path.join(tmp, 'four.test.ts');
      fs.writeFileSync(fourTests, [
        "import { it, expect } from 'vitest';",
        "it('1', () => { const a = 1; expect(a).toBe(1); });",
        "it('2', () => { const b = 2; expect(b).toBe(2); });",
        "it('3', () => { const c = 3; expect(c).toBe(3); });",
        "it('4', () => { const d = 4; expect(d).toBe(4); });",
      ].join('\n'));
      const out = execFileSync('node', [tsScript, '--check-alibi', '--file', fourTests, '--min-tests', '4'], { encoding: 'utf8' });
      expect(out).toContain('Gate 3a godkänd');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
