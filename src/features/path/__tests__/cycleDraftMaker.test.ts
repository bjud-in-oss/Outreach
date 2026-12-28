import { describe, it, expect } from 'vitest';
import {
  tolkaUtkastMenyVal,
  byggMellanCykelKontext,
  genereraMellanCykelUtkast,
  korUtkastMeny
} from '../engine/cycleDraftMaker';
import type { MellanCykelUtkast, MellanCykelKontextInput } from '../engine/cycleDraftMaker';
import type { SessionAdapter, Prompter } from '../model/types';

describe('TCK-082C: cycleDraftMaker integration and contract tests', () => {

  describe('Mechanic Acceptance 1: tolkaUtkastMenyVal', () => {
    it('should reject empty or blank strings as OGILTIG', () => {
      const res1 = tolkaUtkastMenyVal('');
      expect(res1.val).toBe('OGILTIG');
      const res2 = tolkaUtkastMenyVal('   \t\n');
      expect(res2.val).toBe('OGILTIG');
    });

    it('should map variations of one to spara_och_kor', () => {
      expect(tolkaUtkastMenyVal('1').val).toBe('spara_och_kor');
      expect(tolkaUtkastMenyVal('SPARA_OCH_KOR').val).toBe('spara_och_kor');
      expect(tolkaUtkastMenyVal('spara och kör').val).toBe('spara_och_kor');
      expect(tolkaUtkastMenyVal('kor').val).toBe('spara_och_kor');
    });

    it('should map variations of two to spara_till_senare', () => {
      expect(tolkaUtkastMenyVal('2').val).toBe('spara_till_senare');
      expect(tolkaUtkastMenyVal('SPARA_TILL_SENARE').val).toBe('spara_till_senare');
      expect(tolkaUtkastMenyVal('senare').val).toBe('spara_till_senare');
    });

    it('should map variations of three to kassera', () => {
      expect(tolkaUtkastMenyVal('3').val).toBe('kassera');
      expect(tolkaUtkastMenyVal('KASSERA').val).toBe('kassera');
      expect(tolkaUtkastMenyVal('avbryt').val).toBe('kassera');
    });

    it('should classify other text as CHATTA and preserve raw text', () => {
      const res = tolkaUtkastMenyVal('Vad händer här egentligen?');
      expect(res.val).toBe('CHATTA');
      expect(res.raaText).toBe('Vad händer här egentligen?');
    });
  });

  describe('Mechanic Acceptance 2: byggMellanCykelKontext', () => {
    it('should throw error on invalid input schema', async () => {
      const invalidInput = { sokFraga: '' } as never;
      await expect(byggMellanCykelKontext(invalidInput)).rejects.toThrow();
    });

    it('should strip ANSI codes and log noise, and filter out trash from process memory', async () => {
      const input: MellanCykelKontextInput = {
        sokFraga: 'fixa buggen',
        korningLogg: '\u001b[31merror\u001b[0m normal log line',
        processImprovementsMd: '## 1. Aktiva Processregler\nRegel 1\n## 4. Papperskorg\nSkräpdata som ska bort'
      };

      const result = await byggMellanCykelKontext(input);
      expect(result.kontextText).not.toContain('\u001b[31merror\u001b[0m');
      expect(result.kontextText).not.toContain('Skräpdata som ska bort');
      expect(result.kontextText).toContain('Regel 1');
    });

    it('should default to bm25_fallback when no provider is given or emulate 429', async () => {
      const input: MellanCykelKontextInput = { sokFraga: 'test' };
      const result = await byggMellanCykelKontext(input);
      expect(result.ragLage).toBe('bm25_fallback');
      expect(typeof result.felOrsak).toBe('string');
    });

    it('should truncate context exceeding maxTecken with suffix', async () => {
      const longText = 'A'.repeat(500);
      const input: MellanCykelKontextInput = {
        sokFraga: 'test',
        gitDiff: longText,
        maxTecken: 100
      };

      const result = await byggMellanCykelKontext(input);
      expect(result.kontextText.length).toBeLessThanOrEqual(155); // 100 + suffix length buffer
      expect(result.kontextText).toContain('... [TRUNKERAD]');
    });
  });

  describe('Mechanic Acceptance 3: genereraMellanCykelUtkast', () => {
    it('should call adapter with HIGH thinking level and parse JSON wrapped in markdown', async () => {
      const mockAdapter: SessionAdapter = {
        skicka: async (prompt) => {
          expect(prompt.thinkingLevel).toBe('HIGH');
          const validJsonDraft: MellanCykelUtkast = {
            biljettId: 'TCK-999',
            biljettMarkdown: '## Test\nFixa grej',
            rekommenderatVal: 'spara_och_kor',
            resonemangForlikas: 'Vi behöver närhet.',
            tvasparsForslag: [
              {
                spar: 'vagen',
                rubrik: 'Väg 1',
                nyttaNu: 'Snabb fix',
                prisAttGora: 'Lite tid',
                prisAttAvsta: 'Teknisk skuld'
              },
              {
                spar: 'kirurgisk_scripts',
                rubrik: 'Väg 2',
                nyttaNu: 'Stabil arkitektur',
                prisAttGora: 'Mer kod',
                prisAttAvsta: 'Ingenting'
              }
            ]
          };
          return {
            svar: `\`\`\`json\n${JSON.stringify(validJsonDraft)}\n\`\`\``,
            tokensAnvanda: 150
          };
        }
      };

      const draft = await genereraMellanCykelUtkast(mockAdapter, 'kontext dummy');
      expect(draft.biljettId).toBe('TCK-999');
      expect(draft.tvasparsForslag.length).toBe(2);
      expect(draft.rekommenderatVal).toBe('spara_och_kor');
    });

    it('should throw Error on invalid JSON or broken schema', async () => {
      const brokenAdapter: SessionAdapter = {
        skicka: async () => {
          return { svar: '{ invalid json' };
        }
      };

      await expect(genereraMellanCykelUtkast(brokenAdapter, 'dummy')).rejects.toThrow();
    });
  });

  describe('Mechanic Acceptance 4: korUtkastMeny', () => {
    const validDraft: MellanCykelUtkast = {
      biljettId: 'TCK-100',
      biljettMarkdown: '# Fix',
      rekommenderatVal: 'spara_och_kor',
      resonemangForlikas: 'Bra för mänsklig närhet.',
      tvasparsForslag: [
        {
          spar: 'vagen',
          rubrik: 'Spår A',
          nyttaNu: 'Nytta',
          prisAttGora: 'Pris',
          prisAttAvsta: 'Avstå'
        }
      ]
    };

    const mockPrompter: Prompter = async (fraga: string) => {
      const lower = fraga.toLowerCase();
      if (lower.includes('tomt enter') || lower.includes('ogiltigt')) {
        return ''; // Simulate empty enter
      }
      if (lower.includes('chatta')) {
        return '2'; // User eventually types 2
      }
      return '1';
    };

    it('should show choices with recommendation suffix and include resonemang and tvasparsforlag without Spara spec string', async () => {
      const originalLog = console.log;
      let loggedOutput = '';
      console.log = (msg: string) => {
        loggedOutput += msg + '\n';
      };

      const result = await korUtkastMeny({
        utkast: validDraft,
        prompter: mockPrompter
      });

      console.log = originalLog; // restore

      expect(loggedOutput).toContain('(rekommenderat)');
      expect(loggedOutput).toContain('Bra för mänsklig närhet.');
      expect(loggedOutput).toContain('Spår A');
      expect(loggedOutput).not.toContain('Spara spec');
      expect(result.beslut).toBeDefined();
    });

    it('should fall back to kassera after 3 empty enters', async () => {
      const emptyPrompter: Prompter = async () => '';

      const result = await korUtkastMeny({
        utkast: validDraft,
        prompter: emptyPrompter
      });

      expect(result.beslut).toBe('kassera');
    });

    it('should drive chat and save history up to maxChatRundor', async () => {
      let chatCallCount = 0;
      const chatCallback = async (fraga: string) => {
        chatCallCount++;
        return `Svar från AI på: ${fraga}`;
      };

      let promptTurn = 0;
      const chatPrompter: Prompter = async () => {
        promptTurn++;
        if (promptTurn === 1) return 'Berätta mer';
        return '1'; // Next time choose 1
      };

      const result = await korUtkastMeny({
        utkast: validDraft,
        prompter: chatPrompter,
        chattaMedAi: chatCallback,
        maxChatRundor: 3
      });

      expect(chatCallCount).toBeGreaterThan(0);
      expect(result.chatHistorik.length).toBeGreaterThan(0);
      expect(result.beslut).toBe('spara_och_kor');
    });

    it('should fall back to kassera if maxChatRundor is exceeded', async () => {
      const infiniteChatter: Prompter = async () => 'Fortsätt chatta';
      const chatCallback = async () => 'AI svar';

      const result = await korUtkastMeny({
        utkast: validDraft,
        prompter: infiniteChatter,
        chattaMedAi: chatCallback,
        maxChatRundor: 1
      });

      expect(result.beslut).toBe('kassera');
    });
  });
});
