import { describe, it, expect } from 'vitest';
import { normalizeVirtualPath, validateCodeSyntax } from '../engine/inMemoryTypeCheck';

describe('TCK-080A1 - inMemoryTypeCheck (Transient Test Suite)', () => {
  describe('normalizeVirtualPath', () => {
    it('should correctly normalize Windows backslashes to forward slashes', () => {
      const raw = 'src\\features\\path\\a.ts';
      const expected = 'src/features/path/a.ts';
      expect(normalizeVirtualPath(raw)).toBe(expected);
    });

    it('should strip leading ./ and resolve relative segments including ..', () => {
      expect(normalizeVirtualPath('./a/b/c/../d/./e.ts')).toBe('a/b/d/e.ts');
      expect(normalizeVirtualPath('./a/b/c/../../d/e.ts')).toBe('a/d/e.ts');
    });

    it('should preserve leading / for absolute paths and resolve segments', () => {
      expect(normalizeVirtualPath('/abs/x/../y.ts')).toBe('/abs/y.ts');
    });
  });

  describe('validateCodeSyntax', () => {
    it('should validate valid TypeScript code without errors', () => {
      const code = 'const validNumber: number = 42; export default validNumber;';
      const res = validateCodeSyntax(code, 'virtual/valid.ts');
      expect(res.errors).toEqual([]);
      expect(res.valid).toBe(true);
    });

    it('should validate valid JSX code without false JSX compiler errors when using .jsx extension', () => {
      const code = 'export const view = () => <div>Hej</div>;';
      const res = validateCodeSyntax(code, 'virtual/view.jsx');
      expect(res.errors).toEqual([]);
      expect(res.valid).toBe(true);
    });

    it('should return syntax errors with 1-based line numbers when code is broken', () => {
      const code = 'const ok = 1;\nconst broken = ;';
      const res = validateCodeSyntax(code, 'virtual/broken.ts');
      expect(res.valid).toBe(false);
      expect(res.errors.length).toBeGreaterThan(0);
      expect(res.errors[0]).toMatch(/^Line 2:/);
    });
  });
});
