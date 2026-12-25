import { describe, it, expect } from 'vitest';
import {
  normalizeVirtualPath,
  validateCodeSyntax,
  runInMemoryTypeCheck,
  TypeCheckDiagnostic,
  InMemoryTypeCheckOptions,
} from '../engine/inMemoryTypeCheck';

describe('TCK-080A: inMemoryTypeCheck engine tests', () => {
  describe('normalizeVirtualPath', () => {
    it('should normalize Windows backslashes to forward slashes', () => {
      const input = 'src\\features\\path\\engine\\inMemoryTypeCheck.ts';
      const expected = 'src/features/path/engine/inMemoryTypeCheck.ts';
      expect(normalizeVirtualPath(input)).toBe(expected);
    });

    it('should remove leading ./ segments', () => {
      const input = './src/features/path/index.ts';
      const expected = 'src/features/path/index.ts';
      expect(normalizeVirtualPath(input)).toBe(expected);
    });

    it('should resolve relative . and .. segments correctly', () => {
      const input = 'src/features/path/engine/../model/types.ts';
      const expected = 'src/features/path/model/types.ts';
      expect(normalizeVirtualPath(input)).toBe(expected);
    });

    it('should handle complex relative paths cleanly', () => {
      const input = './a/b/c/../../d/./e.ts';
      const expected = 'a/b/d/e.ts';
      expect(normalizeVirtualPath(input)).toBe(expected);
    });
  });

  describe('validateCodeSyntax', () => {
    it('should return valid true and empty errors for valid TypeScript code', () => {
      const validCode = `
        export interface TestInterface {
          id: string;
          value: number;
        }
        export function computeValue(item: TestInterface): number {
          return item.value * 2;
        }
      `;
      const result = validateCodeSyntax(validCode, 'virtual/test.ts');
      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
    });

    it('should handle JSX syntax properly when file ends with x', () => {
      const jsxCode = `
        import React from 'react';
        export const MyComponent = () => {
          return <div className="test">Hello World</div>;
        };
      `;
      const result = validateCodeSyntax(jsxCode, 'virtual/MyComponent.tsx');
      expect(result.errors).toEqual([]);
      expect(result.valid).toBe(true);
    });

    it('should return valid false and error messages for broken syntax', () => {
      const brokenCode = `
        export function brokenFunction( {
          return a + b;
        // Missing closing brace for function block
      `;
      const result = validateCodeSyntax(brokenCode, 'virtual/broken.ts');
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('runInMemoryTypeCheck', () => {
    it('should return ok true and empty errors when source is valid and handles allowed modules', () => {
      const options: InMemoryTypeCheckOptions = {
        files: {
          '/src/contracts/session.ts': `
            export interface HostUnlockSession {
              token: string;
              expiresAtMs: number;
            }
          `,
          '/src/features/path/target.ts': `
            import { describe, it } from 'vitest';
            import { HostUnlockSession } from '../../contracts/session';
            import { MissingModule } from './missingLocally';

            export function checkSession(session: HostUnlockSession): boolean {
              return session.expiresAtMs > Date.now();
            }
          `,
          '/src/features/path/unused.ts': `
            const unusedVariable: number = "not a number" as any;
          `,
        },
        targetFiles: ['/src/features/path/target.ts'],
        allowedExternalModules: ['vitest'],
        allowedMissingModules: ['./missingLocally'],
      };

      const result = runInMemoryTypeCheck(options);
      expect(result.errors).toEqual([]);
      expect(result.ok).toBe(true);
    });

    it('should return ok false and error code 2339 when reading unstated interface fields', () => {
      const options: InMemoryTypeCheckOptions = {
        files: {
          '/src/contracts/session.ts': `
            export interface HostUnlockSession {
              token: string;
              expiresAtMs: number;
            }
          `,
          '/src/features/path/badTarget.ts': `
            import { HostUnlockSession } from '../../contracts/session';

            export function printAuthTime(session: HostUnlockSession): void {
              console.log(session.authenticatedAtMs);
            }
          `,
        },
        targetFiles: ['/src/features/path/badTarget.ts'],
      };

      const result = runInMemoryTypeCheck(options);
      expect(result.ok).toBe(false);
      const errorCodes = result.errors.map(e => e.code);
      expect(errorCodes).toContain(2339);
    });

    it('should return ok false and error code 2307 when importing unknown external packages', () => {
      const options: InMemoryTypeCheckOptions = {
        files: {
          '/src/features/path/externalTarget.ts': `
            import { something } from 'nonexistent-pkg-xyz';
            console.log(something);
          `,
        },
        targetFiles: ['/src/features/path/externalTarget.ts'],
        allowedExternalModules: ['vitest'],
      };

      const result = runInMemoryTypeCheck(options);
      expect(result.ok).toBe(false);
      const errorCodes = result.errors.map(e => e.code);
      expect(errorCodes).toContain(2307);
    });
  });
});
