import { describe, it, expect } from 'vitest';
import { extractPublicExportSignatures, parseAcceptanceSection } from '../engine/ticketParser';

describe('transient_TCK-082H3 - extractPublicExportSignatures and parseAcceptanceSection', () => {
  it('should triangulate multi-line export signatures correctly (Fall A & Fall B)', () => {
    const sourceCodeA = "export async function exekveraRecept(\n  recipe: PathRecipe,\n  options?: { onStep?: (id: string) => void; maxForsok?: number },\n  // ignoreras\n): Promise<boolean> {\n  return true;\n}";

    const resultA = extractPublicExportSignatures(sourceCodeA);
    expect(resultA.length).toBe(1);
    expect(resultA[0]).toContain('async function exekveraRecept(');
    expect(resultA[0]).toContain('onStep?: (id: string) => void');
    expect(resultA[0]).toContain('maxForsok?: number');
    expect(resultA[0]).toContain('Promise<boolean>');
    expect(resultA[0]).not.toContain('ignoreras');

    const sourceCodeB = "export function byggPlan(\n  id: string,\n  limit: number\n): string;";

    const resultB = extractPublicExportSignatures(sourceCodeB);
    expect(resultB.length).toBe(1);
    expect(resultB[0]).toBe('function byggPlan( id: string, limit: number ): string;');
  });

  it('should maintain backward compatibility, negative contrast, and safety limits', () => {
    const sourceCodeCompat = "export async function runStep(id: string): Promise<boolean> {\n  return true;\n}\nexport const GILT_KONST = 42;\nexport type GiltTyps = string;\nexport interface GiltInterface {\n  id: string;\n}\n\nfunction internHjalpare() {\n  return 'private';\n}\nconst privatKonst = 'secret';";

    const resultCompat = extractPublicExportSignatures(sourceCodeCompat);
    expect(resultCompat).toContain('async function runStep(id: string): Promise<boolean> { ... }');
    expect(resultCompat).toContain('const GILT_KONST = 42;');
    expect(resultCompat).toContain('type GiltTyps = string;');
    expect(resultCompat).toContain('interface GiltInterface { ... }');
    expect(resultCompat).not.toContain('internHjalpare');
    expect(resultCompat).not.toContain('privatKonst');

    const brokenLines = Array.from({ length: 20 }, (_, i) => "line" + (i + 1)).join('\n');
    const sourceCodeBroken = "export function trasig( " + brokenLines + " ";
    
    const resultBroken = extractPublicExportSignatures(sourceCodeBroken);
    expect(resultBroken.length).toBe(1);
    const brokenSigLines = resultBroken[0].split('\n');
    expect(brokenSigLines.length).toBeLessThanOrEqual(16);
  });

  it('should maintain keyword filtering in parseAcceptanceSection', () => {
    const ticketText = "## Mekanisk Acceptans\n1. Anropa myCustomFn(x) och secondFn().\n2. Vi använder expect(a), toBe(b), require(c), samt typeof(d) med en kopp kaffe.";

    const result = parseAcceptanceSection(ticketText);
    expect(result.acceptanceCount).toBe(2);
    expect(result.requiredCalls).toContain('myCustomFn');
    expect(result.requiredCalls).toContain('secondFn');
    expect(result.requiredCalls).not.toContain('expect');
    expect(result.requiredCalls).not.toContain('toBe');
    expect(result.requiredCalls).not.toContain('require');
    expect(result.requiredCalls).not.toContain('typeof');
    expect(result.requiredCalls).not.toContain('kaffe');
  });
});
