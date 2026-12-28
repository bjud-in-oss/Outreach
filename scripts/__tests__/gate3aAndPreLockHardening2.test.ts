import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findGlobalMutationLines } from '../lib/gate3aSyntaxGuard.js';
import { createFas2ToolExecutor } from '../lib/fas2Tooling.js';
import {
  buildPreFailFirstTestReviewInstruction,
  verifyPostRepairTestTsc,
} from '../lib/fas2TestReview.js';

describe('Factory TDD: Kontroll 3 RAM-säkerhet, prod GLOBAL_MUTATION & Pre-Lock efter-tsc', () => {
  const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');

  it('1. tillåter toContain("1: import ...") i RAM-test men stoppar fn.toString() mot export function', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-src-'));
    try {
      const ok = path.join(tmp, 'ok.test.ts');
      fs.writeFileSync(ok, "import { it, expect } from 'vitest';\nit('ankare', () => { const out = '1: import { x } from \"y\";'; expect(out).toContain('1: import '); });\n");
      expect(execFileSync('node', [tsScript, '--check-alibi', '--file', ok], { encoding: 'utf8' })).toContain('Gate 3a godkänd');

      const bad = path.join(tmp, 'bad.test.ts');
      fs.writeFileSync(bad, "import { it, expect } from 'vitest';\nconst fn = () => 1;\nit('alibi', () => { expect(fn.toString()).toContain('export function'); });\n");
      expect(() => execFileSync('node', [tsScript, '--check-alibi', '--file', bad], { stdio: 'pipe' })).toThrow();
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('2. stoppar Object.assign/defineProperty på globalThis i prod men tillåter lokal Object.assign', () => {
    expect(findGlobalMutationLines('Object.assign(globalThis, { X: 1 });\nObject.defineProperty(window, "Y", { value: 2 });')).toEqual([1, 2]);
    expect(findGlobalMutationLines('const local = {}; Object.assign(local, { X: 1 });')).toEqual([]);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prod-glob-'));
    try {
      const tck = path.join(tmp, 'TCK-X.md');
      fs.writeFileSync(tck, '**Målfiler:** `src/features/path/engine/a.ts`\n');
      const exec = createFas2ToolExecutor(false, 'path', [], [], { value: false }, '', tck, tmp);
      expect(() => exec('save_code', {
        file_path: 'src/features/path/engine/a.ts',
        code: 'export const x = 1; Object.assign(globalThis, { x });',
      })).toThrow(/GLOBAL_MUTATION/);
      expect(exec('save_code', {
        file_path: 'src/features/path/engine/a.ts',
        code: 'export const a = Object.assign({}, { ok: true });',
      })).toContain('Fil sparad');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('3. verifyPostRepairTestTsc fångar kvarvarande TS2304 och regel 7 täcker super()-mismatch', () => {
    const tf = 'src/__tests__/transient_TCK-X.test.ts';
    const res = verifyPostRepairTestTsc(`${tf}(18,5): error TS2304: Cannot find name 'PortNekadError'.`, tf, ['src/features/path/engine/a.ts'], []);
    expect(res.ok).toBe(false);
    expect(res.hardErrors[0]).toContain('TS2304');
    expect(verifyPostRepairTestTsc('', tf, ['src/features/path/engine/a.ts'], []).ok).toBe(true);
    expect(buildPreFailFirstTestReviewInstruction()).toMatch(/7\..*super\(\.\.\.\)/i);
  });
});
