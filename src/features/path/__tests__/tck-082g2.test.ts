import { describe, it, expect } from 'vitest';
import { inspectTestAlibis } from '../engine/alibiInspector';

describe('TCK-082G2 - AlibiInspector AST Enforcement', () => {
  it('Mekanisk Acceptans 1: Ovillkorlig modulmock- och ambient-spärr', () => {
    const codeWithMockAndAnchor = `
      import { WebSocket } from 'ws';
      vi.mock('something', () => ({}));
      it('test', () => { expect(true).toBe(true); });
    `;
    const resMock = inspectTestAlibis(codeWithMockAndAnchor);
    expect(resMock.godkand).toBe(false);
    expect(resMock.violations.some(v => v.includes('vi.mock'))).toBe(true);

    const codeWithDeclareAndAnchor = `
      import { WebSocket } from 'ws';
      declare module 'ambient-module' {
        export interface Foo {}
      }
      it('test', () => { expect(true).toBe(true); });
    `;
    const resDeclare = inspectTestAlibis(codeWithDeclareAndAnchor);
    expect(resDeclare.godkand).toBe(false);

    const codeWithStringLiteralsOnly = `
      const str = "vi.mock is just a string here";
      const ambient = "declare module 'foo' is also just text";
      it('test', () => { expect(str).toBeDefined(); });
    `;
    const resStrings = inspectTestAlibis(codeWithStringLiteralsOnly);
    expect(resStrings.violations).toEqual([]);
    expect(resStrings.godkand).toBe(true);
  });

  it('Mekanisk Acceptans 2: Dött kodblock detektion', () => {
    const deadIfs = [
      'if (false) { console.log("dead"); }',
      'if ((false)) { console.log("dead"); }',
      'if (0) { console.log("dead"); }',
      'if (null) { console.log("dead"); }',
      'if (undefined) { console.log("dead"); }',
    ];

    for (const code of deadIfs) {
      const fullCode = `it('test', () => { ${code} });`;
      const res = inspectTestAlibis(fullCode);
      expect(res.godkand).toBe(false);
    }

    const aliveCode = `
      it('test', () => {
        if (myBool === false) {}
        if (myNumber === 0) {}
        if (str === "false") {}
      });
    `;
    const resAlive = inspectTestAlibis(aliveCode);
    expect(resAlive.violations).toEqual([]);
    expect(resAlive.godkand).toBe(true);
  });

  it('Mekanisk Acceptans 3: Klass-skuggning med instansiering', () => {
    const shadowedClassCode = `
      class FirstClass {}
      class SecondClass {}
      function req() {
        new FirstClass();
        new SecondClass();
      }
      req();
      it('test', () => {});
    `;
    const resShadowed = inspectTestAlibis(shadowedClassCode, { requiredCalls: ['FirstClass', 'SecondClass'] });
    expect(resShadowed.godkand).toBe(false);
    expect(resShadowed.felmeddelande?.toLowerCase()).toContain('skuggad');

    const importedClassCode = `
      import { FirstClass, SecondClass } from './external';
      function req() {
        new FirstClass();
        new SecondClass();
      }
      req();
      it('test', () => {});
    `;
    const resImported = inspectTestAlibis(importedClassCode, { requiredCalls: ['FirstClass', 'SecondClass'] });
    expect(resImported.violations).toEqual([]);
    expect(resImported.godkand).toBe(true);
  });
});
