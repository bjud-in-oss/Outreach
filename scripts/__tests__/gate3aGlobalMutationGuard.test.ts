import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';

describe('Factory TDD: Gate 3a AST-spärr mot global console/window-kapning', () => {
  const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');

  it('stoppar console.log- och globalThis-tilldelning men godkänner läsning och callback', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-glob-'));
    try {
      const badConsole = path.join(tmp, 'bad_console.test.ts');
      fs.writeFileSync(badConsole, "import { it, expect } from 'vitest';\nit('bad', () => { console.log = () => {}; expect(1 + 1).toBe(2); });\n");
      expect(() => execFileSync('node', [tsScript, '--check-alibi', '--file', badConsole], { stdio: 'pipe' })).toThrow();

      const badGlobal = path.join(tmp, 'bad_global.test.ts');
      fs.writeFileSync(badGlobal, "import { it, expect } from 'vitest';\nit('bad', () => { globalThis.fetch = async () => new Response(); expect(1 + 1).toBe(2); });\n");
      expect(() => execFileSync('node', [tsScript, '--check-alibi', '--file', badGlobal], { stdio: 'pipe' })).toThrow();

      const good = path.join(tmp, 'good.test.ts');
      fs.writeFileSync(good, "import { it, expect } from 'vitest';\nit('ok', () => { const out: string[] = []; const cb = (m: string) => out.push(m); cb('hej'); console.log('ok'); expect(out).toEqual(['hej']); });\n");
      const res = execFileSync('node', [tsScript, '--check-alibi', '--file', good], { encoding: 'utf8' });
      expect(res).toContain('Gate 3a godkänd');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});
