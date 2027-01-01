import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { countLines, getLineLimitForFile } from '../lib/sizeGate.js';
import { extractRequiredCalls } from '../lib/fas2Loop.js';
import { synkaDomanBarrel } from '../lib/fas3Consolidation.js';

describe('Factory TDD: Parentesfri extractRequiredCalls & barrel-vakt mot dubbel export', () => {
  it('1. fångar exporterade funktioner utan parentes under ###-kontrakt men aldrig scheman/negerade ord', () => {
    const ticket = [
      '## Exakta Kontrakt',
      '### 1. helper.ts',
      '- `export function normalizeToolVfsPath(raw: string): string`',
      '- `export const createHandlers = (v: unknown) => v`',
      '- `export const VfsDefs: unknown[] = []`',
      '- `export function legacyFn(): void`',
      '**Mekanisk Acceptans:**',
      '1. `normalizeToolVfsPath` och `createHandlers` körs utan `VfsDefs` eller `outlineOnly`. Anropa aldrig `legacyFn`.',
    ].join('\n');
    expect(extractRequiredCalls(ticket)).toEqual(['normalizeToolVfsPath', 'createHandlers']);
    expect(extractRequiredCalls('**Mekanisk Acceptans:**\n1. Anropa `omprioriteraBatchQueue()` men ej `if (`')).toEqual(['omprioriteraBatchQueue']);
  });

  it('2. undviker dubbel export * när modul redan re-exporteras eller index.ts ändrats i Fas 2', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'barrel-guard-'));
    try {
      const dom = path.join(tmp, 'src', 'features', 'demo');
      fs.mkdirSync(path.join(dom, 'tools'), { recursive: true });
      fs.writeFileSync(path.join(dom, 'tools', 'helper.ts'), 'export function norm() { return 1; }\n', 'utf8');
      fs.writeFileSync(path.join(dom, 'tools', 'other.ts'), 'export function other() { return 2; }\n', 'utf8');
      fs.writeFileSync(path.join(dom, 'tools', 'main.ts'), "import { norm } from './helper';\nimport { other } from './other';\nexport { norm };\nexport const use = () => other();\n", 'utf8');
      fs.writeFileSync(path.join(dom, 'index.ts'), "export * from './tools/main.ts';\n", 'utf8');

      const afterIndirect = synkaDomanBarrel('demo', ['tools/helper', 'tools/other'], { rootDir: tmp });
      expect(afterIndirect).not.toContain('./tools/helper');
      expect(afterIndirect).toContain("export * from './tools/other';");

      fs.writeFileSync(path.join(dom, 'index.ts'), "export * from './tools/main.ts';\n", 'utf8');
      const afterSkipped = synkaDomanBarrel('demo', ['tools/other'], { rootDir: tmp, modifiedFiles: ['src/features/demo/index.ts'] });
      expect(afterSkipped).not.toContain('./tools/other');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    for (const rel of ['scripts/lib/fas2Loop.ts', 'scripts/lib/fas2ContractHelpers.ts', 'scripts/lib/fas3Consolidation.ts']) {
      expect(countLines(path.resolve(process.cwd(), rel))).toBeLessThanOrEqual(getLineLimitForFile(rel));
    }
  });
});
