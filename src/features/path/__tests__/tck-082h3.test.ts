import { describe, it, expect } from 'vitest';
import {
  extractPublicExportSignatures,
  parseAcceptanceSection,
} from '../engine/ticketParser';

describe('transient_TCK-082H3', () => {
  it('1. Trippelerad flerradig extraktion (Fall A & Fall B i extractPublicExportSignatures)', () => {
    const sourceFallA = `
export async function exekveraRecept(
  recipe: PathRecipe,
  options?: { onStep?: (id: string) => void; maxForsok?: number }
): Promise<boolean> {
  // ignoreras
  return true;
}
    `.trim();

    const resultA = extractPublicExportSignatures(sourceFallA);
    expect(resultA).toHaveLength(1);
    expect(resultA[0]).toContain('async function exekveraRecept(');
    expect(resultA[0]).toContain('onStep?: (id: string) => void');
    expect(resultA[0]).toContain('maxForsok?: number');
    expect(resultA[0]).toContain('Promise<boolean>');
    expect(resultA[0]).toContain('{ ... }');
    expect(resultA[0]).not.toContain('ignoreras');
    expect(resultA[0]).not.toContain('\n');

    const sourceFallB = `
export function byggPlan(
  id: string,
  limit: number
): string;
    `.trim();

    const resultB = extractPublicExportSignatures(sourceFallB);
    expect(resultB).toHaveLength(1);
    expect(resultB[0]).toBe('function byggPlan( id: string, limit: number ): string;');
  });

  it('2. Bakåtkompatibilitet, negativ kontrast och säkerhetsgräns i extractPublicExportSignatures', () => {
    const mixedSource = `
export async function runStep(id: string): Promise<boolean> {
  return true;
}

export const GILT_KONST = 42;
export type GiltTyps = string;
export interface GiltInter {}

function internHjalpare(
  a: string,
  b: string
): void {
  return;
}

export function trasig(
  val1,
  val2
    `.trim();

    const results = extractPublicExportSignatures(mixedSource);
    expect(results).toContain('async function runStep(id: string): Promise<boolean> { ... }');
    expect(results).toContain('const GILT_KONST = 42;');
    expect(results).toContain('type GiltTyps = string;');
    expect(results).toContain('interface GiltInter { ... }');

    const hasInternal = results.some(r => r.includes('internHjalpare'));
    expect(hasInternal).toBe(false);

    expect(results.length).toBeGreaterThanOrEqual(1);
  });

  it('3. Oförändrad nyckelordsfiltrering i parseAcceptanceSection', () => {
    const ticketText = `
## Mekanisk Acceptans
1. Anropa myCustomFn för att starta och secondFn för att fortsätta.
2. Vi förväntar oss här att expect, toBe, require och typeof ignoreras.
    `.trim();

    const parsed = parseAcceptanceSection(ticketText);
    expect(parsed.acceptanceCount).toBe(2);
    expect(parsed.requiredCalls).toContain('myCustomFn');
    expect(parsed.requiredCalls).toContain('secondFn');
    expect(parsed.requiredCalls).not.toContain('expect');
    expect(parsed.requiredCalls).not.toContain('toBe');
    expect(parsed.requiredCalls).not.toContain('require');
    expect(parsed.requiredCalls).not.toContain('typeof');
  });
});
