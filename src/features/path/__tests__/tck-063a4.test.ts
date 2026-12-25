import { describe, test, expect, beforeEach } from 'vitest';
import {
  resetLiveModelFallback,
  activateStickyFallback,
  getEffectiveLiveModel,
  skapaBidiLiveAdapter
} from '..';

const sharedConnectedModels: string[] = [];

interface ModelResponse {
  text?: string;
  error?: any;
}

class ConcreteMockSdk {
  public options: any;
  public closed: boolean;
  public modelResponses: Record<string, ModelResponse>;

  constructor(options: any) {
    this.options = options;
    this.closed = false;
    this.modelResponses = {
      'custom-a': { error: { code: 1011, message: 'Quota exceeded for custom-a' } },
      'custom-b': { text: 'Svar från reservmodell custom-b' },
      'gemini-live-1': { text: 'Svar från primary modell gemini-live-1' },
      'gemini-4-live': { error: { code: 1011, message: 'Quota exceeded for gemini-4-live' } }
    };
  }

  public live = {
    connect: async (params: { model: string; config?: any; callbacks?: any }) => {
      sharedConnectedModels.push(params.model);

      const session = {
        sendClientContent: async (content: any) => {
          if (this.closed) return;
          const resp = this.modelResponses[params.model] || {};
          setTimeout(() => {
            if (this.closed || !params.callbacks) return;
            if (resp.error) {
              if (typeof params.callbacks.onerror === 'function') {
                params.callbacks.onerror(resp.error);
              }
            } else if (resp.text !== undefined) {
              if (typeof params.callbacks.onmessage === 'function') {
                params.callbacks.onmessage({
                  serverContent: {
                    modelTurn: {
                      parts: [{ text: resp.text }]
                    },
                    turnComplete: true
                  }
                });
              }
            }
          }, 0);
        },
        close: async () => {
          this.closed = true;
        }
      };

      return session;
    }
  };
}

describe('TCK-063A4 Dubbelriktad sticky 1011-modellväxling och kvot-fallback', () => {
  beforeEach(() => {
    resetLiveModelFallback();
    sharedConnectedModels.length = 0;
  });

  test('Metoder 1: Dubbelriktad policy med egna modellnamn', () => {
    resetLiveModelFallback();
    const firstFallback = activateStickyFallback('custom-b', 'custom-a', 'custom-b');
    expect(firstFallback).toBe('custom-a');

    const effective = getEffectiveLiveModel('custom-b', 'custom-a', 'custom-b');
    expect(effective).toBe('custom-a');

    const secondFallback = activateStickyFallback('custom-a', 'custom-a', 'custom-b');
    expect(secondFallback).toBeNull();
  });

  test('Metoder 2: Kvot-fallback vid maxReconnectAttempts: 0 med egna modellnamn', async () => {
    resetLiveModelFallback();
    const sdk = new ConcreteMockSdk({});
    sdk.modelResponses['custom-a'] = { error: { code: 1011, message: 'Quota exceeded for custom-a' } };
    sdk.modelResponses['custom-b'] = { text: 'Svar från reservmodell custom-b' };

    const adapter = skapaBidiLiveAdapter({
      apiKey: 'test-key',
      model: 'custom-a',
      fallbackModel: 'custom-b',
      maxReconnectAttempts: 0,
      sdkConstructor: class DynamicMockSdk extends ConcreteMockSdk {
        constructor(opts: any) {
          super(opts);
          this.modelResponses = sdk.modelResponses;
        }
      }
    });

    const result = await adapter.skicka({ renderedContent: 'Hej custom-a' });
    expect(result.svar).toBe('Svar från reservmodell custom-b');
    expect(sharedConnectedModels).toContain('custom-a');
    expect(sharedConnectedModels).toContain('custom-b');
    expect(sharedConnectedModels[0]).toBe('custom-a');
    expect(sharedConnectedModels[1]).toBe('custom-b');
  });

  test('Metoder 3: Sticky på efterföljande anrop samt avbrott när båda är uttömda', async () => {
    resetLiveModelFallback();
    let emittedError: any = null;
    const eventBus = {
      emit: (event: string, err: any) => {
        if (event === 'error') {
          emittedError = err;
        }
      }
    };

    const sdk = new ConcreteMockSdk({});
    sdk.modelResponses['custom-a'] = { error: { code: 1011, message: 'Quota exceeded a' } };
    sdk.modelResponses['custom-b'] = { error: { code: 1011, message: 'Quota exceeded b' } };

    const adapter = skapaBidiLiveAdapter({
      apiKey: 'test-key',
      model: 'custom-a',
      fallbackModel: 'custom-b',
      maxReconnectAttempts: 0,
      eventBus,
      sdkConstructor: class DynamicMockSdk extends ConcreteMockSdk {
        constructor(opts: any) {
          super(opts);
          this.modelResponses = sdk.modelResponses;
        }
      }
    });

    await expect(adapter.skicka({ renderedContent: 'Hej test' })).rejects.toThrow();
    expect(emittedError).not.toBeNull();
    expect(emittedError?.code).toBe(1011);
    expect(sharedConnectedModels).toContain('custom-a');
    expect(sharedConnectedModels).toContain('custom-b');

    const anropCount = sharedConnectedModels.length;
    await expect(adapter.skicka({ renderedContent: 'Hej test 2' })).rejects.toThrow();
    expect(sharedConnectedModels.length).toBe(anropCount + 1);
    expect(sharedConnectedModels[sharedConnectedModels.length - 1]).toBe('custom-b');
  });

  test('Metoder 4: Omvänd standardriktning utan explicit reservmodell', async () => {
    resetLiveModelFallback();
    const sdk = new ConcreteMockSdk({});
    sdk.modelResponses['gemini-4-live'] = { error: { code: 1011, message: 'Quota exceeded 4-live' } };
    sdk.modelResponses['gemini-live-1'] = { text: 'Svar från gemini-live-1' };

    const adapter = skapaBidiLiveAdapter({
      apiKey: 'test-key',
      model: 'gemini-4-live',
      maxReconnectAttempts: 0,
      sdkConstructor: class DynamicMockSdk extends ConcreteMockSdk {
        constructor(opts: any) {
          super(opts);
          this.modelResponses = sdk.modelResponses;
        }
      }
    });

    const result1 = await adapter.skicka({ renderedContent: 'Hej 4-live' });
    expect(result1.svar).toBe('Svar från gemini-live-1');
    expect(sharedConnectedModels[sharedConnectedModels.length - 1]).toBe('gemini-live-1');

    const firstCallCount = sharedConnectedModels.length;
    const result2 = await adapter.skicka({ renderedContent: 'Hej 4-live igen' });
    expect(result2.svar).toBe('Svar från gemini-live-1');
    expect(sharedConnectedModels.length).toBe(firstCallCount + 1);
    expect(sharedConnectedModels[sharedConnectedModels.length - 1]).toBe('gemini-live-1');
  });
});
