import { describe, it, expect } from 'vitest';
import { runLiveSessionTurn } from '../engine/bidiLiveTurnRunner';

describe('transient_TCK-063A2 hermetic test suite', () => {
  it('verifies idleTimer closing, IDLE packet text preservation, and top-level IDLE handling', async () => {
    let closed = false;
    let registeredCallbacks: any = null;

    class MockLiveSession {
      public isClosed = false;
      async sendClientContent(_payload: any) {
        setTimeout(async () => {
          if (registeredCallbacks && registeredCallbacks.onmessage) {
            await registeredCallbacks.onmessage({
              serverContent: {
                parts: [{ text: 'Del ett' }],
                turnComplete: false
              },
              interactionStatus: 'ACTIVE'
            });

            await registeredCallbacks.onmessage({
              serverContent: {
                parts: [{ text: ' och del två' }],
                interactionStatus: 'IDLE'
              },
              interactionStatus: 'IDLE'
            });
          }
        }, 10);
      }
      async close() {
        this.isClosed = true;
        closed = true;
      }
    }

    class MockSdk {
      public live = {
        connect: async (options: { callbacks: any }) => {
          registeredCallbacks = options.callbacks;
          const session = new MockLiveSession();
          if (options.callbacks && options.callbacks.onopen) {
            await options.callbacks.onopen();
          }
          return session;
        }
      };
      constructor(_opts: any) {}
    }

    const config = {
      apiKey: 'test-api-key',
      sdkConstructor: MockSdk,
      idleTimeoutMs: 100
    };

    const prompt = { userPrompt: 'Hejsan' };
    const liveConnectOptions = {
      model: 'models/gemini-2.0-flash-exp',
      config: { thinkingConfig: null }
    };

    expect(closed).toBe(false);

    const result = await runLiveSessionTurn(config, prompt, liveConnectOptions);

    expect(closed).toBe(true);
    expect(result.svar).toBe('Del ett och del två');
    expect(result.toolCallCount).toBe(0);
  });
});
