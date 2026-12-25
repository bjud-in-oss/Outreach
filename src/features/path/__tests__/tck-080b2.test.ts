import { inspectTestAlibis } from '../engine/alibiInspector';

describe('TCK-080B2 - AlibiInspector AST Upgrade Tests', () => {
  it('Mekanisk Acceptans 1: Strängliteral-säkerhet mot falsklarm', () => {
    const validTestCode = `
      describe('String literal safety', () => {
        it('should ignore strings containing fs.readFileSync and vi.fn and expect(true).to.be.true', () => {
          const fakeCode = "const x = 'fs.readFileSync'; const y = vi.fn(); console.log('expect(true).to.be.true');";
          expect(fakeCode).toBeDefined();
        });
      });
    `;
    const result = inspectTestAlibis(validTestCode, { filePath: 'string_safety.test.ts' });
    expect(result.violations).toEqual([]);
    expect(result.godkand).toBe(true);
    expect(result.testCaseCount).toBe(1);
  });

  it('Mekanisk Acceptans 2: Verkliga alibi-, process-, matcher- och typfel i AST', () => {
    const fsCode = `it('fails on fs.readFileSync', () => { const data = fs.readFileSync('file.txt'); });`;
    expect(inspectTestAlibis(fsCode).godkand).toBe(false);

    const viCode = `it('fails on vi.fn without anchor', () => { const fn = vi.fn(); });`;
    expect(inspectTestAlibis(viCode).godkand).toBe(false);

    const exitCode = `it('fails on process.exit', () => { process.exit(1); });`;
    expect(inspectTestAlibis(exitCode).godkand).toBe(false);

    const matchCode = `it('fails on jest-dom matchers', () => { expect(el).toBeInTheDocument(); expect(el).toHaveAttribute('id'); });`;
    expect(inspectTestAlibis(matchCode).godkand).toBe(false);

    const anyCode = `it('fails on as any', () => { const x = y as any; });`;
    expect(inspectTestAlibis(anyCode).godkand).toBe(false);
  });

  it('Mekanisk Acceptans 3: Ovillkorlig 0-test-spärr och minTests', () => {
    const noTestCode = `const orphanVariable = 42;`;
    const noTestResult = inspectTestAlibis(noTestCode);
    expect(noTestResult.godkand).toBe(false);
    expect(noTestResult.testCaseCount).toBe(0);

    const topLevelRunCheck = `function runCheck() {} runCheck();`;
    const topLevelResult = inspectTestAlibis(topLevelRunCheck, { minTests: 0, requiredCalls: ['runCheck'] });
    expect(topLevelResult.godkand).toBe(false);

    const oneTestCode = `it('one test', () => { expect(1).toBe(1); });`;
    const minTestsTwoFail = inspectTestAlibis(oneTestCode, { minTests: 2 });
    expect(minTestsTwoFail.godkand).toBe(false);

    const twoTestsCode = `it('test 1', () => {}); it('test 2', () => {});`;
    const minTestsTwoPass = inspectTestAlibis(twoTestsCode, { minTests: 2 });
    expect(minTestsTwoPass.violations).toEqual([]);
    expect(minTestsTwoPass.godkand).toBe(true);
  });

  it('Mekanisk Acceptans 4: requiredCalls med äkta anti-skuggning', () => {
    const missingCallCode = `it('does not call required', () => { const x = 1; });`;
    const missingResult = inspectTestAlibis(missingCallCode, { requiredCalls: ['runCheck'] });
    expect(missingResult.godkand).toBe(false);

    const shadowedCallCode = `
      it('calls shadowed function', () => {
        function runCheck() { console.log('shadow'); }
        runCheck();
      });
    `;
    const shadowedResult = inspectTestAlibis(shadowedCallCode, { requiredCalls: ['runCheck'] });
    expect(shadowedResult.godkand).toBe(false);
    expect(shadowedResult.felmeddelande).toContain('skuggad');

    const validCallCode = `
      import { runCheck } from './somewhere';
      it('calls imported function', () => {
        runCheck();
      });
    `;
    const validCallResult = inspectTestAlibis(validCallCode, { requiredCalls: ['runCheck'] });
    expect(validCallResult.violations).toEqual([]);
    expect(validCallResult.godkand).toBe(true);
  });
});
