import { describe, it, expect } from 'vitest';
import {
  normalizeTicketId,
  parseRequiredFiles,
  parseAcceptanceSection,
  parseTicketStatuses,
  checkPrerequisites,
  extractPublicExportSignatures,
} from '../engine/ticketParser';

describe('ticketParser.ts hermetic tests', () => {
  describe('normalizeTicketId', () => {
    it('should trim, remove .md extension case-insensitively, and return uppercase ID', () => {
      expect(normalizeTicketId('  tck-079a.md  ')).toBe('TCK-079A');
      expect(normalizeTicketId('TCK-078')).toBe('TCK-078');
      expect(normalizeTicketId('tck-063a4.MD')).toBe('TCK-063A4');
    });
  });

  describe('parseRequiredFiles', () => {
    it('should extract target files strictly from target files section and preserve jsx/tsx extension', () => {
      const ticketText_single = [
        '# TCK-079A',
        '## Målfiler',
        'src/features/path/engine/ticketParser.ts',
        'src/widgets/CustomViewer.tsx',
        '',
        'Brödtext with src/ignored/path.ts here.',
        '## Destruktiva Handlingssteg',
        'No changes in src/features/old/unused.ts.'
      ].join('\n');

      const result1 = parseRequiredFiles(ticketText_single);
      expect(result1.files).toEqual([
        'src/features/path/engine/ticketParser.ts',
        'src/widgets/CustomViewer.tsx',
      ]);
      expect(result1.testExtension).toBe('tsx');

      const ticketText_list = [
        '# TCK-080',
        '**Målfiler**:',
        '- src/shared/utils.ts',
        '- src/features/auth/login.ts',
        '',
        'Random text mention src/other/file.ts'
      ].join('\n');
      const result2 = parseRequiredFiles(ticketText_list);
      expect(result2.files).toEqual([
        'src/shared/utils.ts',
        'src/features/auth/login.ts',
      ]);
      expect(result2.testExtension).toBe('ts');
    });
  });

  describe('parseAcceptanceSection', () => {
    it('should parse mechanical acceptance section correctly and filter out JS keywords', () => {
      const ticketText = [
        '# TCK-079A',
        'Omnämnande av Mekanisk Acceptans mitt i en mening ska ignoreras.',
        '',
        '## Mekanisk Acceptans:',
        '1. Första acceptanskriteriet med customFunctionCall() och validUtil().',
        '2. Andra kriteriet. expect(x).toBe(true) och läsa fil ska filtreras bort.',
        '3. Tredje kriteriet med new Set() och typeof value.',
        '',
        '## Nästa Sektion',
        'Nnågot annat.'
      ].join('\n');

      const result = parseAcceptanceSection(ticketText);
      expect(result.acceptanceCount).toBe(3);
      if (result.requiredCalls) {
        expect(result.requiredCalls).toContain('customFunctionCall');
        expect(result.requiredCalls).toContain('validUtil');
        expect(result.requiredCalls).not.toContain('expect');
        expect(result.requiredCalls).not.toContain('fs');
        expect(result.requiredCalls).not.toContain('new');
        expect(result.requiredCalls).not.toContain('typeof');
      }
    });

    it('should return warning when acceptance section is missing or empty', () => {
      const ticketText = '# TCK-079A\nBara lite text utan acceptans.';
      const result = parseAcceptanceSection(ticketText);
      expect(result.acceptanceCount).toBe(0);
      expect(result.warning).toBeDefined();
    });
  });

  describe('parseTicketStatuses', () => {
    it('should parse ticket statuses accurately while preserving SUPERSEDED', () => {
      const ticketsMd = [
        '- [x] TCK-076A: Gammal verifierad',
        '- [ ] TCK-077: Redo för start',
        '* [x] TCK-078 (SUPERSEDED)',
        '* [ ] TCK-079A'
      ].join('\n');

      const statuses = parseTicketStatuses(ticketsMd);
      expect(statuses['TCK-076A']).toBe('VERIFIED');
      expect(statuses['TCK-077']).toBe('READY');
      expect(statuses['TCK-078']).toBe('SUPERSEDED');
      expect(statuses['TCK-079A']).toBe('READY');
    });
  });

  describe('checkPrerequisites', () => {
    it('should verify prerequisites including letter suffixes against statuses', () => {
      const ticketsMd = [
        '- [x] TCK-063A4',
        '- [ ] TCK-064B',
        '- [x] TCK-065C (SUPERSEDED)'
      ].join('\n');

      const ticketTextValid = '# TCK-079A\n**Förutsättning**: TCK-063A4';
      const resultValid = checkPrerequisites(ticketTextValid, ticketsMd);
      expect(resultValid.satisfied).toBe(true);
      expect(resultValid.missing.length).toBe(0);

      const ticketTextInvalid = '# TCK-079A\n**Förutsättning**: TCK-064B, TCK-065C';
      const resultInvalid = checkPrerequisites(ticketTextInvalid, ticketsMd);
      expect(resultInvalid.satisfied).toBe(false);
      expect(resultInvalid.missing).toContain('TCK-064B');
      expect(resultInvalid.missing).toContain('TCK-065C');
    });
  });

  describe('extractPublicExportSignatures', () => {
    it('should extract public export signatures cleanly excluding private declarations', () => {
      const sourceCode = [
        "import { quelqueAutre } from './external';",
        '',
        'interface InternalConfig {',
        '  apiKey: string;',
        '}',
        '',
        'const internalHelper = (config: InternalConfig): boolean => {',
        '  return true;',
        '};',
        '',
        "export function parseTicketId(rawId: string): string {",
        "  return rawId.trim();",
        "}",
        '',
        'export const MAX_LINES = 250;',
        '',
        "export type TestExtension = 'ts' | 'tsx';",
        '',
        'export interface ParserResult {',
        '  count: number;',
        '}'
      ].join('\n');

      const signatures = extractPublicExportSignatures(sourceCode);
      expect(signatures.some(s => s.includes('parseTicketId'))).toBe(true);
      expect(signatures.some(s => s.includes('MAX_LINES'))).toBe(true);
      expect(signatures.some(s => s.includes('TestExtension'))).toBe(true);
      expect(signatures.some(s => s.includes('ParserResult'))).toBe(true);
      expect(signatures.some(s => s.includes('internalHelper'))).toBe(false);
      expect(signatures.some(s => s.includes('InternalConfig'))).toBe(false);
    });
  });
});
