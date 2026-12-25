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
        const client = await clientFactory();
        try {
          if (typeof client.connect === 'function') {
            await client.connect();
          }

          const instruction = prompt.systemPrompt || prompt.systemInstruction || prompt.instructions || '';
          const content = prompt.userPrompt || prompt.renderedContent || '';

          if (typeof client.send === 'function') {
            await client.send({ instruction, content });
          } else if (typeof client.sendPrompt === 'function') {
            await client.sendPrompt({ instruction, content });
          }

          const streamSource = client.stream 
            ? client.stream 
            : (typeof client.receiveStream === 'function' ? client.receiveStream() : null);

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
        } catch (err) {
          if (eventBus && typeof eventBus.emit === 'function') {
            eventBus.emit('error', err);
          }
          throw err;
        } finally {
          if (typeof client.close === 'function') {
            await client.close();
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
        let currentModel = config.model || 'gemini-live-1';

        const effectivePairPrimary = config.model || 'gemini-live-1';
        let effectivePairFallback = config.fallbackModel;
        if (!effectivePairFallback) {
          effectivePairFallback = effectivePairPrimary === 'gemini-4-live' ? 'gemini-live-1' : 'gemini-4-live';
        }

        const triedModels = new Set<string>();

        while (attempts < maxAttempts) {
          attempts++;
          try {
            const effectiveModel = getEffectiveLiveModel(currentModel, effectivePairPrimary, effectivePairFallback);
            triedModels.add(effectiveModel);
            const liveConnectOptions = buildLiveConnectOptions({ ...config, model: effectiveModel }, prompt);
            const liveConfig = liveConnectOptions.config || {};

            let turnResult = await runLiveSessionTurn(adapterConfig, prompt, liveConnectOptions);
            svar = turnResult.svar;

            const hasTools = Array.isArray(config.tools) && config.tools.length > 0;
            const hasExecuteTool = typeof config.executeTool === 'function';
            const isThinkingActive = Boolean(liveConfig.thinkingConfig);

            if (hasTools && hasExecuteTool && isThinkingActive && turnResult.toolCallCount === 0) {
              const downshiftOptions = buildLiveConnectOptions({ ...config, model: effectiveModel }, prompt, {
                overrideThinkingLevel: 'MINIMAL',
                forceBlockingTools: true
              });
              const downshiftResult = await runLiveSessionTurn(adapterConfig, prompt, downshiftOptions);
              svar = downshiftResult.svar;
            }

            break;
          } catch (err: any) {
            if (isQuota1011Error(err)) {
              if (eventBus && typeof eventBus.emit === 'function') {
                eventBus.emit('error', err);
              }
              const fallback = activateStickyFallback(currentModel, effectivePairPrimary, effectivePairFallback);
              if (!fallback || triedModels.has(fallback)) {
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
