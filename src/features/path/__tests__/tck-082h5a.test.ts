import { describe, it, expect } from 'vitest';
import { inspectConstructionFiles } from '../engine/constructionInspector';
import { normalizeVirtualPath } from '../engine/inMemoryTypeCheck';

describe('TCK-082H5A - Kontrollerad MODULÄR_EXPANSION', () => {
  it('skall triangulera positiv MODULÄR_EXPANSION när radtryck uppnås i allowedFiles', () => {
    // Fall A: 200-raders målfil i alpha har radtryck (>180), nya .ts-hjälpfilen godkänns
    const contentHighPressure = new Array(201).fill('// linje').join('\n');
    const contentReduced = new Array(120).fill('// linje').join('\n');
    const newHelperTs = [
      'import { normalizeVirtualPath } from "./inMemoryTypeCheck";',
      'export function helperAlpha() { return true; }',
      ...new Array(58).fill('// helper linje')
    ].join('\n');

    const filesAlpha = {
      'src/features/path/engine/constructionInspector.ts': contentReduced,
      'src/features/path/engine/helperAlpha.ts': newHelperTs
    };

    const previousFilesAlpha = {
      'src/features/path/engine/constructionInspector.ts': contentHighPressure
    };

    const resAlpha = inspectConstructionFiles(filesAlpha, {
      allowModularExpansion: true,
      activeDomain: 'path',
      allowedFiles: ['src/features/path/engine/constructionInspector.ts'],
      previousFiles: previousFilesAlpha
    });

    expect(resAlpha.godkand).toBe(true);
    expect(resAlpha.violations).toHaveLength(0);

    // Fall B: 100-raders .tsx-målfil i beta har radtryck (>90), nya .ts-hjälpfilen godkänns
    const tsxHighPressure = new Array(101).fill('// tsx linje').join('\n');
    const tsxReduced = new Array(70).fill('// tsx linje').join('\n');
    const newHelperBeta = [
      'export function helperBeta() { return 42; }',
      ...new Array(39).fill('// helper linje')
    ].join('\n');

    const filesBeta = {
      'src/features/path/ui/HostWorkspaceView.tsx': tsxReduced,
      'src/features/path/engine/helperBeta.ts': newHelperBeta
    };

    const previousFilesBeta = {
      'src/features/path/ui/HostWorkspaceView.tsx': tsxHighPressure
    };

    const resBeta = inspectConstructionFiles(filesBeta, {
      allowModularExpansion: true,
      activeDomain: 'path',
      allowedFiles: ['src/features/path/ui/HostWorkspaceView.tsx'],
      previousFiles: previousFilesBeta
    });

    expect(resBeta.godkand).toBe(true);
    expect(resBeta.violations).toHaveLength(0);
  });

  it('skall ge SCOPE_VIOLATION vid kringgående utan radtryck eller utan enabled flagga (Negativt Factory TDD)', () => {
    // Fall A: Inget radtryck (40 rader < 180) trots flagga
    const contentLowPressure = new Array(40).fill('// lågt tryck').join('\n');
    const newHelperLow = 'export const test = true;';

    const filesNoPressure = {
      'src/features/path/engine/constructionInspector.ts': contentLowPressure,
      'src/features/path/engine/helperNoPressure.ts': newHelperLow
    };

    const prevNoPressure = {
      'src/features/path/engine/constructionInspector.ts': contentLowPressure
    };

    const resNoPressure = inspectConstructionFiles(filesNoPressure, {
      allowModularExpansion: true,
      activeDomain: 'path',
      allowedFiles: ['src/features/path/engine/constructionInspector.ts'],
      previousFiles: prevNoPressure
    });

    expect(resNoPressure.godkand).toBe(false);
    expect(resNoPressure.violations.some((v) => v.rule === 'SCOPE_VIOLATION')).toBe(true);

    // Fall B: Radtryck finns (>180 rader), men flaggan allowModularExpansion saknas/false
    const contentHighPressure = new Array(201).fill('// högt tryck').join('\n');
    const filesNoFlag = {
      'src/features/path/engine/constructionInspector.ts': contentHighPressure,
      'src/features/path/engine/helperNoFlag.ts': newHelperLow
    };

    const prevNoFlag = {
      'src/features/path/engine/constructionInspector.ts': contentHighPressure
    };

    const resNoFlag = inspectConstructionFiles(filesNoFlag, {
      allowModularExpansion: false,
      activeDomain: 'path',
      allowedFiles: ['src/features/path/engine/constructionInspector.ts'],
      previousFiles: prevNoFlag
    });

    expect(resNoFlag.godkand).toBe(false);
    expect(resNoFlag.violations.some((v) => v.rule === 'SCOPE_VIOLATION')).toBe(true);
  });

  it('skall stoppa orörda grannfiler, korsdomäner, testfiler och MAINT-läge med SCOPE_VIOLATION', () => {
    const rootTarget = new Array(201).fill('// huvudmål').join('\n');
    const untouchedNeighbor = 'export function neighbor() {}';
    const otherDomainFile = 'export function crossDomain() {}';
    const testFileContent = 'import { describe, it } from "vitest"; describe("test", () => { it("test", () => {}); });';

    const previousFiles = {
      'src/features/path/engine/constructionInspector.ts': rootTarget,
      'src/features/path/engine/untouchedNeighbor.ts': untouchedNeighbor
    };

    // 1. Orörd granne ändras (redigeras i files utanför allowedSet)
    const resNeighbor = inspectConstructionFiles(
      {
        'src/features/path/engine/constructionInspector.ts': rootTarget,
        'src/features/path/engine/untouchedNeighbor.ts': 'export function neighbor() { return "edited"; }'
      },
      {
        allowModularExpansion: true,
        activeDomain: 'path',
        allowedFiles: ['src/features/path/engine/constructionInspector.ts'],
        previousFiles
      }
    );
    expect(resNeighbor.godkand).toBe(false);

    // 2. Korsdomän (t.ex. motesbryggan)
    const resCross = inspectConstructionFiles(
      {
        'src/features/path/engine/constructionInspector.ts': rootTarget,
        'src/features/motesbryggan_invite/utils/helper.ts': otherDomainFile
      },
      {
        allowModularExpansion: true,
        activeDomain: 'path',
        allowedFiles: ['src/features/path/engine/constructionInspector.ts'],
        previousFiles
      }
    );
    expect(resCross.godkand).toBe(false);

    // 3. Testfil under __tests__
    const resTest = inspectConstructionFiles(
      {
        'src/features/path/engine/constructionInspector.ts': rootTarget,
        'src/features/path/engine/__tests__/helper.test.ts': testFileContent
      },
      {
        allowModularExpansion: true,
        activeDomain: 'path',
        allowedFiles: ['src/features/path/engine/constructionInspector.ts'],
        previousFiles
      }
    );
    expect(resTest.godkand).toBe(false);

    // 4. MAINT-läge
    const resMaint = inspectConstructionFiles(
      {
        'src/features/path/engine/constructionInspector.ts': rootTarget,
        'src/features/path/engine/helperMaint.ts': 'export const x = 1;'
      },
      {
        isMaint: true,
        allowModularExpansion: true,
        activeDomain: 'path',
        allowedFiles: ['src/features/path/engine/constructionInspector.ts'],
        previousFiles
      }
    );
    expect(resMaint.godkand).toBe(false);
  });

  it('skall behålla oförminskade AST-kvalitetsgrindar på tillåtna nya hjälpfiler', () => {
    const rootTarget = new Array(201).fill('// högt tryck').join('\n');
    const newHelperWithViolations = [
      'export function badHelper() {',
      '  try {',
      '  } catch (e) {',
      '  }',
      '  return ({} as any);',
      '}'
    ].join('\n');

    const files = {
      'src/features/path/engine/constructionInspector.ts': rootTarget,
      'src/features/path/engine/badHelper.ts': newHelperWithViolations
    };

    const previousFiles = {
      'src/features/path/engine/constructionInspector.ts': rootTarget
    };

    const res = inspectConstructionFiles(files, {
      allowModularExpansion: true,
      activeDomain: 'path',
      allowedFiles: ['src/features/path/engine/constructionInspector.ts'],
      previousFiles
    });

    expect(res.godkand).toBe(false);
    const rules = res.violations.map((v) => v.rule);
    expect(rules).toContain('EMPTY_CATCH');
    expect(rules).toContain('TYPE_CHEAT');
    expect(rules).not.toContain('SCOPE_VIOLATION');
  });
});
