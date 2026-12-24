import { describe, it, expect } from 'vitest';
import { skapaBidiLiveAdapter } from '../engine/bidiLiveAdapter';

describe('TCK-072B2 BidiLiveAdapter transitiva tester', () => {
  it('skapar sdk med httpOptions v1beta och konfigurerar korrekt', async () => {
    let capturedOptions: any = null;
    let capturedConnectParams: any = null;

    class MockSdk {
      constructor(options: any) {
        capturedOptions = options;
      }
      live = {
        connect: async (params: any) => {
          capturedConnectParams = params;
          return {
            sendClientContent: async () => {},
            close: async () => {},
            receiveStream: async function* () {}
          };
        }
      };
    }

    const adapter = skapaBidiLiveAdapter({
      apiKey: 'k-test',
      model: 'gemini-live-1',
      sdkConstructor: MockSdk as any,
    });

    await adapter.skicka({
      userPrompt: 'Hej',
      systemInstruction: 'Systemregel'
    } as any);

    expect(capturedOptions).toBeDefined();
    expect(capturedOptions.httpOptions).toEqual({ apiVersion: 'v1beta' });
    expect(capturedOptions.apiVersion).toBeUndefined();
    expect(capturedConnectParams.model).toBe('gemini-live-1');
    expect(capturedConnectParams.config.systemInstruction).toEqual({ parts: [{ text: 'Systemregel' }] });
    expect(capturedConnectParams.callbacks).toBeDefined();
    expect(typeof capturedConnectParams.callbacks.onmessage).toBe('function');
    expect(typeof capturedConnectParams.callbacks.onerror).toBe('function');
    expect(typeof capturedConnectParams.callbacks.onclose).toBe('function');
  });

  it('hanterar MINIMAL avslutning och extraherar text via callbacks', async () => {
    let capturedCallbacks: any = null;
    let closeCalls = 0;

    class MockSdk2 {
      constructor(options: any) {}
      live = {
        connect: async (params: any) => {
          capturedCallbacks = params.callbacks;
          return {
            sendClientContent: async () => {
              if (capturedCallbacks && capturedCallbacks.onmessage) {
                capturedCallbacks.onmessage({
                  serverContent: {
                    outputTranscription: { text: 'Hej ' },
                    turnComplete: false
                  }
                });
                capturedCallbacks.onmessage({
                  serverContent: {
                    modelTurn: {
                      parts: [
                        { text: 'världen' },
                        { text: 'dold', thought: true } as any
                      ]
                    },
                    turnComplete: true
                  }
                });
                if (capturedCallbacks.onclose) {
                   capturedCallbacks.onclose({ code: 1000 });
                }
              }
            },
            close: async () => {
              closeCalls++;
            }
          };
        }
      };
    }

    const adapter = skapaBidiLiveAdapter({
      apiKey: 'k-test',
      model: 'gemini-live-1',
      sdkConstructor: MockSdk2 as any,
      thinkingLevel: 'MINIMAL',
    });

    const res = await adapter.skicka({ userPrompt: 'Test' } as any);
    expect(res.svar).toBe('Hej världen');
    expect(closeCalls).toBe(1);
  });

  it('väntar på interactionStatus IDLE när thinkingLevel är HIGH', async () => {
    let capturedCallbacks: any = null;

    class MockSdk3 {
      constructor(options: any) {}
      live = {
        connect: async (params: any) => {
          capturedCallbacks = params.callbacks;
          return {
            sendClientContent: async () => {
              if (capturedCallbacks && capturedCallbacks.onmessage) {
                capturedCallbacks.onmessage({
                  serverContent: {
                    outputTranscription: { text: 'Steg 1 ' },
                    turnComplete: true,
                    interactionStatus: 'IN_PROGRESS'
                  }
                });
                capturedCallbacks.onmessage({
                  serverContent: {
                    modelTurn: {
                      parts: [{ text: 'Steg 2' }]
                    },
                    interactionStatus: 'IDLE'
                  }
                });
                if (capturedCallbacks.onclose) {
                  capturedCallbacks.onclose({ code: 1000 });
                }
              }
            },
            close: async () => {}
          };
        }
      };
    }

    const adapter = skapaBidiLiveAdapter({
      apiKey: 'k-test',
      model: 'gemini-live-1',
      sdkConstructor: MockSdk3 as any,
      thinkingLevel: 'HIGH',
    });

    const res = await adapter.skicka({ userPrompt: 'Test' } as any);
    expect(res.svar).toBe('Steg 1 Steg 2');
  });

  it('respekterar settled-vakt och propagerar fel korrekt', async () => {
    let capturedCallbacks: any = null;
    let errorEmittedCount = 0;
    const eventBus = {
      emit: (event: string, _err: any) => {
        if (event === 'error') errorEmittedCount++;
      }
    };

    class MockSdk4 {
      constructor(options: any) {}
      live = {
        connect: async (params: any) => {
          capturedCallbacks = params.callbacks;
          return {
            sendClientContent: async () => {
              if (capturedCallbacks && capturedCallbacks.onmessage) {
                capturedCallbacks.onmessage({
                  serverContent: {
                    turnComplete: true
                  }
                });
                capturedCallbacks.onmessage({
                  serverContent: {
                    modelTurn: { parts: [{ text: 'eftersläp' }] }
                  }
                });
                if (capturedCallbacks.onerror) {
                  capturedCallbacks.onerror(new Error('error efter avslut'));
                }
                if (capturedCallbacks.onclose) {
                  capturedCallbacks.onclose({ code: 1006 });
                }
              }
            },
            close: async () => {}
          };
        }
      };
    }

    const adapter = skapaBidiLiveAdapter({
      apiKey: 'k-test',
      model: 'gemini-live-1',
      sdkConstructor: MockSdk4 as any,
      eventBus,
      maxReconnectAttempts: 0,
    });

    const res = await adapter.skicka({ userPrompt: 'Test' } as any);
    expect(res.svar).toBe('');
    expect(errorEmittedCount).toBe(0);

    let errorEmittedCount2 = 0;
    const eventBus2 = {
      emit: (event: string, _err: any) => {
        if (event === 'error') errorEmittedCount2++;
      }
    };

    class MockSdk5 {
      constructor(options: any) {}
      live = {
        connect: async (params: any) => {
          capturedCallbacks = params.callbacks;
          return {
            sendClientContent: async () => {
              if (capturedCallbacks) {
                if (capturedCallbacks.onerror) {
                  capturedCallbacks.onerror(new Error('Kritiskt fel'));
                }
                if (capturedCallbacks.onclose) {
                  capturedCallbacks.onclose({ code: 1006 });
                }
              }
            },
            close: async () => {}
          };
        }
      };
    }

    const adapter2 = skapaBidiLiveAdapter({
      apiKey: 'k-test',
      model: 'gemini-live-1',
      sdkConstructor: MockSdk5 as any,
      eventBus: eventBus2,
      maxReconnectAttempts: 0,
    });

    await expect(adapter2.skicka({ userPrompt: 'FailTest' } as any)).rejects.toThrow('Kritiskt fel');
    expect(errorEmittedCount2).toBe(1);
  });
});
