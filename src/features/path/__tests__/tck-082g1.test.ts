import { describe, it, expect } from 'vitest';
import { inspectConstructionFiles } from '../engine/constructionInspector';

describe('TCK-082G1 GLOBAL_MUTATION inspection', () => {
  it('fails new production files with direct and object-based global mutations across multiple file paths', () => {
    const file1Path = 'src/features/path/components/NewProd1.ts';
    const file1Content = `export function initProd() {
  console.log = () => {};
  window.myGlobalVar = 42;
  globalThis.anotherVar = 'test';
  Object.assign(console, { debug: () => {} });
  Object.defineProperty(window, 'immutableFlag', { value: true });
  Object.defineProperties(globalThis, { prop1: { value: 1 } });
}
`;

    const file2Path = 'src/features/path/engine/NewProd2.ts';
    const file2Content = `export const setupEnv = () => {
  window.customConfig = {};
  Object.assign(globalThis, { injected: true });
};
`;

    const files = {
      [file1Path]: file1Content,
      [file2Path]: file2Content
    };

    const result = inspectConstructionFiles(files);

    expect(result.godkand).toBe(false);
    const violations = result.violations.filter(v => v.rule === 'GLOBAL_MUTATION');
    expect(violations.length).toBe(8);
  });

  it('passes safe production code and ignores test files under __tests__', () => {
    const safeProdPath = 'src/features/path/services/SafeService.ts';
    const safeProdContent = `export function loadData() {
  const val = window.location.href;
  const localObj = {};
  Object.assign(localObj, { temp: 123 });
  const scriptContent = "window.globalVar = 'danger';";
  return { val, scriptContent };
}
`;

    const testFilePath = 'src/features/path/engine/__tests__/SafeEngine.test.ts';
    const testFileContent = `import { describe, it, expect } from 'vitest';
describe('Safe Engine', () => {
  it('reads global safely', () => {
    const loc = window.location.href;
    expect(typeof loc).toBe('string');
  });
});
`;

    const files = {
      [safeProdPath]: safeProdContent,
      [testFilePath]: testFileContent
    };

    const result = inspectConstructionFiles(files);

    expect(result.godkand).toBe(true);
    expect(result.violations.length).toBe(0);
  });

  it('validates diff-scopad brownfield code without false alarms on historical mutations while flagging new ones', () => {
    const brownfieldPath = 'src/features/path/engine/Brownfield.ts';
    const historicalContent = `export function process() {
  window.legacyGlobal = 1;
  try {
    doSomething();
  } catch {}
  const x = "foo" as unknown as any;
}
`;

    const modifiedContent = `export function process() {
  window.legacyGlobal = 1;
  window.newGlobal = 2;
  try {
    doSomething();
  } catch {}
  const x = "foo" as unknown as any;
  const y = "bar" as unknown as any;
}
`;

    const previousFiles = {
      [brownfieldPath]: historicalContent
    };

    const currentFiles = {
      [brownfieldPath]: modifiedContent
    };

    const result = inspectConstructionFiles(currentFiles, { previousFiles });

    expect(result.godkand).toBe(false);
    const globalMutations = result.violations.filter(v => v.rule === 'GLOBAL_MUTATION');
    expect(globalMutations.length).toBe(1);
    expect(globalMutations[0].line).toBe(3);

    const emptyCatches = result.violations.filter(v => v.rule === 'EMPTY_CATCH');
    expect(emptyCatches.length).toBe(1);
  });
});
