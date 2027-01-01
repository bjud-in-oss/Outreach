import { describe, it, expect } from 'vitest';
import { filterTestTscDiagnostics } from '../lib/fas2TestReview.js';
import {
  assertNoTestBugOrAbort,
  isConfirmedTestBug,
  hasConfirmedTransientTestBug,
} from '../lib/fas2Recovery.js';

describe('Synergi Factory TDD: Pre-Lock skrivskyddade typer & bisats-säker TESTBUGG-tolkning', () => {
  it('1. filterTestTscDiagnostics gör TS2353/TS2339 på icke-måltyper och anonyma objekttyper till hardErrors i brownfield', () => {
    const testFile = 'src/__tests__/transient_TCK-084B.test.ts';
    const targets = [
      'src/features/mcp_bridge/contracts/mcpSchema.ts',
      'src/features/mcp_bridge/tools/codeWriteGuard.ts',
      'src/features/mcp_bridge/tools/codePatchTools.ts',
    ];
    const missing = ['src/features/mcp_bridge/tools/codeWriteGuard.ts'];
    const ticket = 'VfsCodeWritePort har getFile och newField. McpServer används.';
    const testCode = [
      "import { CodeWriteScopePolicy } from '../features/mcp_bridge/contracts/mcpSchema';",
      "import { McpServer } from '../features/mcp_bridge/server/mcpServer';",
      "import type { IMcpDriveStore } from '../shared/contracts/mcpToolContracts';",
      "import { BarrelType } from '../features/mcp_bridge';",
    ].join('\n');
    const tscOut = [
      `${testFile}(45,10): error TS2353: Object literal may only specify known properties, and 'getFile' does not exist in type 'IMcpDriveStore & { setFile?: (p: string) => void; }'.`,
      `${testFile}(52,5): error TS2339: Property 'getFile' does not exist on type 'McpServer'.`,
      `${testFile}(60,5): error TS2353: Object literal may only specify known properties, and 'getFile' does not exist in type '{ a: number; }'.`,
      `${testFile}(70,5): error TS2353: Object literal may only specify known properties, and 'newField' does not exist in type 'CodeWriteScopePolicy'.`,
      `${testFile}(75,5): error TS2353: Object literal may only specify known properties, and 'newField' does not exist in type 'BarrelType'.`,
    ].join('\n');

    const res = filterTestTscDiagnostics(tscOut, testFile, targets, missing, ticket, testCode);
    expect(res.hardErrors).toHaveLength(3);
    expect(res.hardErrors.join('\n')).toContain('IMcpDriveStore');
    expect(res.hardErrors.join('\n')).toContain('McpServer');
    expect(res.hardErrors.join('\n')).toContain('{ a: number; }');
    expect(res.advisoryWarnings).toHaveLength(2);
    expect(res.advisoryWarnings.join('\n')).toContain('CodeWriteScopePolicy');
    expect(res.advisoryWarnings.join('\n')).toContain('BarrelType');
  });

  it('2. assertNoTestBugOrAbort och hasConfirmedTransientTestBug fångar TESTBUGG efter negerad bisats utan falsklarm', () => {
    const realTCK084B =
      'Eftersom baskontraktet inte heller definierar denna metod uppstår ett typfel, vilket gör detta till en ren TESTBUGG.';
    expect(isConfirmedTestBug(realTCK084B)).toBe(true);
    expect(() => assertNoTestBugOrAbort(realTCK084B)).toThrow(/TESTBUGG_ABORT/);

    const transientSubclause =
      'I transient_TCK-084B.test.ts saknas getFile i typen, vilket gör detta till en ren TESTBUGG.';
    expect(hasConfirmedTransientTestBug(transientSubclause)).toBe(true);

    expect(isConfirmedTestBug('Detta är inte en ren TESTBUGG.')).toBe(false);
    expect(isConfirmedTestBug('Ingen TESTBUGG föreligger, utan ett kodfel.')).toBe(false);
    expect(isConfirmedTestBug('Hypotesen om TESTBUGG avvisas, eftersom koden är fel.')).toBe(false);
    expect(hasConfirmedTransientTestBug('I transient_TCK-084B.test.ts finns ingen TESTBUGG.')).toBe(false);
  });
});
