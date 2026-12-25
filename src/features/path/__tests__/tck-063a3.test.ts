import { describe, it, expect } from 'vitest';
import { runLiveSessionTurn } from '../engine/bidiLiveTurnRunner';

describe('TCK-063A3 Transient Tests', () => {
  it('should cleanly terminate turn on stream silence without dropping text', async () => {
    let capturedSession: any = null;
    let closedStatusBeforeMessage = true;

    class MockLiveSession {
      public closed = false;
      async sendClientContent(_data: any) {
        setTimeout(async () => {
          if (this.callbacks?.onmessage) {
            closedStatusBeforeMessage = this.closed;
            await this.callbacks.onmessage({
              serverContent: {
                modelTurn: {
                  parts: [{ text: 'Hello stream silence' }]
                }
              }
            });
          }
        }, 15);
      }
      async close() {
        this.closed = true;
      }
    }

    class MockAi {
      public live = {
        connect: async (_opts: any) => {
          capturedSession = new MockLiveSession();
          capturedSession.callbacks = _opts.callbacks;
          if (_opts.callbacks?.onopen) {
            await _opts.callbacks.onopen();
          }
          return capturedSession;
        }
      };
      constructor(_params: any) {}
    }

    const config = {
      apiKey: 'test-key',
      sdkConstructor: MockAi,
      idleTimeoutMs: 35
    };

    const prompt = { userPrompt: 'Hi' };
    const liveConnectOptions = { model: 'gemini-2.0-flash-exp', config: {} };

    const result = await Promise.race([
      runLiveSessionTurn(config, prompt, liveConnectOptions),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Test timed out')), 250))
    ]) as { svar: string; toolCallCount: number };

    expect(result.svar).toBe('Hello stream silence');
    expect(closedStatusBeforeMessage).toBe(false);
    expect(capturedSession.closed).toBe(true);
  });

  it('should pause stream silence during tool execution', async () => {
    let toolExecuted = false;

    class MockLiveSession {
      public closed = false;
      async sendClientContent(_data: any) {
        setTimeout(async () => {
          if (this.callbacks?.onmessage) {
            await this.callbacks.onmessage({
              serverContent: {
                modelTurn: {
                  parts: [{ text: 'Fetching tool...' }]
                }
              },
              toolCall: {
                functionCalls: [{ id: 'call-1', name: 'testTool', args: {} }]
              }
            });
          }
        }, 15);
      }
      async sendToolResponse(_data: any) {
        if (this.callbacks?.onmessage) {
          await this.callbacks.onmessage({
            serverContent: {
              modelTurn: {
                parts: [{ text: 'Tool result: done' }]
              },
              interactionStatus: 'IDLE'
            }
          });
        }
      }
      async close() {
        this.closed = true;
      }
    }

    class MockAi {
      public live = {
        connect: async (_opts: any) => {
          const session = new MockLiveSession();
          session.callbacks = _opts.callbacks;
          if (_opts.callbacks?.onopen) {
            await _opts.callbacks.onopen();
          }
          return session;
        }
      };
      constructor(_params: any) {}
    }

    const config = {
      apiKey: 'test-key',
      sdkConstructor: MockAi,
      idleTimeoutMs: 35,
      executeTool: async (_name: string, _args: any) => {
        await new Promise(r => setTimeout(r, 70));
        toolExecuted = true;
        return { result: 'success' };
      }
    };

    const prompt = { userPrompt: 'Run tool' };
    const liveConnectOptions = { model: 'gemini-2.0-flash-exp', config: {} };

    const result = await Promise.race([
      runLiveSessionTurn(config, prompt, liveConnectOptions),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Test timed out')), 450))
    ]) as { svar: string; toolCallCount: number };

    expect(toolExecuted).toBe(true);
    expect(result.svar).toBe('Fetching tool...Tool result: done');
    expect(result.toolCallCount).toBe(1);
  });

  it('should preserve trailing text in IDLE packet', async () => {
    let callCount = 0;

    class MockLiveSession {
      public closed = false;
      async sendClientContent(_data: any) {
        setTimeout(async () => {
          if (this.callbacks?.onmessage) {
            await this.callbacks.onmessage({
              serverContent: {
                modelTurn: {
                  parts: [{ text: 'First part ' }]
                }
              }
            });
            await this.callbacks.onmessage({
              interactionStatus: 'IDLE',
              serverContent: {
                modelTurn: {
                  parts: [{ text: 'Second part' }]
                }
              }
            });
          }
        }, 15);
      }
      async close() {
        this.closed = true;
      }
    }

    class MockAi {
      public live = {
        connect: async (_opts: any) => {
          const session = new MockLiveSession();
          session.callbacks = _opts.callbacks;
          if (_opts.callbacks?.onopen) {
            await _opts.callbacks.onopen();
          }
          return session;
        }
      };
      constructor(_params: any) {}
    }

    const config = {
      apiKey: 'test-key',
      sdkConstructor: MockAi,
      idleTimeoutMs: 12000
    };

    const prompt = { userPrompt: 'Talk' };
    const liveConnectOptions = { model: 'gemini-2.0-flash-exp', config: {} };

    const onMessageReceived = async (_msg: any) => {
      callCount++;
    };

    const result = await Promise.race([
      runLiveSessionTurn(config, prompt, liveConnectOptions, onMessageReceived),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Test timed out')), 250))
    ]) as { svar: string; toolCallCount: number };

    expect(result.svar).toBe('First part Second part');
    expect(callCount).toBe(2);
  });

  it('should terminate thinking mode on top-level IDLE', async () => {
    class MockLiveSession {
      public closed = false;
      async sendClientContent(_data: any) {
        setTimeout(async () => {
          if (this.callbacks?.onmessage) {
            await this.callbacks.onmessage({
              serverContent: {
                turnComplete: true,
                modelTurn: { parts: [{ text: 'Thinking...' }] }
              }
            });
            setTimeout(async () => {
              if (this.callbacks?.onmessage) {
                await this.callbacks.onmessage({
                  interactionStatus: 'IDLE'
                });
              }
            }, 30);
          }
        }, 15);
      }
      async close() {
        this.closed = true;
      }
    }

    class MockAi {
      public live = {
        connect: async (_opts: any) => {
          const session = new MockLiveSession();
          session.callbacks = _opts.callbacks;
          if (_opts.callbacks?.onopen) {
            await _opts.callbacks.onopen();
          }
          return session;
        }
      };
      constructor(_params: any) {}
    }

    const config = {
      apiKey: 'test-key',
      sdkConstructor: MockAi,
      idleTimeoutMs: 12000
    };

    const prompt = { userPrompt: 'Think' };
    const liveConnectOptions = {
      model: 'gemini-2.0-flash-exp',
      config: { thinkingConfig: { thinkingBudget: 1024 } }
    };

    const result = await Promise.race([
      runLiveSessionTurn(config, prompt, liveConnectOptions),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Test timed out')), 250))
    ]) as { svar: string; toolCallCount: number };

    expect(result.svar).toBe('Thinking...');
  });
});
