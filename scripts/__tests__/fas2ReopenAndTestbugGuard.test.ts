import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { countLines, getLineLimitForFile } from '../lib/sizeGate.js';
import { assertNoTestBugOrAbort, hasConfirmedTransientTestBug, hanteraTestbuggAteroppning, RecoveryState } from '../lib/fas2Recovery.js';
import { rebuildAfterTestReopenIfNeeded } from '../lib/fas2Loop.js';

describe('Factory TDD: Kedjad TESTBUGG-filtrering & full 1/1-omkonstruktion', () => {
  it('1. ignorerar prod-pekande TESTBUGG (inkl. referensparentes) men fångar äkta testbugg', () => {
    expect(() => assertNoTestBugOrAbort('Bedömning: **TESTBUGG** i målfilen src/features/mcp_bridge/tools/vfsOutlineHelper.ts.')).not.toThrow();
    expect(() => assertNoTestBugOrAbort('Detta är en TESTBUGG i implementationen (vfsOutlineHelper.ts).')).not.toThrow();
    expect(() => assertNoTestBugOrAbort('TESTBUGG i src/features/mcp_bridge/tools/vfsOutlineHelper.ts (jfr transient_TCK-084A.test.ts).')).not.toThrow();
    expect(() => assertNoTestBugOrAbort('TESTBUGG i vfsOutlineHelper.ts.')).not.toThrow();
    expect(hasConfirmedTransientTestBug('TESTBUGG i källkoden för transient_TCK-084A.test.ts.')).toBe(false);
    expect(() => assertNoTestBugOrAbort('TESTBUGG i src/__tests__/transient_TCK-084A.test.ts mot målfilen src/features/mcp_bridge/tools/a.ts.')).toThrow(/TESTBUGG_ABORT/);
    expect(() => assertNoTestBugOrAbort('TESTBUGG i src/features/mcp_bridge/__tests__/vfs.test.ts.')).toThrow(/TESTBUGG_ABORT/);
    expect(() => assertNoTestBugOrAbort('TESTBUGG i testfilen mot vfsOutlineHelper.ts.')).toThrow(/TESTBUGG_ABORT/);
    expect(hasConfirmedTransientTestBug('Bekräftad TESTBUGG i transient_TCK-084A.test.ts.')).toBe(true);
  });

  it('2. kedjar hanteraTestbuggAteroppning -> rebuildAfterTestReopenIfNeeded med reparerat test & max-1-spärr', async () => {
    const testPath = 'src/__tests__/transient_TCK-084A.test.ts';
    const state: RecoveryState = { innerAttempts: 3, reversals: 1, stagnantCount: 1, testReopenCount: 0 };
    const modified = ['src/features/mcp_bridge/tools/vfsOutlineHelper.ts', 'src/features/mcp_bridge/index.ts', testPath];
    let reopenCalls = 0, rebuildCalls = 0, seenSnippet = '';

    const prev0 = state.testReopenCount || 0;
    const falseReopen = await hanteraTestbuggAteroppning(state, 'TESTBUGG i målfilen src/features/mcp_bridge/tools/vfsOutlineHelper.ts.', 'FAIL', async () => { reopenCalls++; });
    expect(falseReopen).toBe(false);
    expect(await rebuildAfterTestReopenIfNeeded(prev0, state.testReopenCount || 0, modified, testPath, async () => { rebuildCalls++; }, () => 'EJ_LÄST')).toBe(false);
    expect([reopenCalls, rebuildCalls, modified.length]).toEqual([0, 0, 3]);

    const prev1 = state.testReopenCount || 0;
    const realReopen = await hanteraTestbuggAteroppning(state, 'Bekräftad TESTBUGG i transient_TCK-084A.test.ts.', 'FAIL', async () => { reopenCalls++; });
    expect(realReopen).toBe(true);
    expect([state.testReopenCount, state.innerAttempts, state.stagnantCount]).toEqual([1, 0, 0]);
    const rebuilt = await rebuildAfterTestReopenIfNeeded(prev1, state.testReopenCount || 0, modified, testPath, async (snip) => { rebuildCalls++; seenSnippet = snip || ''; }, () => 'expect(out).toBe("L1: # Titel");');
    expect(rebuilt).toBe(true);
    expect([reopenCalls, rebuildCalls, modified]).toEqual([1, 1, [testPath]]);
    expect(seenSnippet).toContain('L1: # Titel');

    await expect(hanteraTestbuggAteroppning(state, 'Ny TESTBUGG i transient_TCK-084A.test.ts.', 'FAIL', async () => { reopenCalls++; })).rejects.toThrow(/TESTBUGG_ABORT/);
    for (const rel of ['scripts/lib/fas2Recovery.ts', 'scripts/lib/fas2Loop.ts']) {
      expect(countLines(path.resolve(process.cwd(), rel))).toBeLessThanOrEqual(getLineLimitForFile(rel));
    }
  });
});
