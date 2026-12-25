import { describe, expect, it } from 'vitest';
import { runInMemoryTypeCheck } from '../engine/inMemoryTypeCheck';

describe('runInMemoryTypeCheck hermetic tests', () => {
  it('should pass positive multi-file type check in RAM', () => {
    const files: Record<string, string> = {
      'virtual/contracts.ts': `
export interface HostSession {
  phone: string;
  expiresAtMs: number;
}
export function isActive(session: HostSession, nowMs: number): boolean {
  return nowMs < session.expiresAtMs;
}
`,
      'virtual/consumer.ts': `
import { HostSession, isActive } from './contracts';
const session: HostSession = {
  phone: '+46701234567',
  expiresAtMs: 1800000000000,
};
export const currentStatus = isActive(session, 1000000000000);
`,
    };

    const result = runInMemoryTypeCheck(files);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('should detect negative contract and type errors without ts-expect-error', () => {
    const files: Record<string, string> = {
      'virtual/contracts.ts': `
export interface HostSession {
  phone: string;
  expiresAtMs: number;
}
`,
      'virtual/bad.ts': `
import { HostSession } from './contracts';
const session: HostSession = {
  phone: '+46701234567',
  expiresAtMs: 1800000000000,
};
const missingField = session.authenticatedAtMs;
const wrongType: string = session.expiresAtMs;
`,
    };

    const result = runInMemoryTypeCheck(files);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    
    // Check that errors point to virtual/bad.ts with 1-based line/column
    const badErrors = result.errors.filter(e => e.file === 'virtual/bad.ts');
    expect(badErrors.length).toBeGreaterThan(0);
    for (const err of badErrors) {
      expect(err.line).toBeGreaterThan(0);
      expect(err.column).toBeGreaterThan(0);
      expect(typeof err.code).toBe('number');
    }

    const errorCodes = badErrors.map(e => e.code);
    expect(errorCodes).toContain(2339); // Property 'authenticatedAtMs' does not exist
    expect(errorCodes).toContain(2322); // Type 'number' is not assignable to type 'string'
  });

  it('should scope domain and optionally check unused locals', () => {
    const files: Record<string, string> = {
      'virtual/legacy.ts': `
export const broken: string = 123;
`,
      'virtual/clean.ts': `
export const message: string = "hello";
`,
    };

    // Target only clean.ts
    const resultScoped = runInMemoryTypeCheck(files, { targetFiles: ['virtual/clean.ts'] });
    expect(resultScoped.errors).toEqual([]);
    expect(resultScoped.valid).toBe(true);

    // Unused locals check
    const unusedFiles: Record<string, string> = {
      'virtual/unused.ts': `
function unusedHelper() {
  const hiddenValue = 42;
  return true;
}
unusedHelper();
`,
    };

    const resultUnused = runInMemoryTypeCheck(unusedFiles, { checkUnusedLocals: true });
    expect(resultUnused.valid).toBe(false);
    const unusedErrorCodes = resultUnused.errors.map(e => e.code);
    expect(unusedErrorCodes).toContain(6133); // 'hiddenValue' is declared but its value is never read
  });

  it('should handle allowed missing local modules versus forbidden external packages', () => {
    const filesWithAllowed: Record<string, string> = {
      'virtual/spec.ts': `
import { localThing } from './nyModul';
export const value = localThing;
`,
    };

    const resultAllowed = runInMemoryTypeCheck(filesWithAllowed, { allowedMissingModules: ['virtual/nyModul'] });
    expect(resultAllowed.errors).toEqual([]);
    expect(resultAllowed.valid).toBe(true);

    const filesWithExternal: Record<string, string> = {
      'virtual/external.ts': `
import { externalThing } from 'okant-externt-paket';
export const value = externalThing;
`,
    };

    const resultExternal = runInMemoryTypeCheck(filesWithExternal, { allowedMissingModules: ['virtual/nyModul'] });
    expect(resultExternal.valid).toBe(false);
    const externalErrorCodes = resultExternal.errors.map(e => e.code);
    expect(externalErrorCodes).toContain(2307); // Cannot find module 'okant-externt-paket'
  });
});
