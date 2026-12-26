import { describe, it, expect } from 'vitest';
import { inspectConstructionFiles } from '../engine/constructionInspector';

describe('transient_TCK-063B1 - AST and Policy Inspector', () => {
  it('1. Gate 2c in RAM with AST safety', () => {
    // Valid production file with real logged catch block and no violations
    const validFile = 'src/features/app/service.ts';
    const validCode = `
      try {
        console.log('doing work');
      } catch (err) {
        console.error(err);
      }
    `;
    const resultValid = inspectConstructionFiles({ [validFile]: validCode });
    expect(resultValid.violations).toEqual([]);
    expect(resultValid.godkand).toBe(true);

    // Production file with empty catch block
    const emptyCatchFile = 'src/service.ts';
    const emptyCatchCode = `
      try {
        doSomething();
      } catch (e) {
        // expected to fail
      }
    `;

    const resultEmptyCatchFalse = inspectConstructionFiles(
      { [emptyCatchFile]: emptyCatchCode },
      { isMaint: false }
    );
    expect(resultEmptyCatchFalse.godkand).toBe(false);
    expect(
      resultEmptyCatchFalse.violations.some((v) => v.rule === 'EMPTY_CATCH' && v.line === 4)
    ).toBe(true);

    const resultEmptyCatchTrue = inspectConstructionFiles(
      { [emptyCatchFile]: emptyCatchCode },
      { isMaint: true }
    );
    expect(resultEmptyCatchTrue.godkand).toBe(false);
    expect(
      resultEmptyCatchTrue.violations.some((v) => v.rule === 'EMPTY_CATCH' && v.line === 4)
    ).toBe(true);
  });

  it('2. Forbidden imports and FSD isolation via AST', () => {
    // Test importing forbidden packages and crossing FSD boundaries
    const authFile = 'src/features/auth/authService.ts';
    const authCode = `
      import { describe } from 'vitest';
      import { render } from '@testing-library/react';
      import fs from 'fs';
      import { billing } from '@/features/billing/service';
      import { bill } from '../billing/service';
      import { sharedUtil } from '../../shared/util';
      import { localUtil } from './localUtil';

      const dummy = 'import vitest from "vitest"';
    `;

    const result = inspectConstructionFiles({ [authFile]: authCode });
    expect(result.godkand).toBe(false);
    expect(
      result.violations.some((v) => v.rule === 'FORBIDDEN_IMPORT')
    ).toBe(true);
    expect(
      result.violations.some((v) => v.rule === 'FSD_BOUNDARY')
    ).toBe(true);
  });

  it('3. Line limits across the codebase', () => {
    const prodTsxLong = new Array(127).join('\n') + 'const a = 1;';
    const prodTsLong = new Array(252).join('\n') + 'const a = 1;';
    const testFileLong = new Array(352).join('\n') + 'it("test", () => {});';

    const resultLong = inspectConstructionFiles({
      'src/components/Comp.tsx': prodTsxLong,
      'scripts/deploy.ts': prodTsLong,
      'src/__tests__/test.test.ts': testFileLong,
    });
    expect(resultLong.godkand).toBe(false);

    const prodTsxValid = new Array(125).join('\n') + 'const a = 1;';
    const prodTsValid = new Array(250).join('\n') + 'const a = 1;';
    const testFileValid = new Array(280).join('\n') + 'it("test", () => {});';

    const resultValid = inspectConstructionFiles({
      'src/components/Comp.tsx': prodTsxValid,
      'scripts/deploy.ts': prodTsValid,
      'src/__tests__/test.test.ts': testFileValid,
    });
    expect(resultValid.violations).toEqual([]);
    expect(resultValid.godkand).toBe(true);
  });

  it('4. Target file scope isolation with separate test fixtures', () => {
    const files = {
      'src/features/demo/a.ts': 'export const a = 1;',
      'src/features/demo/b.ts': 'export const b = 2;',
      'src/features/demo/index.ts': 'export * from "./a";',
    };

    // (a) a.ts plus neighbor b.ts gives SCOPE_VIOLATION when isMaint is false
    const resA = inspectConstructionFiles(
      { 'src/features/demo/a.ts': files['src/features/demo/a.ts'], 'src/features/demo/b.ts': files['src/features/demo/b.ts'] },
      { allowedFiles: ['src/features/demo/a.ts'], isMaint: false }
    );
    expect(resA.godkand).toBe(false);
    expect(resA.violations.some((v) => v.rule === 'SCOPE_VIOLATION')).toBe(true);

    // (b) a.ts plus index.ts is valid when isMaint is false
    const resB = inspectConstructionFiles(
      { 'src/features/demo/a.ts': files['src/features/demo/a.ts'], 'src/features/demo/index.ts': files['src/features/demo/index.ts'] },
      { allowedFiles: ['src/features/demo/a.ts'], isMaint: false }
    );
    expect(resB.violations).toEqual([]);
    expect(resB.godkand).toBe(true);

    // (c) a.ts plus index.ts gives SCOPE_VIOLATION when isMaint is true
    const resC = inspectConstructionFiles(
      { 'src/features/demo/a.ts': files['src/features/demo/a.ts'], 'src/features/demo/index.ts': files['src/features/demo/index.ts'] },
      { allowedFiles: ['src/features/demo/a.ts'], isMaint: true }
    );
    expect(resC.godkand).toBe(false);
    expect(resC.violations.some((v) => v.rule === 'SCOPE_VIOLATION')).toBe(true);
  });
});
