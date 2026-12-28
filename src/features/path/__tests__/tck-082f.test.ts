import { describe, it, expect } from 'vitest';
import { findTypeCheatIssues } from '../engine/constructionInspector';
import { inspectConstructionFiles } from '../engine/constructionInspector';

describe('transient_TCK-082F - TYPE_CHEAT hermetic AST verification', () => {
  it('detects as any with exact 1-based line number', () => {
    const codeLines = [
      'const x: any = foo as any;',
      'const y = 42;'
    ];
    const issues = findTypeCheatIssues(codeLines.join('\n'), 'src/features/path/foo.ts');
    expect(issues).toEqual([
      { line: 1, message: expect.stringContaining('any') }
    ]);
  });

  it('detects type assertions with AnyKeyword like <any>', () => {
    const codeLines = [
      'const a = <any>foo;',
      'const b = 10;'
    ];
    const issues = findTypeCheatIssues(codeLines.join('\n'), 'src/features/path/foo.ts');
    expect(issues).toEqual([
      { line: 1, message: expect.stringContaining('any') }
    ]);
  });

  it('detects doubled-sided type casts on binary operators with exact line numbers', () => {
    const codeLines = [
      '// line 1',
      'const eq = (a as string) === (b as number);',
      'const ok = a === b;'
    ];
    const issues = findTypeCheatIssues(codeLines.join('\n'), 'src/features/path/foo.ts');
    expect(issues).toEqual([
      { line: 2, message: expect.any(String) }
    ]);
  });

  it('returns empty list for regular code and string literals containing the words as any', () => {
    const codeLines = [
      'const str = "this is as any string literal";',
      'const normal = 1 + 2;'
    ];
    const issues = findTypeCheatIssues(codeLines.join('\n'), 'src/features/path/foo.ts');
    expect(issues).toEqual([]);
  });

  it('production check without previousFiles stops new file with as any or doubled-sided cast', () => {
    const codeLines = [
      'const val = bar as any;'
    ];
    const res = inspectConstructionFiles({
      'src/features/path/bad.ts': codeLines.join('\n')
    });
    expect(res.godkand).toBe(false);
    expect(res.violations).toEqual([
      {
        file: 'src/features/path/bad.ts',
        rule: 'TYPE_CHEAT',
        line: 1,
        message: expect.any(String)
      }
    ]);
  });

  it('production check approves clean production code and test file under __tests__', () => {
    const prodContent = ['const x = 5;'].join('\n');
    const testContent = ['it("allows as any in test", () => { const a = foo as any; expect(a).toBeDefined(); });'].join('\n');

    const resProd = inspectConstructionFiles({
      'src/features/path/clean.ts': prodContent
    });
    expect(resProd.violations.filter((v) => v.rule === 'TYPE_CHEAT')).toEqual([]);
    expect(resProd.violations).toEqual([]);

    const resTest = inspectConstructionFiles({
      'src/__tests__/testFile.test.ts': testContent
    });
    expect(resTest.godkand).toBe(true);
    expect(resTest.violations).toEqual([]);
  });

  it('diff-scoped check approves brownfield file keeping historical as any and rejects new TYPE_CHEAT', () => {
    const oldContent = ['const legacy = foo as any;'].join('\n');
    const modifiedBrownfield = [
      'const legacy = foo as any;',
      'const updated = 123;'
    ].join('\n');
    const newCheatContent = [
      'const legacy = foo as any;',
      'const broken = bar as any;'
    ].join('\n');

    const prevMap = {
      'src/features/path/brownfield.ts': oldContent
    };

    const resBrownfield = inspectConstructionFiles(
      { 'src/features/path/brownfield.ts': modifiedBrownfield },
      { previousFiles: prevMap }
    );
    expect(resBrownfield.godkand).toBe(true);
    expect(resBrownfield.violations.filter((v) => v.rule === 'TYPE_CHEAT')).toEqual([]);

    const resBroken = inspectConstructionFiles(
      { 'src/features/path/brownfield.ts': newCheatContent },
      { previousFiles: prevMap }
    );
    expect(resBroken.godkand).toBe(false);
    expect(resBroken.violations.find((v) => v.rule === 'TYPE_CHEAT')).toMatchObject({
      file: 'src/features/path/brownfield.ts',
      rule: 'TYPE_CHEAT',
      line: 2
    });
  });

  it('preserves existing gates such as EMPTY_CATCH without false TYPE_CHEAT errors', () => {
    const codeLines = [
      'try { doSomething(); } catch (e) {}'
    ];
    const res = inspectConstructionFiles({
      'src/features/path/catchError.ts': codeLines.join('\n')
    });
    expect(res.godkand).toBe(false);
    expect(res.violations.some((v) => v.rule === 'EMPTY_CATCH')).toBe(true);
    expect(res.violations.every((v) => v.rule !== 'TYPE_CHEAT')).toBe(true);
  });
});
