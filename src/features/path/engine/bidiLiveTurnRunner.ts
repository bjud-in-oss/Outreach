import { extractTextFromServerContent } from './bidiLiveSessionHelper';
import { shouldResetIdleTimer } from './bidiLiveModelPolicy';

export async function runLiveSessionTurn(
  config: any, prompt: any, liveConnectOptions: any, onMessageReceived?: (msg: any) => Promise<void>
): Promise<{ svar: string; toolCallCount: number }> {
  if (!config.apiKey) throw new Error('API-nyckel saknas för Gemini Live SDK');
  let ai: any;
  try {
    ai = new config.sdkConstructor({ apiKey: config.apiKey, httpOptions: { apiVersion: 'v1beta' } });
  } catch {
    if (config.sdkConstructor && typeof config.sdkConstructor === 'object' && config.sdkConstructor.live) {
      class WrappedAi {
        public live = config.sdkConstructor.live;
        constructor(_opts: any) {}
      }
      ai = new WrappedAi({ apiKey: config.apiKey, httpOptions: { apiVersion: 'v1beta' } });
    } else {
      throw new Error('config.sdkConstructor is not a constructor and not a valid AI instance');
    }
  }

  const content = prompt.userPrompt || prompt.renderedContent || '';
  const liveConfig = liveConnectOptions.config || {};
  const model = liveConnectOptions.model;

  let svar = '', toolCallCount = 0, session: any = null, settled = false;
  let resolveTurnPromise: (() => void) | null = null;
  const handshakeMs = config.handshakeTimeoutMs || 0;
  const idleMs = config.idleTimeoutMs !== undefined ? config.idleTimeoutMs : 12000;
  const genIdleMs = config.generationCompleteIdleMs !== undefined ? config.generationCompleteIdleMs : 3000;
  const isThinkingActive = Boolean(liveConfig.thinkingConfig);

  let handshakeResolved = false, handshakeRejectReason: any = null;
  let handshakeTimer: any = null, idleTimer: any = null;

  const clearAllTimers = () => {
    if (handshakeTimer) { clearTimeout(handshakeTimer); handshakeTimer = null; }
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
  };

  const terminateTurn = () => {
    if (settled) return;
    settled = true;
    clearAllTimers();
    if (resolveTurnPromise) {
      resolveTurnPromise();
      resolveTurnPromise = null;
    }
  };

  const scheduleIdleCheck = (delayOverride?: number) => {
    if (isThinkingActive) {
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
      return;
    }
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!settled && svar.trim().length > 0) {
        terminateTurn();
      }
    }, delayOverride !== undefined ? delayOverride : idleMs);
  };

  try {
    await new Promise<void>((resolvePromise, rejectPromise) => {
      resolveTurnPromise = resolvePromise;

      const triggerReject = (err: any) => {
        clearAllTimers();
        if (handshakeMs > 0 && !handshakeResolved && !handshakeRejectReason) handshakeRejectReason = err;
        if (!settled) {
          settled = true;
          if (resolveTurnPromise) { resolveTurnPromise = null; }
          rejectPromise(err);
        }
      };

      if (handshakeMs > 0) {
        handshakeTimer = setTimeout(() => {
          if (!handshakeResolved && !settled) triggerReject(new Error(`Handskaknings-timeout efter ${handshakeMs} ms`));
        }, handshakeMs);
      }

      const callbacks = {
        onopen: async () => {
          if (handshakeMs > 0) {
            if (handshakeTimer) { clearTimeout(handshakeTimer); handshakeTimer = null; }
            handshakeResolved = true;
            if (handshakeRejectReason) { triggerReject(handshakeRejectReason); return; }
          }
        },
        onmessage: async (msg: any) => {
          if (settled || !msg) return;

          const textSegment = extractTextFromServerContent(msg.serverContent);
          if (textSegment) svar += textSegment;
          if (onMessageReceived) await onMessageReceived(msg);

          if (msg.toolCall?.functionCalls && config.executeTool) {
            if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
            const functionResponses: any[] = [];
            for (const call of msg.toolCall.functionCalls) {
              try {
                if (config.hasControlTokenInToolCall?.(call)) {
                  functionResponses.push({ id: call.id, name: call.name, response: { error: 'Otillåten kontrolltagg i verktygsanrop' } });
                } else {
                  functionResponses.push({ id: call.id, name: call.name, response: await config.executeTool(call.name, call.args) });
                  toolCallCount++;
                }
              } catch (err: any) {
                functionResponses.push({ id: call.id, name: call.name, response: { error: err.message || String(err) } });
              }
            }
            if (typeof session?.sendToolResponse === 'function') await session.sendToolResponse({ functionResponses });
          }

          if (settled) return;

          const isTopIdle = msg.interactionStatus === 'IDLE';
          const isServerIdle = msg.serverContent?.interactionStatus === 'IDLE';

          let shouldTerminateNow = false;
          if (isThinkingActive) {
            if (isTopIdle || isServerIdle) {
              shouldTerminateNow = true;
            }
          } else {
            const isTurnComplete = Boolean(msg.serverContent?.turnComplete);
            if (isTopIdle || isServerIdle || isTurnComplete) {
              shouldTerminateNow = true;
            }
          }

          if (shouldTerminateNow) {
            terminateTurn();
            return;
          }

          if (shouldResetIdleTimer(msg, textSegment) && svar.trim().length > 0) {
            scheduleIdleCheck(msg.serverContent?.generationComplete === true ? genIdleMs : idleMs);
          }
        },
        onerror: async (err: any) => {
          if (settled) return;
          if (handshakeMs > 0 && !handshakeResolved) { handshakeRejectReason = err; return; }
          triggerReject(err);
        },
        onclose: async (ev: any) => {
          if (settled) return;
          if (handshakeMs > 0 && !handshakeResolved) {
            const closeErr = new Error(`Connection closed with code: ${ev?.code || 'unknown'} during handshake`);
            (closeErr as any).code = ev?.code;
            handshakeRejectReason = closeErr; return;
          }
          if (ev?.code === 1000) { terminateTurn(); }
          else {
            const closeErr = new Error(`Connection closed with code: ${ev?.code || 'unknown'}`);
            (closeErr as any).code = ev?.code; triggerReject(closeErr);
          }
        }
      };

      ai.live.connect({ model, config: liveConfig, callbacks }).then(async (createdSession: any) => {
        session = createdSession;
        if (!session) return;
        try {
          if (handshakeMs > 0) {
            const start = Date.now();
            while (!handshakeResolved && !handshakeRejectReason && !settled) {
              if (Date.now() - start > handshakeMs) {
                triggerReject(new Error(`Handskaknings-timeout efter ${handshakeMs} ms vid sändning`)); return;
              }
              await new Promise(r => setTimeout(r, 10));
            }
            if (handshakeRejectReason) { triggerReject(handshakeRejectReason); return; }
          }
          if (typeof session.sendClientContent === 'function') {
            await session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: content }] }], turnComplete: true });
          }
          if (typeof session.receiveStream === 'function') {
            for await (const chunk of session.receiveStream()) {
              if (callbacks.onmessage) await callbacks.onmessage(chunk);
              if (settled) break;
            }
            if (!settled) {
              terminateTurn();
            }
          }
        } catch (err) { triggerReject(err); }
      }).catch((err: any) => triggerReject(err));
    }).finally(() => clearAllTimers());
  } finally {
    if (typeof session?.close === 'function') {
      try { await session.close(); } catch (e) { console.error('Failed to close session cleanly:', e); }
    }
  }
  return { svar, toolCallCount };
}
