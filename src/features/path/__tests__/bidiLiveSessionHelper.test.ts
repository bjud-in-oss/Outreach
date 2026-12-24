import { describe, it, expect } from 'vitest';
import {
  ThinkingLevelSchema,
  BidiLiveAdapterConfigSchema,
} from '../contracts/pathSchema';
import { buildLiveConnectOptions } from '../engine/bidiLiveSessionHelper';

describe('TCK-072A: Zod-kontrakt och v1beta-konfigurationsbyggare', () => {
  describe('pathSchema.ts validering', () => {
    it('ska exportera rätt ThinkingLevel-värden och standardvärden', () => {
      const validLevels = ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'];
      validLevels.forEach((level) => {
        expect(ThinkingLevelSchema.safeParse(level).success).toBe(true);
      });

      const invalidParse = ThinkingLevelSchema.safeParse('INVALID_LEVEL');
      expect(invalidParse.success).toBe(false);

      const defaultConfig = BidiLiveAdapterConfigSchema.parse({});
      expect(defaultConfig.model).toBe('gemini-live-1');
      expect(defaultConfig.fallbackModel).toBe('gemini-4-live');
      expect(defaultConfig.thinkingLevel).toBe('MINIMAL');
      expect(defaultConfig.modality).toBe('AUDIO');
      expect(defaultConfig.maxReconnectAttempts).toBe(6);
    });
  });

  describe('buildLiveConnectOptions integration', () => {
    it('ska korrekt transformera konfiguration och prompter till v1beta-format utan att mutera indata', () => {
      const sampleTools = [
        {
          functionDeclarations: [
            {
              name: 'testTool',
              description: 'Testfunktion',
              parameters: { type: 'OBJECT', properties: {} },
            },
          ],
        },
      ];

      const configInput = {
        model: 'gemini-live-1',
        thinkingLevel: 'HIGH' as const,
        modality: 'AUDIO' as const,
        tools: sampleTools,
      };

      const promptInput = {
        systemInstruction: 'Du är en hjälpsam assistent.',
      };

      const result = buildLiveConnectOptions(configInput, promptInput, {
        forceBlockingTools: false,
      });

      expect(typeof result).toBe('object');
      expect(result).toHaveProperty('model');
      expect(result).toHaveProperty('config');
      expect(result).not.toHaveProperty('httpOptions');

      const liveConfig = result.config as any;
      expect(liveConfig.responseModalities).toEqual(['AUDIO']);
      expect(liveConfig.outputAudioTranscription).toEqual({});
      expect(liveConfig.thinkingConfig).toEqual({ thinkingLevel: 'HIGH' });
      expect(liveConfig.tools[0].functionDeclarations[0]).toHaveProperty(
        'behavior',
        'NON_BLOCKING'
      );

      // Verifiera att indata inte muterades
      expect(sampleTools[0].functionDeclarations[0]).not.toHaveProperty('behavior');
    });

    it('ska hantera TEXT-modalitet med minimal tänkande utan läckage', () => {
      const configInput = {
        modality: 'TEXT' as const,
        thinkingLevel: 'MINIMAL' as const,
      };

      const promptInput = {
        systemInstruction: 'Endast textinstruktion.',
        renderedContent: 'Detta ska inte läcka in.',
      };

      const result = buildLiveConnectOptions(configInput, promptInput);
      const liveConfig = result.config as any;

      expect(liveConfig.responseModalities).toEqual(['TEXT']);
      expect(liveConfig.outputAudioTranscription).toBeUndefined();
      expect(liveConfig.thinkingConfig).toBeUndefined();
      expect(liveConfig.systemInstruction).toEqual({
        parts: [{ text: 'Endast textinstruktion.' }],
      });
    });

    it('ska respektera forceBlockingTools override och utelämna systemInstruction vid avsaknad', () => {
      const sampleTools = [
        {
          functionDeclarations: [
            {
              name: 'blockingTool',
              description: 'Blockerande funktion',
            },
          ],
        },
      ];

      const configInput = {
        modality: 'AUDIO' as const,
        thinkingLevel: 'MINIMAL' as const,
        tools: sampleTools,
      };

      const promptInput = {
        userPrompt: 'Bara en användarprompt.',
      };

      const result = buildLiveConnectOptions(configInput, promptInput, {
        forceBlockingTools: true,
      });

      const liveConfig = result.config as any;
      expect(liveConfig.responseModalities).toEqual(['AUDIO']);
      expect(liveConfig.outputAudioTranscription).toEqual({});
      expect(liveConfig.thinkingConfig).toBeUndefined();
      expect(liveConfig.systemInstruction).toBeUndefined();
      expect(liveConfig.tools[0].functionDeclarations[0]).toHaveProperty(
        'behavior',
        'BLOCKING'
      );
    });
  });
});
