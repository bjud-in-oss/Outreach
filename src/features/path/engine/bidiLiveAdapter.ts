import { BidiLiveAdapterConfig, SessionAdapter } from '../model/types';
import { CompiledPrompt } from '../contracts/pathSchema';
import { GoogleGenAI } from '@google/genai';
import { buildLiveConnectOptions, hasControlTokenInToolCall } from './bidiLiveSessionHelper';
import { runLiveSessionTurn } from './bidiLiveTurnRunner';
import { isQuota1011Error, activateStickyFallback, getEffectiveLiveModel } from './bidiLiveModelPolicy';

export function computeBackoffDelayMs(
  attempt: number, baseBackoffMs = 1000, maxJitterMs = 1000, maxReconnectAttempts = 6
): number {
  if (maxReconnectAttempts >= 6 && attempt >= maxReconnectAttempts - 1) {
    return 60000 + (maxJitterMs > 0 ? Math.floor(Math.random() * maxJitterMs) : 0);
  }
  const factor = attempt + 1;
  const backoff = Math.pow(2, factor) * baseBackoffMs;
  const jitter = maxJitterMs > 0 ? Math.floor(Math.random() * maxJitterMs) : 0;
  return backoff + jitter;
}

export function isTransientLiveError(err: unknown): boolean {
  if (!err) return false;
  const errStr = String(err);
  const code = (err as any).code;
  if (code && [1011, 1006, 503].includes(Number(code))) return true;
  return /\b(1011|1006|503|timeout)\b|handskakning|handshake|ECONNRESET|ETIMEDOUT/i.test(errStr);
}

export function skapaBidiLiveAdapter(
  config: Partial<BidiLiveAdapterConfig> & { clientFactory?: any; sdkConstructor?: any },
  explicitClientFactory?: any
): SessionAdapter {
  const eventBus = config.eventBus;
  const clientFactory = config.clientFactory || explicitClientFactory;

  return {
    async skicka(prompt: CompiledPrompt): Promise<{ svar: string; tokensAnvanda?: number }> {
      let svar = '';
      let tokensAnvanda = 0;

      if (clientFactory) {
        const requestedModel = config.model || 'gemini-live-1';
        let currentModel = getEffectiveLiveModel(requestedModel, 'gemini-live-1', config.fallbackModel || 'gemini-4-live');

        const maxRetries = config.maxReconnectAttempts !== undefined ? config.maxReconnectAttempts : 6;
        const maxAttempts = maxRetries + 1;
        let attempts = 0;

        while (attempts < maxAttempts) {
          attempts++;
          let client: any = null;
          try {
            client = await clientFactory();
            if (typeof client.connect === 'function') {
              await client.connect();
            }

            const instruction = prompt.systemPrompt || prompt.systemInstruction || prompt.instructions || '';
            const content = prompt.userPrompt || prompt.renderedContent || '';

            if (typeof client.sendPrompt === 'function') {
              await client.sendPrompt({ instruction, content, model: currentModel });
            } else if (typeof client.send === 'function') {
              await client.send({ instruction, content });
            }

            const streamSource = client.stream 
              ? client.stream 
              : (typeof client.receiveStream === 'function' ? client.receiveStream() : null);

            svar = '';
            tokensAnvanda = 0;
            if (streamSource) {
              for await (const chunk of streamSource) {
                if (chunk.text) {
                  svar += chunk.text;
                }
                if (chunk.usage) {
                  tokensAnvanda += chunk.usage;
                }
              }
            }
            break;
          } catch (err) {
            if (isQuota1011Error(err)) {
              if (client && typeof client.close === 'function') {
                try { await client.close(); } catch (e) { console.error('Close error on quota:', e); }
              }
              const fallback = activateStickyFallback(currentModel, 'gemini-live-1', config.fallbackModel);
              if (!fallback) {
                if (eventBus && typeof eventBus.emit === 'function') {
                  eventBus.emit('error', err);
                }
                throw err;
              }
              currentModel = fallback;
              attempts--;
              continue;
            }

            if (attempts >= maxAttempts || !isTransientLiveError(err)) {
              if (eventBus && typeof eventBus.emit === 'function') {
                eventBus.emit('error', err);
              }
              throw err;
            }
            const delay = computeBackoffDelayMs(attempts - 1, config.baseBackoffMs, config.maxJitterMs, maxRetries);
            await new Promise(r => setTimeout(r, delay));
          } finally {
            if (client && typeof client.close === 'function') {
              try { await client.close(); } catch (e) { console.error('Close error in finally:', e); }
            }
          }
        }
      } else {
        const apiKey = config.apiKey;
        if (!apiKey) {
          throw new Error('API-nyckel saknas för Gemini Live SDK');
        }

        const SdkClass = config.sdkConstructor || GoogleGenAI;
        const adapterConfig = {
          ...config,
          sdkConstructor: SdkClass,
          hasControlTokenInToolCall
        };
        
        const maxRetries = config.maxReconnectAttempts !== undefined ? config.maxReconnectAttempts : 6;
        const maxAttempts = maxRetries + 1;
        let attempts = 0;
        const requestedModel = config.model || 'gemini-live-1';
        let currentModel = getEffectiveLiveModel(requestedModel, 'gemini-live-1', config.fallbackModel || 'gemini-4-live');

        while (attempts < maxAttempts) {
          attempts++;
          try {
            const liveConnectOptions = buildLiveConnectOptions({ ...config, model: currentModel }, prompt);
            const liveConfig = liveConnectOptions.config || {};

            let turnResult = await runLiveSessionTurn(adapterConfig, prompt, liveConnectOptions);
            svar = turnResult.svar;

            const hasTools = Array.isArray(config.tools) && config.tools.length > 0;
            const hasExecuteTool = typeof config.executeTool === 'function';
            const isThinkingActive = Boolean(liveConfig.thinkingConfig);

            if (hasTools && hasExecuteTool && isThinkingActive && turnResult.toolCallCount === 0) {
              const downshiftOptions = buildLiveConnectOptions({ ...config, model: currentModel }, prompt, {
                overrideThinkingLevel: 'MINIMAL',
                forceBlockingTools: true
              });
              const downshiftResult = await runLiveSessionTurn(adapterConfig, prompt, downshiftOptions);
              svar = downshiftResult.svar;
            }

            break;
          } catch (err) {
            if (isQuota1011Error(err)) {
              const fallback = activateStickyFallback(currentModel, 'gemini-live-1', config.fallbackModel);
              if (!fallback) {
                if (eventBus && typeof eventBus.emit === 'function') {
                  eventBus.emit('error', err);
                }
                throw err;
              }
              currentModel = fallback;
              attempts--;
              continue;
            }

            if (attempts >= maxAttempts || !isTransientLiveError(err)) {
              if (eventBus && typeof eventBus.emit === 'function') {
                eventBus.emit('error', err);
              }
              throw err;
            }
            const delay = computeBackoffDelayMs(attempts - 1, config.baseBackoffMs, config.maxJitterMs, maxRetries);
            await new Promise(r => setTimeout(r, delay));
          }
        }
      }

      return { svar, tokensAnvanda };
    },
  };
}
