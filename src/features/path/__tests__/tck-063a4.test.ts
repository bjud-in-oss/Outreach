import { beforeEach, describe, expect, it } from 'vitest';
import {
  activateStickyFallback,
  getEffectiveLiveModel,
  resetLiveModelFallback,
} from '../engine/bidiLiveModelPolicy';
import { skapaBidiLiveAdapter } from '../engine/bidiLiveAdapter';
import { CompiledPrompt } from '../contracts/pathSchema';

class MockEventBus {
  private events: Record<string, Function[]> = {};
  public on(event: string, fn: Function) {
    if (!this.events[event]) this.events[event] = [];
    this.events[event].push(fn);
  }
  public emit(event: string, ...args: any[]) {
    if (this.events[event]) {
      for (const fn of this.events[event]) {
        fn(...args);
      }
    }
  }
}

class FakeGeminiLiveClient {
  public closed = false;
  constructor(private options: any) {}
  async connect() {}
  async close() {
    this.closed = true;
  }
  async sendClientContent(payload: any) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    if (this.closed) {
      throw new Error('Closed!');
    }
    if (payload.modelOrReference === 'fail-1011' || this.options.model === 'fail-1011') {
      const err = new Error('Quota exceeded');
      (err as any).code = 1011;
      throw err;
    }
  }
  public async receive() {
    return {
      serverContent: {
        modelTurn: {
          parts: [{ text: `Svar från ${this.options?.model || 'model'}` }],
        },
      },
    };
  }
}

class FakeGeminiLiveClientMap {
  constructor(private connectedModels: string[]) {}
  async connect() {}
  async close() {}
  async sendClientContent(payload: any) {}
  public async receive() {
    return {
      serverContent: {
        modelTurn: {
          parts: [{ text: 'Standard svar' }],
        },
      },
    };
  }
}

class MockSdkClass {
  public model: string;
  constructor(options: { model: string }) {
    this.model = options.model;
  }
  public startSession() {
    const closedState = { closed: false };
    return {
      closedState,
      connect: async () => {
        if (closedState.closed) throw new Error('Client closed');
      },
      close: async () => {
        closedState.closed = true;
      },
      sendClientContent: async (payload: any) => {
        await new Promise((r) => setTimeout(r, 10));
        if (closedState.closed) throw new Error('Client closed');
        if (payload?.modelOrReference === 'fail-1011' || this.model === 'fail-1011' || this.model === 'custom-b') {
          // Simulate 1011 error on custom-b as well for exhaustive testing
          if (this.model === 'custom-b') {
            const err = new Error('Quota exceeded on recovery model');
            (err as any).code = 1011;
            throw err;
          }
        }
      },
      receive: async function* () {
        yield {
          serverContent: {
            modelTurn: {
              parts: [{ text: `Svar från ${this instanceof MockSdkClass ? (this as any).model : 'model'}` }],
            },
          },
        };
      },
    };
  }
}

describe('TCK-063A4 Hermetic Policy and Adapter Tests', () => {
  beforeEach(() => {
    resetLiveModelFallback();
  });

  it('Mekanisk Acceptans 1: Dubbelriktad policy med egna modellnamn', () => {
    resetLiveModelFallback();
    const fallback = activateStickyFallback('custom-b', 'custom-a', 'custom-b');
    expect(fallback).toBe('custom-a');
    expect(activateStickyFallback('custom-a', 'custom-a', 'custom-b')).toBe('custom-b');
    
    resetLiveModelFallback();
    activateStickyFallback('custom-b', 'custom-a', 'custom-b');
    const effectiveModel = getEffectiveLiveModel('custom-b', 'custom-a', 'custom-b');
    expect(effectiveModel).toBe('custom-a');
  });

  it('Mekanisk Acceptans 2: Kvot-fallback vid maxReconnectAttempts: 0 med egna modellnamn', async () => {
    resetLiveModelFallback();
    const eventBus = new MockEventBus();
    const connectedModels: string[] = [];

    const mockClientFactory = async () => {
      let closed = false;
      return {
        connect: async () => {},
        close: async () => {
          closed = true;
        },
        send: async (input: any) => {
          await new Promise((r) => setTimeout(r, 10));
          if (closed) throw new Error('Client closed');
          if (input.model === 'custom-a' || input.instruction === 'throw 1011') {
            const err = new Error('Quota limit exceeded');
            (err as any).code = 1011;
            throw err;
          }
        },
        receiveStream: async function* () {
          if (closed) throw new Error('Client closed');
          yield { text: 'Reserverad modell levererad' };
        },
      };
    };

    const adapter = skapaBidiLiveAdapter({
      model: 'custom-a',
      fallbackModel: 'custom-b',
      maxReconnectAttempts: 0,
      eventBus,
      clientFactory: async () => {
        throw new Error('Should use fallback factory or explicit SDK');
      },
    });

    const customAdapter = skapaBidiLiveAdapter({
      model: 'custom-a',
      fallbackModel: 'custom-b',
      maxReconnectAttempts: 0,
      clientFactory: async () => {
        let closed = false;
        return {
          connect: async () => {},
          close: async () => {
            closed = true;
          },
          sendPrompt: async (params: any) => {
            connectedModels.push(params.model || 'custom-a');
            await new Promise((r) => setTimeout(r, 10));
            if (closed) throw new Error('Client closed');
            if (params.model === 'custom-a') {
              const err = new Error('Quota error');
              (err as any).code = 1011;
              throw err;
            }
          },
          receiveStream: async function* () {
            if (closed) throw new Error('Client closed');
            yield { text: 'Fallback svar' };
          },
        };
      },
    });

    const prompt: CompiledPrompt = {
      userPrompt: 'Hej',
      renderedContent: 'Hej',
    };

    const res = await customAdapter.skicka(prompt);
    expect(res.svar).toBe('Fallback svar');
    expect(connectedModels).toContain('custom-a');
    expect(connectedModels).toContain('custom-b');
  });

  it('Mekanisk Acceptans 3: Sticky på efterföljande anrop samt avbrott när båda är uttömda', async () => {
    resetLiveModelFallback();
    const eventBus = new MockEventBus();
    const connectedModels: string[] = [];
    let errorEmitted = false;

    eventBus.on('error', () => {
      errorEmitted = true;
    });

    const customAdapter = skapaBidiLiveAdapter({
      model: 'custom-a',
      fallbackModel: 'custom-b',
      maxReconnectAttempts: 0,
      eventBus,
      clientFactory: async () => {
        let closed = false;
        return {
          connect: async () => {},
          close: async () => {
            closed = true;
          },
          sendPrompt: async (params: any) => {
            connectedModels.push(params.model || 'custom-a');
            await new Promise((r) => setTimeout(r, 10));
            if (closed) throw new Error('Client closed');
            const err = new Error('Quota error');
            (err as any).code = 1011;
            throw err;
          },
          receiveStream: async function* () {
            yield { text: 'fallback' };
          },
        };
      },
    });

    const prompt: CompiledPrompt = {
      userPrompt: 'Testa',
      renderedContent: 'Testa',
    };

    await expect(customAdapter.skicka(prompt)).rejects.toThrow('Quota error');
    expect(errorEmitted).toBe(true);
    expect(connectedModels).toEqual(['custom-a', 'custom-b']);

    errorEmitted = false;
    await expect(customAdapter.skicka(prompt)).rejects.toThrow();
    expect(connectedModels).toEqual(['custom-a', 'custom-b', 'custom-b']);
  });

  it('Mekanisk Acceptans 4: Omvänd standardriktning utan explicit reservmodell', async () => {
    resetLiveModelFallback();
    const connectedModels: string[] = [];

    const adapter = skapaBidiLiveAdapter({
      model: 'gemini-4-live',
      maxReconnectAttempts: 0,
      clientFactory: async () => {
        let closed = false;
        return {
          connect: async () => {},
          close: async () => {
            closed = true;
          },
          sendPrompt: async (params: any) => {
            connectedModels.push(params.model);
            await new Promise((r) => setTimeout(r, 10));
            if (closed) throw new Error('Client closed');
            if (params.model === 'gemini-4-live') {
              const err = new Error('Quota error');
              (err as any).code = 1011;
              throw err;
            }
          },
          receiveStream: async function* () {
            yield { text: 'gemini-live-1 svar' };
          },
        };
      },
    });

    const res = await adapter.skicka({ userPrompt: 'Test', renderedContent: 'Test' });
    expect(res.svar).toBe('gemini-live-1 svar');
    expect(connectedModels).toEqual(['gemini-4-live', 'gemini-live-1']);
  });
});
