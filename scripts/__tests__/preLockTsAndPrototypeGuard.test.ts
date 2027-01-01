import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { countLines, getLineLimitForFile } from '../lib/sizeGate.js';
import { filterTestTscDiagnostics } from '../lib/fas2TestReview.js';
import { findGlobalMutationLines } from '../lib/gate3aSyntaxGuard.js';

describe('Factory TDD: Pre-Lock index.ts/TS2430 & AST .prototype-kapningsspärr', () => {
  it('1. behandlar grönfältsbiljett med befintlig index.ts som non-brownfield och stoppar alltid TS2430/TS2320', () => {
    const testFile = 'src/__tests__/transient_TCK-084A.test.ts';
    const targets = ['src/features/mcp_bridge/tools/a.ts', 'src/features/mcp_bridge/index.ts'];
    const missing = ['src/features/mcp_bridge/tools/a.ts'];
    const tscOut = [
      `${testFile}(2,1): error TS2307: Cannot find module '../features/mcp_bridge/tools/a'`,
      `${testFile}(10,11): error TS2430: Interface 'ExecServer' incorrectly extends interface 'McpServer'.`,
      `${testFile}(18,5): error TS2345: Argument of type 'number' is not assignable to parameter of type 'string'.`,
    ].join('\n');
    const rGreen = filterTestTscDiagnostics(tscOut, testFile, targets, missing);
    expect(rGreen.hardErrors).toHaveLength(2);
    expect(rGreen.hardErrors.join('\n')).toContain('TS2430');
    expect(rGreen.hardErrors.join('\n')).toContain('TS2345');

    const rBrown = filterTestTscDiagnostics(tscOut, testFile, ['src/features/mcp_bridge/tools/existing.ts'], []);
    expect(rBrown.hardErrors.join('\n')).toContain('TS2430');
    expect(rBrown.advisoryWarnings.join('\n')).toContain('TS2345');
  });

  it('2. stoppar .prototype-kapning i findGlobalMutationLines men tillåter vanlig kod under 250 rader', () => {
    const bad = [
      'import { McpServer } from "../server/mcpServer";',
      'McpServer.prototype.handleJsonRpcRequest = async () => ({ jsonrpc: "2.0", id: 1 });',
      'Object.defineProperty(McpServer.prototype, "x", { value: 1 });',
      'Object.assign(McpServer.prototype, { y: 2 });',
    ].join('\n');
    expect(findGlobalMutationLines(bad, 'src/features/mcp_bridge/tools/a.ts')).toEqual([2, 3, 4]);
    expect(findGlobalMutationLines('const cfg = { prototype: 1 }; cfg.prototype = 2;', 'src/features/mcp_bridge/tools/a.ts')).toEqual([]);

    for (const rel of ['scripts/lib/fas2TestReview.ts', 'scripts/lib/gate3aSyntaxGuard.js']) {
      expect(countLines(path.resolve(process.cwd(), rel))).toBeLessThanOrEqual(getLineLimitForFile(rel));
    }
  });
});
