import { describe, it, expect } from 'vitest';
import {
  filterTestTscDiagnostics,
  buildPreFailFirstTestReviewInstruction,
  buildPreFailFirstTestReviewContext,
  buildPreFailFirstRepairPrompt,
} from '../lib/fas2TestReview.js';

describe('Factory TDD: Pre-Fail-First testgranskning (fas2TestReview)', () => {
  it('1. Greenfield: tillåter TS2307 på saknad ny målfil men stoppar TS2353 och externa paket', () => {
    const testFile = 'src/__tests__/transient_TCK-067A.test.ts';
    const sample = [
      'src/features/other/old.ts(4,1): error TS2304: Ignoreras annan fil',
      `${testFile}(5,8): error TS2307: Cannot find module '../features/path/engine/outerReconciliation'`,
      `${testFile}(12,9): error TS2353: 'generateContent' does not exist in type 'SessionAdapter'.`,
      `${testFile}(2,8): error TS2307: Cannot find module 'okant-paket'`,
    ].join('\n');
    const res = filterTestTscDiagnostics(
      sample,
      testFile,
      ['src/features/path/engine/outerReconciliation.ts'],
      ['src/features/path/engine/outerReconciliation.ts']
    );
    expect(res.hardErrors).toHaveLength(2);
    expect(res.hardErrors[0]).toContain('TS2353');
    expect(res.hardErrors[1]).toContain('okant-paket');
    expect(res.advisoryWarnings).toEqual([]);
  });

  it('2. Brownfield: tillåter TS2305 på målfil, stoppar TS2305 på grannfil, ger TS2353 som varning', () => {
    const testFile = 'src/__tests__/transient_TCK-067B.test.ts';
    const sample = [
      `${testFile}(3,10): error TS2305: Module '"../features/path/engine/pathOrchestrator"' has no exported member 'nyFn'.`,
      `${testFile}(4,10): error TS2305: Module '"../features/path/model/types"' has no exported member 'FakeType'.`,
      `${testFile}(9,5): error TS2353: 'nyOption' does not exist in type 'OrchestratorOptions'.`,
    ].join('\n');
    const res = filterTestTscDiagnostics(
      sample,
      testFile,
      ['src/features/path/engine/pathOrchestrator.ts'],
      []
    );
    expect(res.hardErrors).toHaveLength(1);
    expect(res.hardErrors[0]).toContain('FakeType');
    expect(res.advisoryWarnings).toHaveLength(1);
    expect(res.advisoryWarnings[0]).toContain('TS2353');
  });

  it('3. Semantisk granskningsinstruktion och radnumrerad kontext täcker de 3 testfällorna', () => {
    const instr = buildPreFailFirstTestReviewInstruction();
    expect(instr).toContain('INGEN');
    expect(instr).toMatch(/motsägelser/i);
    expect(instr).toMatch(/skiftlägeskänsliga/i);
    expect(instr).toMatch(/Fail-First/i);

    const ctx = buildPreFailFirstTestReviewContext(
      'Kontrakt: exakt signatur',
      'src/__tests__/transient_TCK-X.test.ts',
      "it('a', () => {\n  expect(x).toBe(1);\n});",
      { hardErrors: ['error TS2353'], advisoryWarnings: [] }
    );
    expect(ctx).toContain('1: it(\'a\', () => {');
    expect(ctx).toContain('2:   expect(x).toBe(1);');
    expect(ctx).toContain('error TS2353');
  });

  it('4. Punkt 5 fångar saknad negativ täckning utan stil-falsklarm och repairPrompt spärrar src/features/', () => {
    const instr = buildPreFailFirstTestReviewInstruction();
    expect(instr).toMatch(/5\..*negativ.*Mekanisk Acceptans/i);
    expect(instr).toMatch(/Klaga ALDRIG på stil/i);
    const repair = buildPreFailFirstRepairPrompt('src/__tests__/transient_X.test.ts', 'saknar .not.toContain');
    expect(repair).toContain('ADR-019');
    expect(repair).toContain('src/features/');
  });

  it('5. Täcker min/max, delfall, .trim()-radskift och friar strängliteral-fixtures', () => {
    const instr = buildPreFailFirstTestReviewInstruction();
    expect(instr).toMatch(/min\/max/i);
    expect(instr).toMatch(/6\..*delfall|console\.log/i);
    expect(instr).toMatch(/trim\(\)|toHaveLength/i);
    expect(instr).toMatch(/strängliteral|fixture/i);
    expect(instr).toMatch(/urvattnad|toBeGreaterThan/i);
  });
});
