import { beforeEach, describe, expect, it } from 'vitest';
import { 
  computeBackoffDelayMs, 
  isTransientLiveError, 
  skapaBidiLiveAdapter 
} from '../engine/bidiLiveAdapter';
import { runLiveSessionTurn } from '../engine/bidiLiveTurnRunner';
import { 
  isQuota1011Error, 
  activateStickyFallback, 
  resetLiveModelFallback, 
  shouldResetIdleTimer 
} from '../engine/bidiLiveModelPolicy';
import { SwarmEventBus } from '../../gemini_live_swarm/bus/swarmEventBus';
import { CompiledPrompt } from '../contracts/pathSchema';

class MockLiveSession {
  public closed = false;
  public sentPayloads: any[] = [];
  public toolResponsesSent: any[] = [];
  private messageQueue: any[] = [];

  constructor(
    private callbacks: any,
    private options: any,
    private failCode?: number
  ) {}

  public enqueueMessages(msgs: any[]) {
    this.messageQueue.push(...msgs);
  }

  public async triggerOpen() {
    if (this.callbacks && typeof this.callbacks.onopen === 'function') {
      await this.callbacks.onopen();
    }
    if (this.messageQueue.length > 0 && this.callbacks && typeof this.callbacks.onmessage === 'function') {
      setTimeout(async () => {
        for (const msg of this.messageQueue) {
          if (!this.closed && this.callbacks.onmessage) {
            await this.callbacks.onmessage(msg);
          }
        }
      }, 10);
    }
  }

  public async triggerError(err: any) {
    if (this.callbacks && typeof this.callbacks.onerror === 'function') {
      await this.callbacks.onerror(err);
    }
  }

  async sendClientContent(payload: any) {
    this.sentPayloads.push(payload);
    if (this.failCode === 1011 || (payload as any)?.trigger1011) {
      const err = new Error('Quota exceeded');
      (err as any).code = 1011;
      if (this.callbacks?.onerror) {
        setTimeout(() => this.callbacks.onerror(err), 10);
      }
      return;
    }

    if (this.messageQueue.length > 0 && this.callbacks?.onmessage) {
      setTimeout(async () => {
        for (const msg of this.messageQueue) {
          if (!this.closed && this.callbacks.onmessage) {
            await this.callbacks.onmessage(msg);
          }
        }
      }, 10);
    }
  }

  async sendToolResponse(payload: any) {
    this.toolResponsesSent.push(payload);
  }

  async *receiveStream() {
    for (const msg of this.messageQueue) {
      yield msg;
    }
  }

  async close() {
    this.closed = true;
  }
}

class MockSdkConstructor {
  public lastCreatedSession: MockLiveSession | null = null;
  public connectFailCode?: number;

  constructor(public clientOptions: any) {}

  live = {
    connect: async (connectOptions: any) => {
      if (this.connectFailCode) {
        const err = new Error('Connection failed');
        (err as any).code = this.connectFailCode;
        throw err;
      }
      const session = new MockLiveSession(connectOptions.callbacks, connectOptions, this.connectFailCode);
      this.lastCreatedSession = session;
      return session;
    }
  };
}

describe('TCK-063A: Bidi Live Resilience and Policy Tests', () => {
  beforeEach(() => {
    resetLiveModelFallback();
  });

  it('verifies 6th retry delay and timeout detection', () => {
    const delayFirst = computeBackoffDelayMs(0, 1000, 0, 6);
    expect(delayFirst).toBe(2000);

    const delaySixth = computeBackoffDelayMs(5, 1000, 0, 6);
    expect(delaySixth).toBe(60000);

    expect(isTransientLiveError(new Error('Connection timeout'))).toBe(true);
    expect(isTransientLiveError('A connection timeout occurred')).toBe(true);
    expect(isTransientLiveError(new Error('Authentication failed'))).toBe(false);
  });

  it('validates 1011 quota error detection and sticky fallback swapping', () => {
    expect(isQuota1011Error({ code: 1011 })).toBe(true);
    expect(isQuota1011Error('Resource exhausted')).toBe(true);
    expect(isQuota1011Error('Error 1011 happened')).toBe(true);
    expect(isQuota1011Error('Normal error')).toBe(false);

    const nextModel = activateStickyFallback('gemini-live-1', 'gemini-live-1', 'gemini-4-live');
    expect(nextModel).toBe('gemini-4-live');

    const exhausted = activateStickyFallback('gemini-4-live', 'gemini-live-1', 'gemini-4-live');
    expect(exhausted).toBeNull();
  });

  it('tests bidirectional sticky fallback loop in adapter', async () => {
    const eventBus = new SwarmEventBus();
    const sdkMock = new MockSdkConstructor({});
    sdkMock.connectFailCode = 1011;

    const adapter = skapaBidiLiveAdapter({
      apiKey: 'test-key',
      sdkConstructor: sdkMock,
      eventBus,
      maxReconnectAttempts: 1
    });

    const dummyPrompt: CompiledPrompt = {
      id: 'test',
      renderedContent: 'Hello',
      systemInstruction: 'Be helpful',
      version: '1'
    };

    let errorEmitted = false;
    eventBus.subscribe('error', () => {
      errorEmitted = true;
    });

    await expect(adapter.skicka(dummyPrompt)).rejects.toThrow();
    expect(errorEmitted).toBe(true);
  });

  it('ensures session stays open during async message delivery and closes in outer finally', async () => {
    const sdkMock = new MockSdkConstructor({});
    const config = {
      apiKey: 'test-apiKey',
      sdkConstructor: sdkMock,
      handshakeTimeoutMs: 100
    };

    const prompt: CompiledPrompt = {
      id: 'p1',
      renderedContent: 'Test prompt',
      version: '1'
    };

    const liveConnectOptions = {
      model: 'gemini-live-1',
      config: {}
    };

    let sessionStateInsideOnMessage: boolean | undefined = undefined;

    const turnPromise = runLiveSessionTurn(config, prompt, liveConnectOptions, async (msg) => {
      if (sdkMock.lastCreatedSession) {
        sessionStateInsideOnMessage = sdkMock.lastCreatedSession.closed;
      }
    });

    if (sdkMock.lastCreatedSession) {
      sdkMock.lastCreatedSession.enqueueMessages([{
        serverContent: {
          turnComplete: true,
          interactionStatus: 'IDLE'
        }
      }]);
      await sdkMock.lastCreatedSession.triggerOpen();
    }

    await turnPromise;

    expect(sessionStateInsideOnMessage).toBe(false);
    if (sdkMock.lastCreatedSession) {
      expect(sdkMock.lastCreatedSession.closed).toBe(true);
    }
  });

  it('checks exact idle timer reset logic', () => {
    const setupCompleteMsg = { serverContent: { setupComplete: true } };
    const inlineDataMsg = { serverContent: { modelTurn: { parts: [{ inlineData: {} }] } } };
    const textDeltaMsg = { serverContent: { serverContent: { delta: 'hello' } } };
    const generationCompleteMsg = { serverContent: { generationComplete: true } };

    expect(shouldResetIdleTimer(setupCompleteMsg, undefined)).toBe(false);
    expect(shouldResetIdleTimer(inlineDataMsg, undefined)).toBe(false);
    expect(shouldResetIdleTimer(textDeltaMsg, 'hello')).toBe(true);
    expect(shouldResetIdleTimer(generationCompleteMsg, undefined)).toBe(true);
  });
});
