import { describe, it, expect } from 'vitest';
import {
  inspectConstructionFiles,
  ConstructionViolationRule,
} from '../engine/constructionInspector';

describe('transient_TCK-063B1 - AST and Policy Inspector', () => {
  // 1. Gate 2c in RAM
  describe('Gate 2c: EMPTY_CATCH rule', () => {
    it('accepts non-empty catch blocks and ignores string literals of catch', () => {
      const files = {
        'src/features/path/engine/safe.ts': `
          export function safeExecute() {
            try {
              doSomething();
            } catch (err) {
              console.error(err);
            }
          }
          const str = "try { } catch (e) {}";
        `,
      };

      const result = inspectConstructionFiles(files);
      expect(result.godkand).toBe(true);
      expect(result.violations).toHaveLength(0);
    });

    it('flags empty catch blocks under src root when isMaint is false', () => {
      const files = {
        'src/myService.ts': `
          export function risky() {
            try {
              // nothing to see here
            } catch (e) {
              // intentionally left empty
            }
          }
        `,
      };

      const result = inspectConstructionFiles(files, { isMaint: false });
      expect(result.godkand).toBe(false);
      expect(result.violations).toHaveLength(1);
      const v = result.violations[0];
      expect(v.rule).toBe('EMPTY_CATCH' as ConstructionViolationRule);
      expect(v.line).toBe(5); // catch(e) starts on line 5
      expect(v.file).toBe('src/myService.ts');
    });

    it('flags empty catch blocks even when isMaint is true', () => {
      const files = {
        'src/myService.ts': `
          export function risky() {
            try {
              throw new Error("fail");
            } catch (e) {
              // maint exception still requires AST safety
            }
          }
        `,
      };

      const result = inspectConstructionFiles(files, { isMaint: true });
      expect(result.godkand).toBe(false);
      expect(result.violations).toHaveLength(1);
      const v = result.violations[0];
      expect(v.rule).toBe('EMPTY_CATCH' as ConstructionViolationRule);
      expect(v.line).toBe(5);
    });
  });

  // 2. Forbidden imports and FSD isolation
  describe('FSD boundaries and forbidden imports', () => {
    it('rejects test package imports and Node builtins in features productions', () => {
      const files = {
        'src/features/auth/service.ts': `
          import { describe } from 'vitest';
          import { render } from '@testing-library/react';
          import fs from 'fs';
          import { join } from 'path';
          import { exec } from 'child_process';
          export const auth = {};
        `,
      };

      const result = inspectConstructionFiles(files);
      expect(result.godkand).toBe(false);
      const violationRules = result.violations.map(v => v.rule);
      expect(violationRules).toContain('FORBIDDEN_IMPORT' as ConstructionViolationRule);
    });

    it('rejects cross-domain alias and relative imports, allows shared and local', () => {
      const files = {
        'src/features/auth/service.ts': `
          import { sharedUtil } from '@/shared/utils';
          import { localUtil } from './local';
          import { other } from '@/features/billing/service';
          import { cross } from '../../billing/service';
          import { dyn } from 'fs';
          import type { TypeOnly } from '@/features/billing/service';
        `,
      };

      const result = inspectConstructionFiles(files);
      expect(result.godkand).toBe(false);
      const violationRules = result.violations.map(v => v.rule);
      expect(violationRules).toContain('FSD_BOUNDARY' as ConstructionViolationRule);
      expect(violationRules).toContain('FORBIDDEN_IMPORT' as ConstructionViolationRule);
    });

    it('allows shared and domain local imports, ignores string literal imports', () => {
      const files = {
        'src/features/auth/service.ts': `
          import { sharedUtil } from '@/shared/utils';
          import { localUtil } from './local';
          const notAnImport = "import fs from 'fs'";
          export const auth = {};
        `,
      };

      const result = inspectConstructionFiles(files);
      expect(result.godkand).toBe(true);
      expect(result.violations).toHaveLength(0);
    });
  });

  // 3. Line limits across src tree
  describe('Line limits', () => {
    it('rejects 126-line tsx outside features and accepts 125-line tsx', () => {
      const longTsxLines = Array(126).fill('export const Component = () => <div />;');
      const shortTsxLines = Array(125).fill('export const Component = () => <div />;');

      const files = {
        'src/components/Long.tsx': longTsxLines.join('\n'),
        'src/components/Short.tsx': shortTsxLines.join('\n'),
      };

      const result = inspectConstructionFiles(files);
      expect(result.godkand).toBe(false);
      
      const longViolations = result.violations.filter(v => v.file.includes('Long.tsx'));
      const shortViolations = result.violations.filter(v => v.file.includes('Short.tsx'));

      expect(longViolations[0]?.rule).toBe('LINE_LIMIT' as ConstructionViolationRule);
      expect(shortViolations).toHaveLength(0);
    });

    it('rejects 251-line ts and accepts 250-line ts', () => {
      const longTsLines = Array(251).fill('export const x = 1;');
      const shortTsLines = Array(250).fill('export const x = 1;');

      const files = {
        'src/features/path/engine/Long.ts': longTsLines.join('\n'),
        'src/features/path/engine/Short.ts': shortTsLines.join('\n'),
      };

      const result = inspectConstructionFiles(files);
      expect(result.godkand).toBe(false);

      const longViolations = result.violations.filter(v => v.file.includes('Long.ts'));
      const shortViolations = result.violations.filter(v => v.file.includes('Short.ts'));

      expect(longViolations[0]?.rule).toBe('LINE_LIMIT' as ConstructionViolationRule);
      expect(shortViolations).toHaveLength(0);
    });

    it('accepts 280-line test file and rejects 351-line test file', () => {
      const okTestLines = Array(280).fill('test("ok", () => expect(1).toBe(1));');
      const badTestLines = Array(351).fill('test("bad", () => expect(1).toBe(1));');

      const files = {
        'src/features/path/__tests__/Ok.test.ts': okTestLines.join('\n'),
        'src/features/path/__tests__/Bad.test.ts': badTestLines.join('\n'),
      };

      const result = inspectConstructionFiles(files);
      expect(result.godkand).toBe(false);

      const badViolations = result.violations.filter(v => v.file.includes('Bad.test.ts'));
      const okViolations = result.violations.filter(v => v.file.includes('Ok.test.ts'));

      expect(badViolations[0]?.rule).toBe('LINE_LIMIT' as ConstructionViolationRule);
      expect(okViolations).toHaveLength(0);
    });
  });

  // 4. Target file constraint (scope violation)
  describe('Scope violation and barrel index behavior', () => {
    it('enforces targetFiles restriction, allowing index.ts without isMaint and denying with isMaint', () => {
      const files = {
        'src/features/path/engine/engine.ts': 'export const e = 1;',
        'src/features/path/engine/utils.ts': 'export const u = 1;',
        'src/features/path/index.ts': 'export * from "./engine/engine";',
      };

      const res1 = inspectConstructionFiles(files, {
        allowedFiles: ['src/features/path/engine/engine.ts'],
        isMaint: false,
      });
      expect(res1.godkand).toBe(false);
      expect(res1.violations.some(v => v.file.includes('utils.ts') && v.rule === 'SCOPE_VIOLATION')).toBe(true);

      const res2 = inspectConstructionFiles(files, {
        allowedFiles: ['src/features/path/engine/engine.ts', 'src/features/path/index.ts'],
        isMaint: false,
      });
      expect(res2.godkand).toBe(true);
      expect(res2.violations).toHaveLength(0);

      const res3 = inspectConstructionFiles(files, {
        allowedFiles: ['src/features/path/engine/engine.ts', 'src/features/path/index.ts'],
        isMaint: true,
      });
      expect(res3.godkand).toBe(false);
      expect(res3.violations.some(v => v.file.includes('index.ts') && v.rule === 'SCOPE_VIOLATION')).toBe(true);
    });
  });
});
