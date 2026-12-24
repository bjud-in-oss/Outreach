import { extractTextFromServerContent } from './bidiLiveSessionHelper';

export async function runLiveSessionTurn(
  config: any,
  prompt: any,
  liveConnectOptions: any,
  onMessageReceived?: (msg: any) => Promise<void>
): Promise<{ svar: string; toolCallCount: number }> {
  const apiKey = config.apiKey;
  if (!apiKey) {
    throw new Error('API-nyckel saknas för Gemini Live SDK');
  }

  const SdkClass = config.sdkConstructor;
  const ai = new SdkClass({ apiKey, httpOptions: { apiVersion: 'v1beta' } });

  const content = prompt.userPrompt || prompt.renderedContent || '';
  const liveConfig: Record<string, unknown> = liveConnectOptions.config || {};
  const model = liveConnectOptions.model;

  let svar = '';
  let toolCallCount = 0;
  let session: any = null;
  let settled = false;

  await new Promise<void>((resolvePromise, rejectPromise) => {
    const callbacks = {
      onmessage: async (msg: any) => {
        if (settled) return;
        if (!msg) return;

        if (onMessageReceived) {
          await onMessageReceived(msg);
        }

        if (msg.toolCall && msg.toolCall.functionCalls && config.executeTool) {
          const functionResponses: any[] = [];
          for (const call of msg.toolCall.functionCalls) {
            try {
              if (config.hasControlTokenInToolCall && config.hasControlTokenInToolCall(call)) {
                functionResponses.push({
                  id: call.id,
                  name: call.name,
                  response: { error: 'Otillåten kontrolltagg i verktygsanrop' }
                });
              } else {
                const res = await config.executeTool(call.name, call.args);
                functionResponses.push({
                  id: call.id,
                  name: call.name,
                  response: res
                });
                toolCallCount++;
              }
            } catch (err: any) {
              functionResponses.push({
                id: call.id,
                name: call.name,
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

        const liveConfigThinking = liveConfig.thinkingConfig;
        const serverContent = msg.serverContent;
        if (Boolean(liveConfigThinking)) {
          if (serverContent && serverContent.interactionStatus === 'IDLE') {
            settled = true;
            resolvePromise();
          }
        } else {
          if (serverContent && (serverContent.turnComplete === true || serverContent.interactionStatus === 'IDLE')) {
            settled = true;
            resolvePromise();
          }
        }
      },
      onerror: async (err: any) => {
        if (settled) return;
        settled = true;
        if (session && typeof session.close === 'function') {
          try {
            await session.close();
          } catch (closeError) {
            console.error('Failed to close session cleanly on error:', closeError);
          }
        }
        rejectPromise(err);
      },
      onclose: async (ev: any) => {
        if (settled) return;
        settled = true;
        if (session && typeof session.close === 'function') {
          try {
            await session.close();
          } catch (closeError) {
            console.error('Failed to close session cleanly on close:', closeError);
          }
        }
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

      try {
        if (typeof session.receiveStream === 'function') {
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
          return;
        }

        if (typeof session.sendClientContent === 'function') {
          await session.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: content }] }],
            turnComplete: true
          });
        }
      } catch (err) {
        if (!settled) {
          settled = true;
          rejectPromise(err);
        }
      } finally {
        if (session && typeof session.close === 'function') {
          try {
            await session.close();
          } catch (closeError) {
            console.error('Failed to close session cleanly:', closeError);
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

  return { svar, toolCallCount };
}
