import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createFas2ToolExecutor } from '../lib/fas2Tooling.js';

describe('Factory TDD: Gate 3a oavvaktade async-assertions & NO_OP_PATCH', () => {
  const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');

  it('stoppar oavvaktad .rejects/.resolves/.then men godkänner await och return', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-async-'));
    try {
      const badRej = path.join(tmp, 'bad_rej.test.ts');
      fs.writeFileSync(badRej, "import { it, expect } from 'vitest';\nit('bad', () => { expect(Promise.reject(new Error('x'))).rejects.toThrow(); });\n");
      expect(() => execFileSync('node', [tsScript, '--check-alibi', '--file', badRej], { stdio: 'pipe' })).toThrow();

      const badThen = path.join(tmp, 'bad_then.test.ts');
      fs.writeFileSync(badThen, "import { it, expect } from 'vitest';\nit('bad', () => { Promise.resolve(1).then((v) => expect(v).toBe(1)); });\n");
      expect(() => execFileSync('node', [tsScript, '--check-alibi', '--file', badThen], { stdio: 'pipe' })).toThrow();

      const good = path.join(tmp, 'good.test.ts');
      fs.writeFileSync(good, "import { it, expect } from 'vitest';\nit('ok1', async () => { await expect(Promise.reject(new Error('x'))).rejects.toThrow(); });\nit('ok2', () => expect(Promise.resolve(1)).resolves.toBe(1));\n");
      const out = execFileSync('node', [tsScript, '--check-alibi', '--file', good], { encoding: 'utf8' });
      expect(out).toContain('Gate 3a godkänd');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('kastar NO_OP_PATCH (inte SEARCH_BLOCK_NOT_FOUND) när apply_patch inte ändrar något', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'noop-patch-'));
    try {
      const tck = path.join(tmp, 'TCK-Z.md');
      const f = path.join(tmp, 'src/features/path/engine/z.ts');
      fs.writeFileSync(tck, '**Målfiler:** `src/features/path/engine/z.ts`\n');
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, 'export const z = 1;\n');
      const exec = createFas2ToolExecutor(false, 'path', [], [], { value: false }, '', tck, tmp);
      expect(() => exec('apply_patch', {
        file_path: 'src/features/path/engine/z.ts',
        search_block: 'export const z = 1;',
        replace_block: 'export const z = 1;',
      })).toThrow(/NO_OP_PATCH/);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});
