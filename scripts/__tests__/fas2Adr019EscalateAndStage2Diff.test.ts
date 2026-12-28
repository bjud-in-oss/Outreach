import { describe, it, expect } from 'vitest';
import { createInnerRepairToolGuard } from '../lib/fas2Recovery.js';
import { buildDiagnosticsStage2Anchor } from '../lib/channelRunner.js';

describe('Factory TDD: ADR-019 testbugg-eskalering & Kanal 2 GIT DIFF', () => {
  it('1. spärrar prod-fusk efter försök på transient testfil och flaggar direkt 5-Varför-eskalering', () => {
    const prodWrites: string[] = [];
    const baseTool = (name: string, args: any) => {
      if (name === 'apply_patch' || name === 'save_code') prodWrites.push(args.file_path);
      return 'ok';
    };

    const g1 = createInnerRepairToolGuard(baseTool, 'src/__tests__/transient_TCK-X.test.ts', true);
    expect(() => g1.tool('apply_patch', { file_path: 'src/__tests__/transient_TCK-X.test.ts' })).toThrow(/TESTBUGG_ESKALERA/);
    expect(g1.isTestBugSuspected()).toBe(true);
    expect(() => g1.tool('apply_patch', { file_path: 'src/features/path/engine/pathOrchestrator.ts' })).toThrow(/TESTBUGG_ESKALERA/);
    expect(prodWrites).toEqual([]);
    expect(g1.isMutated()).toBe(false);
  });
  it('2. tillåter vanlig prod-patch utan testfilsförsök och delegerar vid förbrukad återöppning', () => {
    const writes: string[] = [];
    const baseTool = (name: string, args: any) => {
      writes.push(`${name}:${args.file_path}`);
      return 'ok';
    };

    const gOk = createInnerRepairToolGuard(baseTool, 'src/__tests__/transient_TCK-X.test.ts', true);
    expect(gOk.tool('apply_patch', { file_path: 'src/features/path/engine/a.ts' })).toBe('ok');
    expect(gOk.isMutated()).toBe(true);
    expect(gOk.isTestBugSuspected()).toBe(false);

    const gUsed = createInnerRepairToolGuard(baseTool, 'src/__tests__/transient_TCK-X.test.ts', false);
    expect(gUsed.tool('apply_patch', { file_path: 'src/__tests__/transient_TCK-X.test.ts' })).toBe('ok');
    expect(gUsed.isTestBugSuspected()).toBe(false);
  });

  it('3. skickar alltid KÄLLKONTEXT & GIT DIFF vidare in i 5-Varför Kanal 2', () => {
    const anchor2 = buildDiagnosticsStage2Anchor(
      'FAIL rad 213',
      'Hypotes 1-3',
      '--- GIT DIFF (ÄNDRAT I FAS 2) ---\n+ adapter.skicka = hack;',
      '## ADR-019'
    );
    expect(anchor2).toContain('FELLOGG:\nFAIL rad 213');
    expect(anchor2).toContain('ANALYS FRÅN SESSION 1:\nHypotes 1-3');
    expect(anchor2).toContain('GIT DIFF (ÄNDRAT I FAS 2)');
    expect(anchor2).toContain('+ adapter.skicka = hack;');
    expect(anchor2).toContain('## ADR-019');
  });
});
