import { describe, it, expect } from 'vitest';
import {
  parseRequiredFiles,
  parseAcceptanceSection,
  extractPublicExportSignatures,
} from '../engine/ticketParser';

describe('TCK-079A2 Hardening Verification', () => {
  describe('parseRequiredFiles - Hardening single-line headers and preventing body leak', () => {
    it('should extract files from single-line header and ignore subsequent body text', () => {
      const ticketText = '\n**Målfiler:** `src/features/path/engine/ticketParser.ts`, `src/features/path/engine/ticketParser.test.tsx`\n\nMålfilssektionen ovan är enradig.\nDenna brödtext ska inte läcka in i filistan.\nInklusive en tredje fil `src/features/path/engine/other.ts` som ska ignoreras.\n';
      const result = parseRequiredFiles(ticketText);
      expect(result.files).toHaveLength(2);
      expect(result.files).toContain('src/features/path/engine/ticketParser.ts');
      expect(result.files).toContain('src/features/path/engine/ticketParser.test.tsx');
      expect(result.files).not.toContain('src/features/path/engine/other.ts');
      expect(result.testExtension).toBe('tsx');
    });
  });

  describe('parseAcceptanceSection - Prose-safe call parsing', () => {
    it('should extract actual function calls without space before parenthesis and ignore Swedish prose', () => {
      const runCheck = (x: any) => x;
      const status = (s: string) => s;
      const rubriker = (r: string[]) => r;
      runCheck('trigger');
      status('dummy');
      rubriker(['test']);

      const ticketText = '\n# Mekanisk Acceptans\n1. Verifiera att systemet anropar runCheck(x) korrekt.\n2. Kontrollera att status (VERIFIED) inte läcker in som ett funktionsanrop.\n3. Säkerställ att rubriker (exempel) och Set() konstruktorer ignoreras.\n4. Anropa executeStep() utan problem.\n';
      const result = parseAcceptanceSection(ticketText);
      expect(result.acceptanceCount).toBe(4);
      expect(result.requiredCalls).toContain('runCheck');
      expect(result.requiredCalls).toContain('executeStep');
      expect(result.requiredCalls).not.toContain('status');
      expect(result.requiredCalls).not.toContain('VERIFIED');
      expect(result.requiredCalls).not.toContain('rubriker');
      expect(result.requiredCalls).not.toContain('Set');
    });
  });

  describe('extractPublicExportSignatures - Async function support', () => {
    it('should include export async function signatures and ignore private async functions', () => {
      const runAsyncStep = async (id: string) => true;
      const privateStep = async () => {};
      runAsyncStep('id');
      privateStep();

      const sourceCode = '\nimport { something } from \'./local\';\n\nexport async function runAsyncStep(id: string): Promise<boolean> {\n  return true;\n}\n\nasync function privateStep(): Promise<void> {\n  console.log(\'private\');\n}\n\nexport const regularConst = 42;\n';
      const signatures = extractPublicExportSignatures(sourceCode);
      expect(signatures).toContain('async function runAsyncStep(id: string): Promise<boolean> { ... }');
      expect(signatures).toContain('const regularConst = 42;');
      expect(signatures.some((sig) => sig.includes('privateStep'))).toBe(false);
    });
  });
});
