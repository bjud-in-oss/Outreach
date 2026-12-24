import { BidiLiveAdapterConfig, SessionAdapter } from '../model/types';
import { CompiledPrompt } from '../contracts/pathSchema';
import { GoogleGenAI } from '@google/genai';
import { buildLiveConnectOptions } from './bidiLiveSessionHelper';

export { buildLiveConnectOptions } from './bidiLiveSessionHelper';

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
          if (typeof client.connect === 'function') await client.connect();
          const instruction = prompt.systemPrompt || prompt.systemInstruction || prompt.instructions || '';
          const content = prompt.userPrompt || prompt.renderedContent || '';
          if (typeof client.send === 'function') await client.send({ instruction, content });
          else if (typeof client.sendPrompt === 'function') await client.sendPrompt({ instruction, content });

          const streamSource = client.stream ? client.stream : (typeof client.receiveStream === 'function' ? client.receiveStream() : null);
          if (streamSource) {
            for await (const chunk of streamSource) {
              if (chunk.text) svar += chunk.text;
              if (chunk.usage) tokensAnvanda += chunk.usage;
            }
          }
        } catch (err) {
          if (eventBus && typeof eventBus.emit === 'function') eventBus.emit('error', err);
          throw err;
        } finally {
          if (typeof client.close === 'function') await client.close();
        }
      } else {
        const apiKey = config.apiKey;
        if (!apiKey) throw new Error('API-nyckel saknas för Gemini Live SDK');

        const SdkClass = config.sdkConstructor || GoogleGenAI;
        const ai = new SdkClass({ apiKey, apiVersion: 'v1beta', httpOptions: { apiVersion: 'v1beta' } } as any);
        
        const content = prompt.userPrompt || prompt.renderedContent || prompt.instructions || '';
        const maxAttempts = (config.maxReconnectAttempts !== undefined ? config.maxReconnectAttempts : 5) + 1;
        let attempts = 0;
        let currentThinkingLevel = config.thinkingLevel || 'MINIMAL';

        while (attempts < maxAttempts) {
          attempts++;
          let session: any;

          try {
            let sessionTurnComplete = false;
            let sessionInteractionStatus: string | undefined = undefined;
            const sessionFunctionCalls: any[] = [];
            let sessionError: unknown = null;
            let isSessionSettled = false;
            let resolveSessionDone: (value: void | PromiseLike<void>) => void;
            let rejectSessionDone: (reason?: any) => void;
            const sessionDonePromise = new Promise<void>((resolve, reject) => {
              resolveSessionDone = resolve;
              rejectSessionDone = reject;
            }).catch(() => {});

            const connectOpts = buildLiveConnectOptions(config, prompt, {
              overrideThinkingLevel: currentThinkingLevel,
              forceBlockingTools: currentThinkingLevel === 'MINIMAL',
            });

            const checkCompletion = () => {
              if (currentThinkingLevel === 'HIGH') {
                if (sessionTurnComplete && sessionInteractionStatus === 'IDLE' && !isSessionSettled) {
                  isSessionSettled = true;
                  resolveSessionDone();
                }
              } else if (sessionTurnComplete && !isSessionSettled) {
                isSessionSettled = true;
                resolveSessionDone();
              }
            };

            const handleIncomingMessage = (msg: any) => {
              if (msg?.toolCall?.functionCalls?.length > 0) {
                sessionFunctionCalls.push(...msg.toolCall.functionCalls);
              }
              const sc = msg?.serverContent;
              if (sc) {
                if (sc.modelTurn?.parts) {
                  for (const part of sc.modelTurn.parts) if (part?.text) svar += part.text;
                }
                if (sc.outputTranscription?.text) svar += sc.outputTranscription.text;
                if (sc.turnComplete) sessionTurnComplete = true;
                if (sc.interactionStatus) sessionInteractionStatus = sc.interactionStatus;
              }
              checkCompletion();
            };

            session = await ai.live.connect({
              ...connectOpts,
              callbacks: {
                onmessage: (msg: any) => {
                  if (!(session && typeof session.receiveStream === 'function')) {
                    handleIncomingMessage(msg);
                  }
                },
                onerror: (err: any) => {
                  if (!isSessionSettled) {
                    isSessionSettled = true;
                    sessionError = err;
                    rejectSessionDone(err);
                  }
                },
                onclose: () => {
                  if (!isSessionSettled) {
                    isSessionSettled = true;
                    resolveSessionDone();
                  }
                }
              },
            });

            await session.sendClientContent({
              turns: [{ role: 'user', parts: [{ text: content }] }],
              turnComplete: true
            });

            if (typeof session.receiveStream === 'function') {
              try {
                for await (const message of session.receiveStream()) {
                  handleIncomingMessage(message);
                  if (isSessionSettled) break;
                }
              } catch (err) {
                if (!isSessionSettled) {
                  isSessionSettled = true;
                  rejectSessionDone(err);
                }
                throw err;
              }
            } else {
              await sessionDonePromise;
            }

            if (sessionError) throw sessionError;

            const isToolHeavy = Boolean(config.executeTool);
            if (currentThinkingLevel === 'HIGH' && isToolHeavy && sessionFunctionCalls.length === 0) {
              if (session) {
                await session.close();
                session = undefined;
              }
              currentThinkingLevel = 'MINIMAL';
              continue;
            }

            if (currentThinkingLevel === 'MINIMAL' && isToolHeavy && sessionFunctionCalls.length > 0 && config.executeTool) {
              const functionResponses: any[] = [];
              for (const fc of sessionFunctionCalls) {
                try {
                  const res = await config.executeTool(fc.name, fc.args);
                  functionResponses.push({ id: fc.id, name: fc.name, response: res });
                } catch (err: any) {
                  functionResponses.push({ id: fc.id, name: fc.name, response: { error: err.message || String(err) } });
                }
              }
              if (session && typeof session.sendToolResponse === 'function') {
                await session.sendToolResponse({ functionResponses });
              }
            }

            break;
          } catch (err) {
            if (attempts >= maxAttempts || !isTransientLiveError(err)) {
              if (eventBus && typeof eventBus.emit === 'function') eventBus.emit('error', err);
              throw err;
            }
            const delay = computeBackoffDelayMs(attempts - 1, config.baseBackoffMs, config.maxJitterMs);
            await new Promise(resolve => setTimeout(resolve, delay));
          } finally {
            if (session) {
              try {
                await session.close();
              } catch (closeErr) {
                if (eventBus && typeof eventBus.emit === 'function') eventBus.emit('error', closeErr);
              }
            }
          }
        }
      }

      return { svar, tokensAnvanda };
    },
  };
}
