import { describe, it, expect } from 'vitest';
import { BidiLiveAdapterConfigSchema, ThinkingLevelSchema, CompiledPrompt } from '../contracts/pathSchema';
import { buildLiveConnectOptions } from '../engine/bidiLiveSessionHelper';
import { skapaBidiLiveAdapter } from '../engine/bidiLiveAdapter';

describe('TCK-072: BidiLiveAdapter and gemini-live-1 upgrade verification', () => {
  describe('1. BidiLiveAdapterConfigSchema and ThinkingLevelSchema SSOT', () => {
    it('should export ThinkingLevelSchema with correct variants and set proper defaults', () => {
      const validLevels = ['MINIMAL', 'LOW', 'MEDIUM', 'HIGH'];
      for (const level of validLevels) {
        expect(ThinkingLevelSchema.parse(level)).toBe(level);
      }

      const parsedDefault = BidiLiveAdapterConfigSchema.parse({});
      expect(parsedDefault.model).toBe('gemini-live-1');
      expect(parsedDefault.fallbackModel).toBe('gemini-4-live');
      expect(parsedDefault.thinkingLevel).toBe('MINIMAL');

      const overrideConfig = BidiLiveAdapterConfigSchema.parse({
        model: 'custom-model',
        fallbackModel: 'backup-model',
        thinkingLevel: 'HIGH',
      });
      expect(overrideConfig.model).toBe('custom-model');
      expect(overrideConfig.fallbackModel).toBe('backup-model');
      expect(overrideConfig.thinkingLevel).toBe('HIGH');
    });

    it('should reject invalid thinkingLevel values', () => {
      const badConfig = { thinkingLevel: 'ULTIMATE' as unknown };
      expect(() => BidiLiveAdapterConfigSchema.parse(badConfig)).toThrow();
    });
  });

  describe('2. buildLiveConnectOptions generation', () => {
    it('should generate correct connect options for MINIMAL modality TEXT without mutating input', () => {
      const config = {
        model: 'gemini-live-1',
        modality: 'TEXT' as const,
        thinkingLevel: 'MINIMAL' as const,
      };
      const prompt: CompiledPrompt = {
        systemPrompt: 'Be concise.',
        userPrompt: 'Hello world',
      };
      const configCopy = JSON.parse(JSON.stringify(config));

      const result = buildLiveConnectOptions(config, prompt);

      expect(result.model).toBe('gemini-live-1');
      expect(result.config.responseModalities).toEqual(['TEXT']);
      expect(result.config.outputAudioTranscription).toBeUndefined();
      expect(result.config.systemInstruction).toEqual({ parts: [{ text: 'Be concise.' }] });
      expect(result.config.thinkingConfig).toBeUndefined();

      expect(config).toEqual(configCopy);
    });

    it('should generate correct connect options for AUDIO HIGH with behavioral tool modification', () => {
      const sampleTool = {
        function_declarations: [
          { name: 'getCurrentWeather', description: 'Get weather' }
        ]
      };
      const config = {
        model: 'gemini-live-1',
        modality: 'AUDIO' as const,
        thinkingLevel: 'HIGH' as const,
        tools: [sampleTool],
      };
      const prompt: CompiledPrompt = {
        userPrompt: 'Check weather',
      };

      const result = buildLiveConnectOptions(config, prompt, { forceBlockingTools: false });

      expect(result.config.responseModalities).toEqual(['AUDIO', 'TEXT']);
      expect(result.config.outputAudioTranscription).toEqual({ enabled: true });
      expect(result.config.thinkingConfig).toEqual({ thinkingLevel: 'HIGH' });
      expect(result.config.tools[0].function_declarations[0].behavior).toBe('NON_BLOCKING');

      const blockingResult = buildLiveConnectOptions(config, prompt, { forceBlockingTools: true });
      expect(blockingResult.config.tools[0].function_declarations[0].behavior).toBe('BLOCKING');

      expect(config.tools[0].function_declarations[0].behavior).toBeUndefined();
    });
  });

  describe('3. skapaBidiLiveAdapter v1beta initialization and text accumulation', () => {
    it('should initialize with v1beta and accumulate text from both modelTurn and outputTranscription', async () => {
      let capturedApiVersion = '';
      let sentContentPayload: any = null;
      let closedSessionCount = 0;

      const mockSession = {
        sendClientContent: async (payload: any) => {
          sentContentPayload = payload;
        },
        sendToolResponse: async () => {},
        close: async () => {
          closedSessionCount++;
        },
        receiveStream: async function* () {
          yield {
            serverContent: {
              modelTurn: {
                parts: [{ text: 'Hello ' }]
              },
              turnComplete: false,
              interactionStatus: 'IN_PROGRESS'
            }
          };
          yield {
            serverContent: {
              outputTranscription: {
                text: 'from transcript.'
              },
              turnComplete: true,
              interactionStatus: 'IDLE'
            }
          };
        }
      };

      const mockSdk = class {
        live: any;
        constructor(options: { apiKey: string; apiVersion: string }) {
          capturedApiVersion = options.apiVersion;
          this.live = {
            connect: async () => mockSession
          };
        }
      };

      const adapter = skapaBidiLiveAdapter({
        apiKey: 'test-key',
        sdkConstructor: mockSdk,
        model: 'gemini-live-1',
        thinkingLevel: 'HIGH'
      });

      const result = await adapter.skicka({ userPrompt: 'Test prompt' });

      expect(capturedApiVersion).toBe('v1beta');
      expect(sentContentPayload.turns[0].parts[0].text).toBe('Test prompt');
      expect(sentContentPayload.turnComplete).toBe(true);
      expect(result.svar).toBe('Hello from transcript.');
      expect(closedSessionCount).toBe(1);
    });
  });

  describe('4. Safe single fallback loop on empty HIGH tool execution', () => {
    it('should fallback to MINIMAL blocking session when HIGH tool call yields no functionCalls', async () => {
      let sessionOpenedCount = 0;
      const executedTools: string[] = [];

      const createMockSession = (name: string) => ({
        sendClientContent: async () => {},
        sendToolResponse: async () => {},
        close: async () => {},
        receiveStream: async function* () {
          sessionOpenedCount++;
          if (name === 'HIGH_SESSION') {
            yield {
              toolCall: { functionCalls: [] }
            };
          }
        }
      });

      const mockSdk = class {
        live: any;
        constructor() {
          this.live = {
            connect: async () => {
              if (sessionOpenedCount === 0) {
                return createMockSession('HIGH_SESSION');
              }
              return createMockSession('fallback_MINIMAL');
            }
          };
        }
      };

      const adapter = skapaBidiLiveAdapter({
        apiKey: 'test-key',
        sdkConstructor: mockSdk,
        model: 'gemini-live-1',
        thinkingLevel: 'HIGH',
        tools: [{ name: 'dummyTool' }],
        executeTool: async (name: string) => {
          executedTools.push(name);
          return { result: 'none' };
        }
      });

      const result = await adapter.skicka({ userPrompt: 'Run tool' });

      expect(sessionOpenedCount).toBe(2);
      expect(executedTools.length).toBe(0);
      expect(result.svar).toBe('');
    });
  });
});
