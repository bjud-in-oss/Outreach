import { describe, it, expect } from 'vitest';
import { hasControlTokenInToolCall } from '../engine/bidiLiveSessionHelper';
import { skapaBidiLiveAdapter } from '../engine/bidiLiveAdapter';
import { CompiledPrompt } from '../contracts/pathSchema';

describe('TCK-072B3 Hermetic Steel-Thread Tests', () => {
  describe('hasControlTokenInToolCall', () => {
    it('should correctly identify multiline control tags without failing on ascii control chars', () => {
      const validCall = {
        args: {
          code: 'const a = 1;\n<ctrl1>'
        }
      };
      expect(hasControlTokenInToolCall(validCall)).toBe(true);

      const invalidCall = {
        args: {
          code: 'const a = 1;\n\t\u0000\u001b'
        }
      };
      expect(hasControlTokenInToolCall(invalidCall)).toBe(false);
    });
  });

  describe('bidiLiveAdapter asynchronous boundary and IDLE handling', () => {
    it('should wait asynchronously for IDLE status without premature resolution', async () => {
      let capturedOnMessage: any = null;

      class MockSdk {
        live = {
          connect: async ({ callbacks }: any) => {
            capturedOnMessage = callbacks.onmessage;
            return {
              sendClientContent: async () => {
                setTimeout(async () => {
                  if (capturedOnMessage) {
                    await capturedOnMessage({
                      serverContent: {
                        modelTurn: { parts: [{ text: 'Steg 1 ', thought: false }] },
                        interactonStatus: 'IN_PROGRESS',
                        turnComplete: true
                      }
                    });
                    await capturedOnMessage({
                      serverContent: {
                        modelTurn: { parts: [{ text: 'Steg 2', thought: false }] },
                        interactionStatus: 'IDLE'
                      }
                    });
                  }
                }, 10);
              },
              close: async () => {}
            };
          }
        };
      }

      const adapter = skapaBidiLiveAdapter({
        apiKey: 'test-key',
        sdkConstructor: MockSdk,
        thinkingLevel: 'MINIMAL',
        maxReconnectAttempts: 0
      });

      const prompt: CompiledPrompt = {
        thinkingLevel: 'HIGH',
        userPrompt: 'Test prompt'
      };

      const result = await adapter.skicka(prompt);
      expect(result.svar).toBe('Steg 1 Steg 2');
    });
  });

  describe('tool execution and control token guarding', () => {
    it('should invoke executeTool for valid calls and return error for guarded control tags', async () => {
      const executedCalls: any[] = [];
      let capturedOnMessage: any = null;
      let capturedSendToolResponse: any = null;

      class MockSdk {
        live = {
          connect: async ({ callbacks }: any) => {
            capturedOnMessage = callbacks.onmessage;
            return {
              sendToolResponse: async (resp: any) => {
                capturedSendToolResponse = resp;
              },
              sendClientContent: async () => {
                setTimeout(async () => {
                  if (capturedOnMessage) {
                    await capturedOnMessage({
                      toolCall: {
                        functionCalls: [
                          {
                            id: 'c1',
                            name: 'save_code',
                            args: { code: 'const x = 1;\n' }
                          },
                          {
                            id: 'c2',
                            name: 'save_code',
                            args: { code: 'const x = 1;\n<ctrl2>' }
                          }
                        ]
                      },
                      serverContent: { interactionStatus: 'IDLE' }
                    });
                  }
                }, 10);
              },
              close: async () => {}
            };
          }
        };
      }

      const adapter = skapaBidiLiveAdapter({
        apiKey: 'test-key',
        sdkConstructor: MockSdk,
        maxReconnectAttempts: 0,
        executeTool: async (name: string, args: any) => {
          executedCalls.push({ name, args });
          return { success: true };
        }
      });

      const prompt: CompiledPrompt = { userPrompt: 'Run tools' };
      await adapter.skicka(prompt);

      expect(executedCalls.length).toBe(1);
      expect(executedCalls[0].name).toBe('save_code');

      expect(capturedSendToolResponse).toBeDefined();
      const responses = capturedSendToolResponse.functionResponses;
      expect(responses.length).toBe(2);
      expect(responses[0].id).toBe('c1');
      expect(responses[0].name).toBe('save_code');
      expect(responses[0].response).toEqual({ success: true });

      expect(responses[1].id).toBe('c2');
      expect(responses[1].name).toBe('save_code');
      expect(responses[1].response.error).toBeDefined();
    });
  });

  describe('automatic one-time fallback on zero tool calls', () => {
    it('should perform exactly one fallback session when initial session has 0 tool calls in high thinking mode', async () => {
      let connectCount = 0;
      let sessionIndex = 0;

      class MockSdk {
        constructor() {
          connectCount++;
        }
        live = {
          connect: async ({ callbacks }: any) => {
            const currentIdx = sessionIndex++;
            setTimeout(async () => {
              await callbacks.onmessage({
                serverContent: { interactionStatus: 'IDLE', modelTurn: { parts: [{ text: 'Bara prat', thought: false }] } }
              });
            }, 10);
            return {
              sendClientContent: async () => {},
              close: async () => {}
            };
          }
        };
      }

      const dummyTool = {
        functionDeclarations: [{ name: 'my_tool', parameters: { type: 'OBJECT', properties: {} } }]
      };

      const adapter = skapaBidiLiveAdapter({
        apiKey: 'test-key',
        sdkConstructor: MockSdk,
        maxReconnectAttempts: 0,
        tools: [dummyTool],
        executeTool: async () => ({})
      });

      const prompt: CompiledPrompt = { thinkingLevel: 'HIGH', userPrompt: 'Requesting tool' };
      const result = await adapter.skicka(prompt);

      expect(result.svar).toBe('Bara prat');
      expect(connectCount).toBe(2);
    });
  });
});
