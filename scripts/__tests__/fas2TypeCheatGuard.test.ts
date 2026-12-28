import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createFas2ToolExecutor } from '../lib/fas2Tooling.js';

describe('Factory TDD: Pre-write typfusk-spärr (as any & dubbelsidig cast)', () => {
  it('stoppar dubbelsidig typ-cast vid === och as any i save_code men godkänner ren kod', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'type-cheat-'));
    try {
      const tck = path.join(tmp, 'TCK-X.md');
      fs.writeFileSync(tck, '**Målfiler:** `src/features/path/engine/a.ts`\n');
      const exec = createFas2ToolExecutor(false, 'path', [], [], { value: false }, '', tck, tmp);
      expect(() => exec('save_code', {
        file_path: 'src/features/path/engine/a.ts',
        code: 'export const eq = (a: unknown, b: unknown) => (a as string) === (b as string);',
      })).toThrow(/TYPFUSK-SPÄRR/);
      expect(() => exec('save_code', {
        file_path: 'src/features/path/engine/a.ts',
        code: 'export const x = (1 as any);',
      })).toThrow(/TYPFUSK-SPÄRR/);
      expect(exec('save_code', {
        file_path: 'src/features/path/engine/a.ts',
        code: 'export const ok = (x: unknown) => (typeof x === "string" ? x : "as any");',
      })).toContain('Fil sparad');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('är diff-scopad i apply_patch: tillåter orörd historisk as any men stoppar nytillagd cast', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'type-cheat-bf-'));
    try {
      const tck = path.join(tmp, 'TCK-Y.md');
      const target = path.join(tmp, 'src/features/path/engine/bf.ts');
      fs.writeFileSync(tck, '**Målfiler:** `src/features/path/engine/bf.ts`\n');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, 'export const legacy = (1 as any);\nexport const v = 1;\n');
      const exec = createFas2ToolExecutor(false, 'path', [], [], { value: false }, '', tck, tmp);
      expect(() => exec('apply_patch', {
        file_path: 'src/features/path/engine/bf.ts',
        search_block: 'export const v = 1;',
        replace_block: 'export const v = (legacy as string) === ("1" as string);',
      })).toThrow(/TYPFUSK-SPÄRR/);
      expect(exec('apply_patch', {
        file_path: 'src/features/path/engine/bf.ts',
        search_block: 'export const v = 1;',
        replace_block: 'export const v = 2;',
      })).toContain('Patch applicerad');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
});
