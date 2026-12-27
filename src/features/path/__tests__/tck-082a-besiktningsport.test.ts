import { describe, it, expect } from 'vitest';
import {
  BesiktningsportOptionsSchema,
  CallableFnSchema,
  PathContext,
} from '../contracts/pathSchema';
import {
  tolkaBesiktningsVal,
  skapaBesiktningsport,
  extraheraBesiktningsFelrubriker,
  harledDiffOchCommitFiler,
} from '../engine/besiktningsport';

describe('TCK-082A Mekaniskt kontrakt för Besiktningsport', () => {
  describe('Zod Schema & TDZ efterlevnad', () => {
    it('ska kasta synkront vid ogiltig konfiguration utan vi.fn', () => {
      const badConfig = { inspekterare: 'inte_en_funktion' };
      expect(() => BesiktningsportOptionsSchema.parse(badConfig)).toThrow();
    });

    it('ska acceptera tom konfiguration med enbart inspekterare', () => {
      const fn = () => ({ godkand: true });
      const valid = { inspekterare: fn };
      const parsed = BesiktningsportOptionsSchema.parse(valid);
      expect(parsed.inspekterare).toBe(fn);
    });
  });

  describe('CallableFnSchema typcheck i minnet', () => {
    it('ska verifiera funktioner utan syntetiska spioner', () => {
      const testFn = (x: number) => x * 2;
      expect(testFn(5)).toBe(10);
      const res = CallableFnSchema.safeParse(testFn);
      expect(res.success).toBe(true);
    });
  });

  describe('tolkaBesiktningsVal', () => {
    it('ska mappa giltiga och ogiltiga svarsalternativ korrekt', () => {
      expect(tolkaBesiktningsVal('').val).toBe('OGILTIG');
      expect(tolkaBesiktningsVal('spara spec').val).toBe('OGILTIG');
      expect(tolkaBesiktningsVal('s').val).toBe('OGILTIG');

      expect(tolkaBesiktningsVal('godkann').val).toBe('godkann');
      expect(tolkaBesiktningsVal('j').val).toBe('godkann');
      expect(tolkaBesiktningsVal('ok').val).toBe('godkann');

      expect(tolkaBesiktningsVal('justera').val).toBe('justera');
      expect(tolkaBesiktningsVal('u').val).toBe('justera');

      expect(tolkaBesiktningsVal('angra').val).toBe('angra');
      expect(tolkaBesiktningsVal('nej').val).toBe('angra');

      expect(tolkaBesiktningsVal('någon annan text')).toEqual({ val: 'FRAGA', raaText: 'någon annan text' });
    });
  });

  describe('extraheraBesiktningsFelrubriker', () => {
    it('ska strippa ANSI, filtrera godkända rader, behålla DOM-rad och kapa vid behov', () => {
      const rawLog = '\u001b[31mFAIL\u001b[0m\n✓ godkänt test\nTestingLibraryElementError: Unable to find an element\n<button>Spara</button>\nExpected: true\nReceived: false';
      const result = extraheraBesiktningsFelrubriker(rawLog, 320);
      expect(result).not.toContain('✓ godkänt test');
      expect(result).toContain('FAIL');
      expect(result).toContain('TestingLibraryElementError');
      expect(result).toContain('<button>Spara</button>');
      expect(result).toContain('Expected:');
      expect(result).toContain('Received:');
    });

    it('ska bevara oklassificerad text om inga felrubriker finns', () => {
      const log = 'Bara vanlig logginformation utan felkeywords';
      expect(extraheraBesiktningsFelrubriker(log)).toBe(log);
    });
  });

  describe('harledDiffOchCommitFiler', () => {
    it('ska extrahera filer från Målfiler-sektion och filtrera bort förbjudna sökvägar', () => {
      const biljett = `## Målfiler\npublic/sw.js, motesbryggan.html\npackage.json\n\n## Annat\n../hemlig.txt\n.env\nnode_modules`;
      const files = harledDiffOchCommitFiler(biljett, ['src/custom.ts']);
      expect(files).toContain('public/sw.js');
      expect(files).toContain('motesbryggan.html');
      expect(files).toContain('package.json');
      expect(files).toContain('src/custom.ts');
      expect(files).toContain('doc/TICKETS.md');
      expect(files).not.toContain('../hemlig.txt');
      expect(files).not.toContain('.env');
      expect(files).not.toContain('node_modules');
    });
  });

  describe('skapaBesiktningsport exekvering', () => {
    it('ska returnera ÅTGÄRDA_BESIKTNING när inspekterare underkänner', async () => {
      const inspekterare = async (_ctx: PathContext) => ({ godkand: false, felmeddelande: 'Testfel' });
      const port = skapaBesiktningsport({ inspekterare });
      const res = await port({});
      expect(res.oppnad).toBe(false);
      expect(res.omvandelseKrav).toBe('ÅTGÄRDA_BESIKTNING');
      expect(res.orsak).toContain('Testfel');
    });

    it('ska stoppa vid Fas 3 Brist och aldrig anropa prompter', async () => {
      let prompterCalled = false;
      const inspekterare = async (_ctx: PathContext) => ({ godkand: true });
      const bevisGranskare = async (_ctx: PathContext) => ({
        harBrist: true,
        filnamn: 'engine/demo.ts',
        radnummer: 42,
        kritikText: 'Kritisk brist',
      });
      const prompter = async () => {
        prompterCalled = true;
        return 'godkann';
      };
      const port = skapaBesiktningsport({ inspekterare, bevisGranskare, prompter });
      const res = await port({});
      expect(res.oppnad).toBe(false);
      expect(res.omvandelseKrav).toBe('FAS3_BRIST_STOPP');
      expect(prompterCalled).toBe(false);
    });

    it('ska öppna porten vid godkänn utan att nämna Spara spec', async () => {
      let capturedPrompt = '';
      const inspekterare = async (_ctx: PathContext) => ({ godkand: true });
      const prompter = async (text: string) => {
        capturedPrompt = text;
        return 'godkann';
      };
      const port = skapaBesiktningsport({
        inspekterare,
        prompter,
        biljettText: 'Målfiler: src/foo.ts',
      });
      const res = await port({});
      expect(res.oppnad).toBe(true);
      expect(capturedPrompt.toLowerCase()).not.toContain('spara spec');
    });

    it('ska hantera FRAGA och fragaOmDiff', async () => {
      let callCount = 0;
      const inspekterare = async (_ctx: PathContext) => ({ godkand: true });
      const fragaOmDiff = async () => {
        callCount++;
        return 'godkann';
      };
      const prompter = async () => {
        if (callCount === 0) return 'FRAGA';
        return 'godkann';
      };
      const port = skapaBesiktningsport({ inspekterare, prompter, fragaOmDiff });
      const res = await port({});
      expect(res.oppnad).toBe(true);
      expect(callCount).toBe(1);
    });
  });
});
