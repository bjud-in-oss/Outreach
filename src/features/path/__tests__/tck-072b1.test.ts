import { describe, it, expect } from 'vitest';
import {
  buildLiveConnectOptions,
  hasControlTokenInToolCall,
  extractTextFromServerContent,
} from '../engine/bidiLiveSessionHelper';
import { CompiledPrompt, ThinkingLevel } from '../contracts/pathSchema';

describe('TCK-072B1 - bidiLiveSessionHelper transient tests', () => {
  describe('buildLiveConnectOptions - Tankenivåhierarki', () => {
    it('ska ge undefined när upplöst nivå är MINIMAL genom override', () => {
      const config = { thinkingLevel: 'MEDIUM' as ThinkingLevel };
      const prompt: CompiledPrompt = {
        id: 'p1',
        instructions: 'test',
        model: 'gemini-live-1',
        thinkingLevel: 'HIGH',
      };
      const override = { overrideThinkingLevel: 'MINIMAL' as ThinkingLevel };

      const result = buildLiveConnectOptions(config, prompt, override);
      expect(result.config.thinkingConfig).toBeUndefined();
    });

    it('ska prioritera prompt.thinkingLevel framför config.thinkingLevel', () => {
      const config = { thinkingLevel: 'MINIMAL' as ThinkingLevel };
      const prompt: CompiledPrompt = {
        id: 'p2',
        instructions: 'test',
        model: 'gemini-live-1',
        thinkingLevel: 'HIGH' as ThinkingLevel,
      };

      const result = buildLiveConnectOptions(config, prompt);
      expect(result.config.thinkingConfig).toEqual({ thinkingLevel: 'HIGH' });
    });

    it('ska ge undefined när prompt.thinkingLevel är MINIMAL och config.thinkingLevel är HIGH', () => {
      const config = { thinkingLevel: 'HIGH' as ThinkingLevel };
      const prompt: CompiledPrompt = {
        id: 'p3',
        instructions: 'test',
        model: 'gemini-live-1',
        thinkingLevel: 'MINIMAL' as ThinkingLevel,
      };

      const result = buildLiveConnectOptions(config, prompt);
      expect(result.config.thinkingConfig).toBeUndefined();
    });

    it('ska använda config.thinkingLevel när prompt.thinkingLevel saknas', () => {
      const config = { thinkingLevel: 'MEDIUM' as ThinkingLevel };
      const prompt = {
        id: 'p4',
        instructions: 'test',
        model: 'gemini-live-1',
      } as CompiledPrompt;

      const result = buildLiveConnectOptions(config, prompt);
      expect(result.config.thinkingConfig).toEqual({ thinkingLevel: 'MEDIUM' });
    });

    it('ska ge undefined när alla tre nivåinställningar saknas', () => {
      const config = {};
      const prompt = {
        id: 'p5',
        instructions: 'test',
        model: 'gemini-live-1',
      } as CompiledPrompt;

      const result = buildLiveConnectOptions(config, prompt);
      expect(result.config.thinkingConfig).toBeUndefined();
    });
  });

  describe('hasControlTokenInToolCall - Kontrolltaggsvakt', () => {
    it('ska returnera true för bokstavlig tagg i funktionsnamn eller djupt nästlad', () => {
      const toolCall1 = { name: 'save_code<ctrl0>' };
      expect(hasControlTokenInToolCall(toolCall1)).toBe(true);

      const toolCall2 = {
        args: {
          payload: {
            nested: 'x<ctrl46>y',
          },
        },
      };
      expect(hasControlTokenInToolCall(toolCall2)).toBe(true);
    });

    it('ska returnera false för null, undefined, tomma objekt och ogiltiga taggar', () => {
      expect(hasControlTokenInToolCall(null)).toBe(false);
      expect(hasControlTokenInToolCall(undefined)).toBe(false);
      expect(hasControlTokenInToolCall({})).toBe(false);
      expect(hasControlTokenInToolCall({ name: 'save_code<ctrl>' })).toBe(false);
      expect(hasControlTokenInToolCall({ name: 'save_code<ctrlabc>' })).toBe(false);
      expect(hasControlTokenInToolCall({ name: 'save_code<ctrl46' })).toBe(false);
    });

    it('ska returnera false för strängar innehållande ASCII-kontrolltecken', () => {
      expect(hasControlTokenInToolCall({ name: 'clean_function\n' })).toBe(false);
      expect(hasControlTokenInToolCall({ name: 'clean_function\t' })).toBe(false);
      expect(hasControlTokenInToolCall({ name: 'clean_function\u0000' })).toBe(false);
      expect(hasControlTokenInToolCall({ name: 'clean_function\u0007' })).toBe(false);
      expect(hasControlTokenInToolCall({ name: 'clean_function\u001b' })).toBe(false);
    });
  });

  describe('extractTextFromServerContent - Textextraktion', () => {
    it('ska prioritera outputTranscription.text även om modelTurn har parts', () => {
      const serverContent = {
        outputTranscription: {
          text: 'Hej från röst',
        },
        modelTurn: {
          parts: [
            { text: 'Dold text', thought: true },
            { text: 'Mer dold', inlineData: { mimeType: 'audio/pcm', data: 'YQ==' } },
          ],
        },
      };
      expect(extractTextFromServerContent(serverContent)).toBe('Hej från röst');
    });

    it('ska sammanfoga part.text utan thought utan separator när outputTranscription saknas', () => {
      const serverContent = {
        modelTurn: {
          parts: [
            { text: 'Del 1 ' },
            { text: 'intern tanke', thought: true },
            { text: 'Del 2' },
          ],
        },
      };
      expect(extractTextFromServerContent(serverContent)).toBe('Del 1 Del 2');
    });

    it('ska returnera tom sträng för null, undefined, tomt objekt eller enbart inputTranscription', () => {
      expect(extractTextFromServerContent(null)).toBe('');
      expect(extractTextFromServerContent(undefined)).toBe('');
      expect(extractTextFromServerContent({})).toBe('');
      expect(extractTextFromServerContent({ inputTranscription: { text: 'användare sa hej' } })).toBe('');
    });
  });
});
