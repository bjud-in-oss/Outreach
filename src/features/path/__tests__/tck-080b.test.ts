import { inspectTestAlibis } from '../engine/alibiInspector';
import { describe, it, expect } from 'vitest';

describe('TCK-080B alibiInspector AST validation', () => {
  it('verifies string literal safety against false alarms', () => {
    const testKod = `
      describe('safe suite', () => {
        it('has a string with forbidden words', () => {
          const str = "we do not execute fs.readFileSync or vi.fn here";
          expect(str).toContain('fs.readFileSync');
        });
      });
    `;
    const result = inspectTestAlibis(testKod);
    expect(result.violations).toEqual([]);
    expect(result.godkand).toBe(true);
    expect(result.testCaseCount).toBe(1);
  });

  it('detects actual alibi, process, matcher, and type errors', () => {
    const codeFs = `
      it('uses fs', () => {
        fs.readFileSync('file.txt');
      });
    `;
    const resFs = inspectTestAlibis(codeFs);
    expect(resFs.godkand).toBe(false);
    expect(resFs.violations.length).toBeGreaterThan(0);

    const codeVifn = `
      it('spies', () => {
        vi.fn();
      });
    `;
    const resVifn = inspectTestAlibis(codeVifn);
    expect(resVifn.godkand).toBe(false);
    expect(resVifn.violations.length).toBeGreaterThan(0);

    const codeProcess = `
      it('exits', () => {
        process.exit(1);
      });
    `;
    const resProcess = inspectTestAlibis(codeProcess);
    expect(resProcess.godkand).toBe(false);
    expect(resProcess.violations.length).toBeGreaterThan(0);

    const codeMatcher = `
      it('bad matcher', () => {
        expect(div).toBeInTheDocument();
      });
    `;
    const resMatcher = inspectTestAlibis(codeMatcher);
    expect(resMatcher.godkand).toBe(false);
    expect(resMatcher.violations.length).toBeGreaterThan(0);

    const codeAny = `
      const x = payload as any;
    `;
    const resAny = inspectTestAlibis(codeAny);
    expect(resAny.godkand).toBe(false);
    expect(resAny.violations.length).toBeGreaterThan(0);
  });

  it('enforces 0-test barrier and minTests option', () => {
    const emptyCode = `
      describe('empty', () => {});
    `;
    const resEmpty = inspectTestAlibis(emptyCode);
    expect(resEmpty.godkand).toBe(false);
    expect(resEmpty.testCaseCount).toBe(0);

    const oneTestCode = `
      it('one test', () => {});
    `;
    const resMinFail = inspectTestAlibis(oneTestCode, { minTests: 2 });
    expect(resMinFail.godkand).toBe(false);

    const twoTestCode = `
      it('test 1', () => {});
      it('test 2', () => {});
    `;
    const resMinPass = inspectTestAlibis(twoTestCode, { minTests: 2 });
    expect(resMinPass.violations).toEqual([]);
    expect(resMinPass.godkand).toBe(true);
  });

  it('validates requiredCalls with anti-shadowing', () => {
    const opts = { requiredCalls: ['runCheck'] };

    const missingCall = `
      function helper() {}
    `;
    const resMissing = inspectTestAlibis(missingCall, opts);
    expect(resMissing.godkand).toBe(false);

    const shadowedCall = `
      function runCheck() { dummy; }
    `;
    const resShadowed = inspectTestAlibis(shadowedCall, opts);
    expect(resShadowed.godkand).toBe(false);

    const importedAndCalled = `
      import { runCheck } from './checker';
      runCheck();
    `;
    const resValid = inspectTestAlibis(importedAndCalled, opts);
    expect(resValid.violations).toEqual([]);
    expect(resValid.godkand).toBe(true);
  });
});
