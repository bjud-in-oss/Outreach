import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findCommonJsRequireLines } from '../lib/gate3aSyntaxGuard.js';
import { isInvalidFailFirstOutput } from '../lib/fas2ContractHelpers.js';
import { parseTargetFilesFromHeader, assertFas2WriteScope } from '../lib/fas2ScopeGuard.js';
import { createFas2ToolExecutor, getRequiredFiles } from '../lib/fas2Tooling.js';
import { filterTestTscDiagnostics, buildPreFailFirstTestReviewContext } from '../lib/fas2TestReview.js';

describe('Synergi Factory TDD: ESM-require, delad Målfiler-parser & Pre-Lock-precision', () => {
  it('1. stoppar CommonJS require() i AST, Gate 3a, fas2Tooling och Fail-First utan falsklarm på text', () => {
    const clean = "// require('./kommentar')\nconst msg = \"använd aldrig require('x')\";\nexport const ok = 1;\n";
    expect(findCommonJsRequireLines(clean, 'ok.ts')).toEqual([]);
    const bad = "import { x } from './a';\nconst m = require('../features/mcp_bridge/tools/codePatchTools');\n";
    expect(findCommonJsRequireLines(bad, 'bad.test.ts')).toEqual([2]);
    expect(isInvalidFailFirstOutput("Error: Cannot find module '../x'\nRequire stack:\n- a.test.ts")).toBe(true);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'outreach-req-'));
    try {
      const tf = path.join(tmp, 'req.test.ts');
      fs.writeFileSync(tf, "import { it, expect } from 'vitest';\nit('a', () => { const m = require('./x'); expect(m).toBeDefined(); });\n");
      const tsBin = path.resolve(process.cwd(), 'scripts/drivers/ts.js');
      expect(() => execFileSync('node', [tsBin, '--check-alibi', '--file', tf], { stdio: 'pipe' })).toThrow();

      const execTool = createFas2ToolExecutor(false, 'demo', [], [], { value: false }, '', path.join(tmp, 'TCK-9.md'), tmp);
      expect(() => execTool('save_code', {
        file_path: 'src/features/demo/cjs.ts',
        code: "export const x = require('node:fs');\n",
      })).toThrow(/COMMONJS_REQUIRE_SPÄRR/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('2. parseTargetFilesFromHeader parsar Målfiler utan backticks och stoppar brödtext-fantomfiler i både scopeGuard & fas2Tooling', () => {
    const ticket = [
      '# TCK-DEMO',
      '**Målfiler:** src/features/demo/a.ts, src/features/demo/b.ts, public/manifest.webmanifest, public/icon.svg',
      '**Mekanisk Acceptans:**',
      '1. Testa sökvägen ./src/features/demo/phantom.ts som indata.',
    ].join('\n');

    expect(parseTargetFilesFromHeader(ticket)).toEqual([
      'src/features/demo/a.ts',
      'src/features/demo/b.ts',
      'public/manifest.webmanifest',
      'public/icon.svg',
    ]);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'outreach-malf-'));
    try {
      const tckPath = path.join(tmp, 'TCK-DEMO.md');
      fs.writeFileSync(tckPath, ticket, 'utf8');
      expect(getRequiredFiles(tckPath, false, 'demo')).toEqual([
        'src/features/demo/a.ts',
        'src/features/demo/b.ts',
        'public/manifest.webmanifest',
        'public/icon.svg',
      ]);
      expect(() =>
        assertFas2WriteScope('src/features/demo/phantom.ts', false, 'demo', tckPath, false, tmp)
      ).toThrow(/Målfiler/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('3. Pre-Lock friar brownfield TS2339 på anonym returtyp och undviker falsk 12K-trunkering', () => {
    const tf = 'src/__tests__/transient_TCK-084B.test.ts';
    const targets = ['src/features/mcp_bridge/tools/codePatchTools.ts', 'src/features/mcp_bridge/tools/codeWriteGuard.ts'];
    const missing = ['src/features/mcp_bridge/tools/codeWriteGuard.ts'];
    const ticket = 'Exakta Kontrakt: save_code, apply_code_patch, getFile';
    const testCode = [
      "import { createCodePatchToolHandlers } from '../features/mcp_bridge/tools/codePatchTools';",
      "import { McpServer } from '../features/mcp_bridge/server/mcpServer';",
    ].join('\n');
    const tscOut = [
      `${tf}(113,33): error TS2339: Property 'save_code' does not exist on type '{ apply_code_patch: (args: Record<string, unknown>) => Promise<unknown>; }'.`,
      `${tf}(50,5): error TS2353: Object literal may only specify known properties, and 'getFile' does not exist in type '{ a: number; }'.`,
      `${tf}(60,5): error TS2339: Property 'getFile' does not exist on type 'McpServer'.`,
    ].join('\n');

    const res = filterTestTscDiagnostics(tscOut, tf, targets, missing, ticket, testCode);
    expect(res.advisoryWarnings).toHaveLength(1);
    expect(res.advisoryWarnings[0]).toContain("Property 'save_code'");
    expect(res.hardErrors).toHaveLength(2);

    const medTest = Array(320).fill("const rad = '0123456789012345678901234567890123456789';").join('\n') + '\nconst SLUTMARKERING_OK = 1;';
    const ctxMed = buildPreFailFirstTestReviewContext('Kontrakt', tf, medTest, { hardErrors: [], advisoryWarnings: [] });
    expect(ctxMed).toContain('SLUTMARKERING_OK');

    const hugeTest = Array(650).fill("const rad = '0123456789012345678901234567890123456789';").join('\n');
    const ctxHuge = buildPreFailFirstTestReviewContext('Kontrakt', tf, hugeTest, { hardErrors: [], advisoryWarnings: [] });
    expect(ctxHuge).toContain('TRUNKERAD AV KONTEXTFÖNSTER');
  });
});
