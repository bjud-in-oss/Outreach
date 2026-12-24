import { BidiLiveAdapterConfig, SessionAdapter } from '../model/types';
import { CompiledPrompt } from '../contracts/pathSchema';
import { GoogleGenAI } from '@google/genai';
import { buildLiveConnectOptions, extractTextFromServerContent } from './bidiLiveSessionHelper';

export function computeBackoffDelayMs(attempt: number, baseBackoffMs = 1000, maxJitterMs = 1000): number {
  return Math.pow(2, attempt + 1) * baseBackoffMs + (maxJitterMs > 0 ? Math.floor(Math.random() * maxJitterMs) : 0);
}

export function isTransientLiveError(err: unknown): boolean {
  if (!err) return false;
  const errStr = String(err);
  const code = (err as any).code;
  if (code && [1011, 1006, 503].includes(Number(code))) return true;
  return /\b(1011|1006|503)\b|handskakning|handshake|ECONNRESET|ETIMEDOUT/i.test(errStr);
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
        const ai = new SdkClass({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
        
        const content = prompt.userPrompt || prompt.renderedContent || '';
        const maxRetries = config.maxReconnectAttempts !== undefined ? config.maxReconnectAttempts : 5;
        const maxAttempts = maxRetries + 1;
        let attempts = 0;

        const liveConnectOptions = buildLiveConnectOptions(config, prompt);
        const liveConfig: Record<string, unknown> = liveConnectOptions.config || {};
        const model = liveConnectOptions.model;

        while (attempts < maxAttempts) {
          attempts++;
          let session: any = null;
          let settled = false;

          try {
            await new Promise<void>((resolvePromise, rejectPromise) => {
              const callbacks = {
                onmessage: async (msg: any) => {
                  if (settled) return;
                  if (!msg) return;

                  if (msg.toolCall && msg.toolCall.functionCalls && config.executeTool) {
                    const functionResponses: any[] = [];
                    for (const call of msg.toolCall.functionCalls) {
                      try {
                        const res = await config.executeTool(call.name, call.args);
                        functionResponses.push({
                          id: call.id,
                          response: res
                        });
                      } catch (err: any) {
                        functionResponses.push({
                          id: call.id,
                          response: { error: err.message || String(err) }
                        });
                      }
                    }
                    if (session && typeof session.sendToolResponse === 'function') {
                      await session.sendToolResponse({ functionResponses });
                    }
                  }

                  const textSegment = extractTextFromServerContent(msg.serverContent);
                  if (textSegment) {
                    svar += textSegment;
                  }

                  const serverContent = msg.serverContent;
                  if (config.thinkingLevel && config.thinkingLevel !== 'MINIMAL') {
                    if (serverContent && serverContent.interactionStatus === 'IDLE') {
                      settled = true;
                      resolvePromise();
                    }
                  } else {
                    if (serverContent && serverContent.turnComplete === true) {
                      settled = true;
                      resolvePromise();
                    }
                  }
                },
                onerror: (err: any) => {
                  if (settled) return;
                  settled = true;
                  rejectPromise(err);
                },
                onclose: (ev: any) => {
                  if (settled) return;
                  settled = true;
                  if (ev?.code === 1000) {
                    resolvePromise();
                  } else {
                    const closeErr = new Error(`Connection closed with code: ${ev?.code || 'unknown'}`);
                    (closeErr as any).code = ev?.code;
                    rejectPromise(closeErr);
                  }
                }
              };

              ai.live.connect({
                model,
                config: liveConfig,
                callbacks
              }).then(async (createdSession: any) => {
                session = createdSession;
                if (!session) return;

                if (typeof session.receiveStream === 'function') {
                  try {
                    if (typeof session.sendClientContent === 'function') {
                      await session.sendClientContent({
                        turns: [{ role: 'user', parts: [{ text: content }] }],
                        turnComplete: true
                      });
                    }
                    for await (const chunk of session.receiveStream()) {
                      if (callbacks && callbacks.onmessage) {
                        await callbacks.onmessage(chunk);
                      }
                      if (settled) break;
                    }
                    if (!settled) {
                      settled = true;
                      resolvePromise();
                    }
                  } catch (err) {
                    if (!settled) {
                      settled = true;
                      rejectPromise(err);
                    }
                  }
                  return;
                }

                if (typeof session.sendClientContent === 'function') {
                  try {
                    await session.sendClientContent({
                      turns: [{ role: 'user', parts: [{ text: content }] }],
                      turnComplete: true
                    });
                    if (!settled) {
                      settled = true;
                      resolvePromise();
                    }
                  } catch (err) {
                    if (!settled) {
                      settled = true;
                      rejectPromise(err);
                    }
                  }
                }
              }).catch((err: any) => {
                if (!settled) {
                  settled = true;
                  rejectPromise(err);
                }
              });
            });
            break;
          } catch (err) {
            if (attempts >= maxAttempts || !isTransientLiveError(err)) {
              if (eventBus && typeof eventBus.emit === 'function') {
                eventBus.emit('error', err);
              }
              throw err;
            }
            const delay = computeBackoffDelayMs(attempts - 1, config.baseBackoffMs, config.maxJitterMs);
            await new Promise(r => setTimeout(r, delay));
          } finally {
            if (session && typeof session.close === 'function') {
              try {
                await session.close();
              } catch (closeError) {
                console.error('Failed to close session cleanly:', closeError);
              }
            }
          }
        }
      }

      return { svar, tokensAnvanda };
    },
  };
}
