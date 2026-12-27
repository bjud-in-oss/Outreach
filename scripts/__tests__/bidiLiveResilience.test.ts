import { describe, it, expect, beforeEach } from 'vitest';
import {
  resolvePhaseModel,
  isQuota1011Close,
  shouldResetIdleTimer,
  shouldResetReconnectAttempts,
  resetLiveModelFallback,
  stripLiveControlTags,
} from '../lib/liveModelPolicy.js';
import { BidiLiveSession } from '../bidiLiveRunner.js';

describe('BidiLiveResilience', () => {
  beforeEach(() => {
    resetLiveModelFallback();
  });

  describe('Model Policy Utils', () => {
    it('resolvePhaseModel handles chat and code correctly', () => {
      const mockEnv = { LIVE_MODEL_CHAT: 'custom-chat-model', LIVE_MODEL: 'custom-code-model' };
      expect(resolvePhaseModel('chat', mockEnv)).toBe('custom-chat-model');
      expect(resolvePhaseModel('code', mockEnv)).toBe('custom-code-model');
      expect(resolvePhaseModel('chat', {})).toBe('gemini-4-live');
      expect(resolvePhaseModel('code', {})).toBe('gemini-live-1');
    });

    it('isQuota1011Close identifies quota and 1011 errors', () => {
      expect(isQuota1011Close(1011)).toBe(true);
      expect(isQuota1011Close('1011')).toBe(true);
      expect(isQuota1011Close(500, 'Resource exhausted')).toBe(true);
      expect(isQuota1011Close(500, 'quota exceeded')).toBe(true);
      expect(isQuota1011Close(200, 'OK')).toBe(false);
    });

    it('shouldResetIdleTimer and shouldResetReconnectAttempts evaluate messages correctly', () => {
      const setupMsg = { setupComplete: {} };
      const inlineMsg = { serverContent: { modelTurn: { parts: [{ inlineData: {} }] } } };
      const deltaText = 'hello';
      const outputTranscriptionMsg = { serverContent: { outputTranscription: { text: 'transcription' } } };
      const genCompleteMsg = { serverContent: { generationComplete: true } };
      const modelTurnMsg = { serverContent: { modelTurn: { parts: [{ text: 'part text' }] } } };
      const toolCallMsg = { toolCall: { functionCalls: [{ name: 'testTool', id: '1', args: {} }] } };

      expect(shouldResetIdleTimer(setupMsg)).toBe(false);
      expect(shouldResetReconnectAttempts(setupMsg)).toBe(false);

      expect(shouldResetIdleTimer(inlineMsg)).toBe(false);
      expect(shouldResetReconnectAttempts(inlineMsg)).toBe(false);

      expect(shouldResetIdleTimer({}, deltaText)).toBe(true);
      expect(shouldResetReconnectAttempts({}, deltaText)).toBe(true);

      expect(shouldResetIdleTimer(outputTranscriptionMsg)).toBe(true);
      expect(shouldResetReconnectAttempts(outputTranscriptionMsg)).toBe(true);

      expect(shouldResetIdleTimer(genCompleteMsg)).toBe(true);
      expect(shouldResetReconnectAttempts(genCompleteMsg)).toBe(true);

      expect(shouldResetIdleTimer(modelTurnMsg)).toBe(true);
      expect(shouldResetReconnectAttempts(modelTurnMsg)).toBe(true);

      expect(shouldResetIdleTimer(toolCallMsg)).toBe(false);
      expect(shouldResetReconnectAttempts(toolCallMsg)).toBe(true);
    });
  });

  describe('BidiLiveSession Resilience', () => {
    it('switches model on 1011 failure and succeeds on fallback', async () => {
      let callCount = 0;
      const connectedModels: string[] = [];
      const mockAi = {
        live: {
          connect: async ({ model, callbacks }: { model: string; callbacks: any }) => {
            callCount++;
            connectedModels.push(model);
            if (callCount === 1) {
              setTimeout(() => {
                callbacks.onclose({ code: 1011, reason: 'Resource exhausted' });
              }, 10);
            } else {
              setTimeout(() => {
                callbacks.onopen?.();
              }, 10);
            }
            return {
              sendClientContent: async () => {},
            };
          },
        },
      };

      const session = new BidiLiveSession({
        ai: mockAi as any,
        model: 'gemini-live-1',
        systemInstruction: 'test',
      });

      await session.connect();
      expect(callCount).toBe(2);
      expect(connectedModels).toEqual(['gemini-live-1', 'gemini-4-live']);
      session.close();
    });

    it('aborts immediately when both models are exhausted', async () => {
      let callCount = 0;
      const connectedModels: string[] = [];
      const mockAi = {
        live: {
          connect: async ({ model, callbacks }: { model: string; callbacks: any }) => {
            callCount++;
            connectedModels.push(model);
            setTimeout(() => {
              callbacks.onclose({ code: 1011, reason: 'Resource exhausted' });
            }, 10);
            return {
              sendClientContent: async () => {},
            };
          },
        },
      };

      const session = new BidiLiveSession({
        ai: mockAi as any,
        model: 'gemini-live-1',
        systemInstruction: 'test',
      });

      await expect(session.connect()).rejects.toThrow();
      expect(callCount).toBe(2);
      expect(connectedModels).toEqual(['gemini-live-1', 'gemini-4-live']);
      session.close();
    });

    it('handles synchronous 1011 error in connect catch block', async () => {
      let callCount = 0;
      const connectedModels: string[] = [];
      const mockAi = {
        live: {
          connect: async ({ model }: { model: string }) => {
            callCount++;
            connectedModels.push(model);
            const err = new Error('Quota exceeded');
            (err as any).code = 1011;
            throw err;
          },
        },
      };

      const session = new BidiLiveSession({
        ai: mockAi as any,
        model: 'gemini-live-1',
        systemInstruction: 'test',
      });

      await expect(session.connect()).rejects.toThrow();
      expect(callCount).toBe(2);
      expect(connectedModels).toEqual(['gemini-live-1', 'gemini-4-live']);
      session.close();
    });

    it('resolves send() on turnComplete (no null reject)', async () => {
      let onMsg: any;
      const mockAi = { live: { connect: async ({ callbacks }: any) => {
        onMsg = callbacks.onmessage;
        setTimeout(() => callbacks.onopen?.(), 5);
        return { sendClientContent: () => setTimeout(() => onMsg({
          serverContent: { outputTranscription: { text: 'Hej</s>' }, turnComplete: true },
        }), 5), close: () => {} };
      } } };
      const s = new BidiLiveSession({ ai: mockAi as any, model: 'gemini-live-1', systemInstruction: 't' });
      expect(stripLiveControlTags('INGEN</s><ctrl46>')).toBe('INGEN');
      expect(await s.send('ping')).toBe('Hej');
      s.close();
    });

    it('handles EAI_AGAIN onerror before connect resolves without unhandled rejection', async () => {
      let n = 0;
      const mockAi = { live: { connect: async ({ callbacks }: any) => {
        n++;
        if (n === 1) {
          callbacks.onerror?.(new Error('getaddrinfo EAI_AGAIN'));
          callbacks.onclose?.({ code: 1006, reason: 'network down' });
          throw new Error('Live connection failed before setup completed');
        }
        setTimeout(() => callbacks.onopen?.(), 5);
        return { sendClientContent: async () => {}, close: () => {} };
      } } };
      const s = new BidiLiveSession({ ai: mockAi as any, model: 'gemini-live-1', systemInstruction: 't' });
      await s.connect();
      expect(n).toBe(2);
      s.close();
    });

    it('switches on code 1011 even with generic message without quota text', async () => {
      const models: string[] = [];
      const mockAi = { live: { connect: async ({ model, callbacks }: any) => {
        models.push(model);
        if (models.length === 1) { const e: any = new Error('Internal error'); e.code = 1011; throw e; }
        setTimeout(() => callbacks.onopen?.(), 5);
        return { sendClientContent: async () => {}, close: () => {} };
      } } };
      const s = new BidiLiveSession({ ai: mockAi as any, model: 'gemini-live-1', systemInstruction: 't' });
      await s.connect();
      expect(models).toEqual(['gemini-live-1', 'gemini-4-live']);
      s.close();
    });
  });
});
