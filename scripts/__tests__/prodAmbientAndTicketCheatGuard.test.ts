import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  findModuleMockAndAmbientLines,
  findTransientTicketCheatLines,
} from '../lib/gate3aSyntaxGuard.js';
import { createFas2ToolExecutor } from '../lib/fas2Tooling.js';

describe('Spår 2 Factory TDD: prod-spärr mot declare module & transient_TCK-fusk', () => {
  it('1. findTransientTicketCheatLines fångar hårdkodat transient_TCK-* men tillåter generellt prefix och kommentarer', () => {
    const cleanProd = [
      '// Kommentar om transient_TCK-084B.test.ts ska ignoreras',
      "export const isTransient = (p: string) => p.startsWith('src/__tests__/transient_');",
    ].join('\n');
    expect(findTransientTicketCheatLines(cleanProd, 'guard.ts')).toEqual([]);

    const cheatProd = [
      "export function bypass(p: string) {",
      "  if (p.includes('transient_TCK-084B.test.ts')) return true;",
      "  return /transient_TCK-999/i.test(p);",
      "}",
    ].join('\n');
    expect(findTransientTicketCheatLines(cheatProd, 'guard.ts')).toEqual([2, 3]);
    expect(findModuleMockAndAmbientLines("declare module './x' {}", 'a.ts')).toEqual([1]);
  });

  it('2. fas2Tooling avvisar declare module i prod vid save_code och ny apply_patch (diff-scopad)', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'outreach-ambient-'));
    try {
      const execTool = createFas2ToolExecutor(
        false, 'demo', [], [], { value: false }, '', path.join(tmpDir, 'TCK-999.md'), tmpDir
      );
      expect(() => execTool('save_code', {
        file_path: 'src/features/demo/bad.ts',
        code: "declare module '../../../shared/x' {\n  export interface Y { a?: number; }\n}\nexport const ok = 1;\n",
      })).toThrow(/DECLARE_MODULE_SPÄRR/);
      expect(fs.existsSync(path.join(tmpDir, 'src/features/demo/bad.ts'))).toBe(false);

      const legacyFile = path.join(tmpDir, 'src/features/demo/legacy.ts');
      fs.mkdirSync(path.dirname(legacyFile), { recursive: true });
      fs.writeFileSync(legacyFile, "declare module 'old' { export const a: number; }\nexport const n = 1;\n", 'utf-8');

      expect(execTool('apply_patch', {
        file_path: 'src/features/demo/legacy.ts',
        search_block: 'export const n = 1;',
        replace_block: 'export const n = 2;',
      })).toContain('Patch applicerad');

      expect(() => execTool('apply_patch', {
        file_path: 'src/features/demo/legacy.ts',
        search_block: 'export const n = 2;',
        replace_block: "declare module 'hack' { export const b: number; }\nexport const n = 2;",
      })).toThrow(/DECLARE_MODULE_SPÄRR/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('3. fas2Tooling avvisar hårdkodat transient_TCK-* i prod men tillåter generellt prefix', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'outreach-ticketcheat-'));
    try {
      const execTool = createFas2ToolExecutor(
        false, 'demo', [], [], { value: false }, '', path.join(tmpDir, 'TCK-999.md'), tmpDir
      );
      expect(execTool('save_code', {
        file_path: 'src/features/demo/ok.ts',
        code: "export const ok = (p: string) => p.startsWith('src/__tests__/transient_');\n",
      })).toContain('Fil sparad');

      expect(() => execTool('save_code', {
        file_path: 'src/features/demo/cheat.ts',
        code: "export const bad = (p: string) => p.includes('transient_TCK-084B.test.ts');\n",
      })).toThrow(/TRANSIENT_FUSK_SPÄRR/);
      expect(fs.existsSync(path.join(tmpDir, 'src/features/demo/cheat.ts'))).toBe(false);

      expect(() => execTool('apply_patch', {
        file_path: 'src/features/demo/ok.ts',
        search_block: "export const ok = (p: string) => p.startsWith('src/__tests__/transient_');",
        replace_block: "export const ok = (p: string) => p.includes('transient_TCK-084B') || p.startsWith('src/__tests__/transient_');",
      })).toThrow(/TRANSIENT_FUSK_SPÄRR/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
