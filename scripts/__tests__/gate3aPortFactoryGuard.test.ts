import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';

describe('Factory TDD: Gate 3a PORT_FACTORIES med --require-calls', () => {
  const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');

  it('godkänner portfabrik som krävs via --require-calls men spärrar övriga som mock', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-pf-'));
    try {
      const f = path.join(tmp, 'transient_TCK-999.test.ts');
      fs.writeFileSync(
        f,
        "import { it, expect } from 'vitest';\nimport { skapaBesiktningsport } from '../features/path';\nit('ok', () => { const p = skapaBesiktningsport({ inspekterare: async () => ({ godkand: true }) }); expect(typeof p).toBe('function'); });\n",
        'utf8'
      );
      expect(() =>
        execFileSync('node', [tsScript, '--check-alibi', '--file', f], { stdio: 'pipe' })
      ).toThrow();

      const out = execFileSync(
        'node',
        [tsScript, '--check-alibi', '--file', f, '--require-calls', 'skapaBesiktningsport'],
        { encoding: 'utf8' }
      );
      expect(out).toContain('Gate 3a godkänd');

      const f2 = path.join(tmp, 'transient_TCK-998.test.ts');
      fs.writeFileSync(
        f2,
        "import { it, expect } from 'vitest';\nimport { skapaBesiktningsport, skapaAvsiktsport } from '../features/path';\nit('bad', () => { skapaBesiktningsport({}); const a = skapaAvsiktsport({}); expect(a).toBeDefined(); });\n",
        'utf8'
      );
      expect(() =>
        execFileSync('node', [tsScript, '--check-alibi', '--file', f2, '--require-calls', 'skapaBesiktningsport'], { stdio: 'pipe' })
      ).toThrow();
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
