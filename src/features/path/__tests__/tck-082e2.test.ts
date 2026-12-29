import { expect, describe, it } from 'vitest';
import { runLiveSessionTurn } from '../engine/bidiLiveTurnRunner';

interface LiveConnectCallbacks {
  onopen?: () => Promise<void>;
  onmessage?: (msg: unknown) => Promise<void>;
  onerror?: (err: unknown) => Promise<void>;
  onclose?: (ev: { code: number }) => Promise<void>;
}

class TestSession {
  public closed = false;
  private callbacks: LiveConnectCallbacks;
  private timerList: NodeJS.Timeout[] = [];

  constructor(callbacks: LiveConnectCallbacks) {
    this.callbacks = callbacks;
  }

  async sendClientContent(_payload: unknown): Promise<void> {}

  async *receiveStream(): AsyncGenerator<unknown, void, unknown> {
    while (!this.closed) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      yield {};
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const t of this.timerList) {
      clearTimeout(t);
    }
    this.timerList = [];
  }

  protected scheduleMessage(ms: number, msg: unknown, checkFn?: () => void) {
    const t = setTimeout(async () => {
      if (checkFn) {
        checkFn();
      }
      if (!this.closed && this.callbacks.onmessage) {
        await this.callbacks.onmessage(msg);
      }
    }, ms);
    this.timerList.push(t);
  }
}

describe('TCK-082E2 Tänkandeläges-vakt mot förtida strömtystnad', () => {
  it('Krav 1: Tänkandeläge mot förtida strömtystnad', async () => {
    let sessionInstance: TestSession | null = null;

    class Session1 extends TestSession {
      async sendClientContent(_payload: unknown): Promise<void> {
        this.scheduleMessage(0, {
          serverContent: {
            modelTurn: {
              parts: [{ text: 'Analyserar</s> ' }],
            },
            turnComplete: true,
            generationComplete: true,
          },
        }, () => {
          expect(sessionInstance?.closed).toBe(false);
        });

        this.scheduleMessage(80, {
          serverContent: {
            modelTurn: {
              parts: [{ text: 'klart' }],
            },
            interactionStatus: 'IDLE',
          },
        }, () => {
          expect(sessionInstance?.closed).toBe(false);
        });
      }
    }

    class MockAiSdk1 {
      public live = {
        connect: async (options: { model: string; config: unknown; callbacks: LiveConnectCallbacks }) => {
          if (options.callbacks && options.callbacks.onopen) {
            await options.callbacks.onopen();
          }
          sessionInstance = new Session1(options.callbacks);
          return sessionInstance;
        },
      };
      constructor(_opts: unknown) {}
    }

    const config = {
      apiKey: 'test-key',
      sdkConstructor: MockAiSdk1,
      idleTimeoutMs: 25,
      generationCompleteIdleMs: 15,
    };
    const prompt = { userPrompt: 'Test' };
    const liveConnectOptions = {
      model: 'gemini-live-1',
      config: {
        thinkingConfig: { thinkingLevel: 'HIGH' },
      },
    };

    const result = await runLiveSessionTurn(config, prompt, liveConnectOptions);
    expect(result.svar).toBe('Analyserar klart');
    if (sessionInstance) {
      expect(sessionInstance.closed).toBe(true);
    }
  });

  it('Krav 2: Triangulerat tänkandeläge med toppnivå-IDLE', async () => {
    let sessionInstance: TestSession | null = null;

    class Session2 extends TestSession {
      async sendClientContent(_payload: unknown): Promise<void> {
        this.scheduleMessage(0, {
          serverContent: {
            modelTurn: {
              parts: [{ text: 'Steg A ' }],
            },
          },
        }, () => {
          expect(sessionInstance?.closed).toBe(false);
        });

        this.scheduleMessage(75, {
          interactionStatus: 'IDLE',
          serverContent: {
            modelTurn: {
              parts: [{ text: 'Steg B' }],
            },
          },
        }, () => {
          expect(sessionInstance?.closed).toBe(false);
        });
      }
    }

    class MockAiSdk2 {
      public live = {
        connect: async (options: { model: string; config: unknown; callbacks: LiveConnectCallbacks }) => {
          if (options.callbacks && options.callbacks.onopen) {
            await options.callbacks.onopen();
          }
          sessionInstance = new Session2(options.callbacks);
          return sessionInstance;
        },
      };
      constructor(_opts: unknown) {}
    }

    const config = {
      apiKey: 'test-key',
      sdkConstructor: MockAiSdk2,
      idleTimeoutMs: 20,
    };
    const prompt = { userPrompt: 'Test' };
    const liveConnectOptions = {
      model: 'gemini-live-1',
      config: {
        thinkingConfig: { thinkingLevel: 'MEDIUM' },
      },
    };

    const result = await runLiveSessionTurn(config, prompt, liveConnectOptions);
    expect(result.svar).toBe('Steg A Steg B');
    if (sessionInstance) {
      expect(sessionInstance.closed).toBe(true);
    }
  });

  it('Krav 3a: Kontrast i icke-tänkandeläge - förlängd tystnad', async () => {
    let sessionInstance: TestSession | null = null;

    class Session3a extends TestSession {
      async sendClientContent(_payload: unknown): Promise<void> {
        this.scheduleMessage(0, {
          serverContent: {
            outputTranscription: { text: '</s><ctrl0>' },
          },
        }, () => {
          expect(sessionInstance?.closed).toBe(false);
        });

        this.scheduleMessage(65, {
          serverContent: {
            modelTurn: {
              parts: [{ text: 'Riktigt svar</s>' }],
            },
            turnComplete: true,
          },
        }, () => {
          expect(sessionInstance?.closed).toBe(false);
        });
      }
    }

    class MockAiSdk3a {
      public live = {
        connect: async (options: { model: string; config: unknown; callbacks: LiveConnectCallbacks }) => {
          if (options.callbacks && options.callbacks.onopen) {
            await options.callbacks.onopen();
          }
          sessionInstance = new Session3a(options.callbacks);
          return sessionInstance;
        },
      };
      constructor(_opts: unknown) {}
    }

    const config = {
      apiKey: 'test-key',
      sdkConstructor: MockAiSdk3a,
      idleTimeoutMs: 25,
    };
    const prompt = { userPrompt: 'Test' };
    const liveConnectOptions = {
      model: 'gemini-live-1',
      config: {},
    };

    const result = await runLiveSessionTurn(config, prompt, liveConnectOptions);
    expect(result.svar).toBe('Riktigt svar');
    if (sessionInstance) {
      expect(sessionInstance.closed).toBe(true);
    }
  });

  it('Krav 3b: Kontrast i icke-tänkandeläge - tystnadstest utan slutsignal', async () => {
    let sessionInstance: TestSession | null = null;

    class Session3b extends TestSession {
      async sendClientContent(_payload: unknown): Promise<void> {
        this.scheduleMessage(0, {
          serverContent: {
            modelTurn: {
              parts: [{ text: 'Tystnadstest</s>' }],
            },
          },
        }, () => {
          expect(sessionInstance?.closed).toBe(false);
        });
      }
    }

    class MockAiSdk4b {
      public live = {
        connect: async (options: { model: string; config: unknown; callbacks: LiveConnectCallbacks }) => {
          if (options.callbacks && options.callbacks.onopen) {
            await options.callbacks.onopen();
          }
          sessionInstance = new Session3b(options.callbacks);
          return sessionInstance;
        },
      };
      constructor(_opts: unknown) {}
    }

    const config = {
      apiKey: 'test-key',
      sdkConstructor: MockAiSdk4b,
      idleTimeoutMs: 30,
    };
    const prompt = { userPrompt: 'Test' };
    const liveConnectOptions = {
      model: 'gemini-live-1',
      config: {},
    };

    const result = await runLiveSessionTurn(config, prompt, liveConnectOptions);
    expect(result.svar).toBe('Tystnadstest');
    if (sessionInstance) {
      expect(sessionInstance.closed).toBe(true);
    }
  });
});
