import { GoogleGenAI } from '@google/genai';
import {
  getEffectiveLiveModel,
  activateStickyFallback,
  isQuota1011Close,
  shouldResetIdleTimer,
  shouldResetReconnectAttempts,
  stripLiveControlTags,
} from './lib/liveModelPolicy.js';

export interface BidiRunnerConfig {
  ai: GoogleGenAI;
  model: string;
  systemInstruction: string;
  tools?: any[];
  executeTool?: (name: string, args: any) => string;
  thinkingLevel?: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';
}

export class BidiLiveSession {
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 6;
  private session: any = null;
  private isClosed = false;
  private isIntentionalClose = false;
  private isConnecting = false;
  private currentResolver: ((text: string) => void) | null = null;
  private currentRejecter: ((err: any) => void) | null = null;
  private accumulatedText = '';
  private pendingText: string | null = null;
  private reconnectTimer: any = null;
  private idleTimer: any = null;

  constructor(private config: BidiRunnerConfig) {}

  private async waitForSession(maxWaitMs = 15000): Promise<any> {
    if (this.session && !this.isClosed) return this.session;
    const startTime = Date.now();
    while ((!this.session || this.isClosed) && !this.isIntentionalClose && Date.now() - startTime < maxWaitMs) {
      await new Promise((r) => setTimeout(r, 25));
    }
    if (this.isIntentionalClose) throw new Error('WebSocket-sessionen stängdes av klienten.');
    if (!this.session || this.isClosed) {
      throw new Error(`Timeout: Bidi Live session blev inte tillgänglig inom ${maxWaitMs}ms.`);
    }
    return this.session;
  }

  private failPending(err: any): void {
    if (this.currentRejecter) {
      const rej = this.currentRejecter;
      this.currentResolver = null;
      this.currentRejecter = null;
      this.pendingText = null;
      rej(err);
    }
  }

  async connect(): Promise<void> {
    if (this.session && !this.isClosed) return;

    const thinkingLevel = (this.config.thinkingLevel || process.env.LIVE_THINKING_LEVEL || 'MINIMAL').toUpperCase();
    const isBackgroundReasoning = thinkingLevel === 'LOW' || thinkingLevel === 'MEDIUM' || thinkingLevel === 'HIGH';
    const modality = process.env.BIDI_MODALITY;

    for (let attempt = 0; attempt <= this.maxReconnectAttempts; attempt++) {
      const activeModel = getEffectiveLiveModel(this.config.model);
      this.isClosed = false;
      this.isIntentionalClose = false;
      this.isConnecting = true;
      process.stdout.write(`   📡 Ansluter Bidi Live WebSocket (${activeModel})...`);

      const connectConfig: any = {
        systemInstruction: { parts: [{ text: this.config.systemInstruction }] },
      };

      if (modality === 'TEXT') {
        connectConfig.responseModalities = ['TEXT'];
      } else {
        connectConfig.responseModalities = ['AUDIO'];
        connectConfig.outputAudioTranscription = {};
      }

      if (isBackgroundReasoning) {
        connectConfig.thinkingConfig = { thinkingLevel: thinkingLevel.toLowerCase() };
      }

      if (this.config.tools && this.config.tools.length > 0) {
        connectConfig.tools = [{ functionDeclarations: this.config.tools.map((t: any) => ({ ...t, behavior: isBackgroundReasoning ? 'NON_BLOCKING' : 'BLOCKING' })) }];
      }

      let resolveHandshake: (() => void) | null = null;
      let rejectHandshake: ((err: any) => void) | null = null;
      const handshakePromise = new Promise<void>((res, rej) => {
        resolveHandshake = res;
        rejectHandshake = rej;
      });
      handshakePromise.catch(() => undefined);
      const hsTimer = setTimeout(() => {
        if (rejectHandshake) {
          const rej = rejectHandshake;
          rejectHandshake = null;
          resolveHandshake = null;
          rej(new Error('Handskaknings-timeout (15000ms)'));
        }
      }, 15000);

      try {
        const sessionPromise = (this.config.ai as any).live.connect({
          model: activeModel,
          config: connectConfig,
          callbacks: {
            onopen: () => {
              if (resolveHandshake) {
                const res = resolveHandshake;
                resolveHandshake = null;
                rejectHandshake = null;
                res();
              }
            },
            onmessage: async (msg: any) => {
              if (this.isClosed) return;
              if (msg.error) {
                console.error('\n   ❌ [SERVER-FEL FRÅN GOOGLE]:', JSON.stringify(msg.error, null, 2));
                this.failPending(new Error(`Google Live API fel (${msg.error.code || 'UNKNOWN'}): ${msg.error.message}`));
                return;
              }

              let delta = '';
              if (msg.serverContent?.outputTranscription?.text) delta += msg.serverContent.outputTranscription.text;
              if (msg.serverContent?.modelTurn?.parts) {
                for (const p of msg.serverContent.modelTurn.parts) if (p.text) delta += p.text;
              }

              if (delta) { this.accumulatedText += delta; process.stdout.write(delta); }
              else if (msg.serverContent?.modelTurn?.parts?.some((p: any) => p.inlineData)) { process.stdout.write('~'); }

              if (isBackgroundReasoning) {
                clearTimeout(this.idleTimer);
              } else if (shouldResetIdleTimer(msg, delta) && stripLiveControlTags(this.accumulatedText).trim().length > 0 && this.currentResolver) {
                clearTimeout(this.idleTimer);
                this.idleTimer = setTimeout(() => {
                  if (this.currentResolver) {
                    console.log('\n   🏁 [VÄNDA SLUTFÖRD VIA STRÖMTYSTNAD]');
                    const r = this.currentResolver, o = stripLiveControlTags(this.accumulatedText).trim();
                    this.currentResolver = null; this.currentRejecter = null; this.pendingText = null; this.accumulatedText = ''; r(o);
                  }
                }, msg.serverContent?.generationComplete ? 3000 : 12000);
              }

              if (shouldResetReconnectAttempts(msg, delta)) this.reconnectAttempts = 0;

              if (msg.toolCall?.functionCalls && msg.toolCall.functionCalls.length > 0 && this.config.executeTool) {
                clearTimeout(this.idleTimer);
                const activeSession = await this.waitForSession();
                const functionResponses = msg.toolCall.functionCalls.map((call: any) => {
                  console.log(`\n   🛠️ [VERKTYG ANROPAT]: ${call.name} (id: ${call.id})`);
                  console.log(`   📦 [ARGUMENT]:`, JSON.stringify(call.args, null, 2));
                  try {
                    const output = this.config.executeTool!(call.name, call.args);
                    console.log(`   📤 [VERKTYGSRETUR]:`, output.length > 300 ? `${output.slice(0, 300)}... (${output.length} tecken)` : output);
                    return { id: call.id, name: call.name, response: { result: output } };
                  } catch (err: any) {
                    console.error(`   ❌ [VERKTYGSFEL]:`, err.message || err);
                    return { id: call.id, name: call.name, response: { error: `Verktygsfel (${call.name}): ${err.message || String(err)}` } };
                  }
                });
                await activeSession.sendToolResponse({ functionResponses });
                return;
              }

              let turnIsDone = false;
              if (isBackgroundReasoning) {
                if (msg.interactionStatus === 'IDLE' || msg.serverContent?.interactionStatus === 'IDLE') turnIsDone = true;
              } else {
                if (msg.serverContent?.turnComplete === true) turnIsDone = true;
              }

              if (turnIsDone && this.currentResolver) {
                console.log('\n   🏁 [VÄNDA SLUTFÖRD]');
                const res = this.currentResolver, text = stripLiveControlTags(this.accumulatedText).trim();
                this.currentResolver = null; this.currentRejecter = null; this.pendingText = null; this.accumulatedText = '';
                res(text);
              }
            },
            onerror: (err: any) => {
              if (this.isIntentionalClose) return;
              console.error('\n   ❌ [WS-SOCKET-FEL]:', err.message || err);
              if (rejectHandshake) {
                const rej = rejectHandshake;
                rejectHandshake = null;
                resolveHandshake = null;
                rej(err);
                return;
              }
              this.failPending(err);
            },
            onclose: (event: any) => {
              const code = event?.code || 'NORMAL';
              const reason = event?.reason || 'Ingen orsak';
              this.session = null; this.isClosed = true;

              if (this.isIntentionalClose) return;

              if (rejectHandshake) {
                const rej = rejectHandshake;
                rejectHandshake = null;
                resolveHandshake = null;
                rej(new Error(`WebSocket stängdes under handskakning (kod: ${code}, orsak: ${reason})`));
                return;
              }

              if (this.isConnecting || this.reconnectTimer) return;
              if (isQuota1011Close(code, reason)) {
                const fb = activateStickyFallback(activeModel);
                if (fb) {
                  this.config.model = fb; this.reconnectAttempts = 0;
                  console.warn(`\n⚠️ [1011/KVOFEL]: Växlar direkt till reservmodell ${fb}...`);
                  this.reconnectTimer = setTimeout(async () => {
                    try {
                      await this.connect();
                      if (this.pendingText && this.session && !this.isClosed) {
                        console.log('   🔄 Skickar om väntande text efter reservmodellanslutning...');
                        await this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: this.pendingText }] }], turnComplete: true });
                      }
                    } catch (e: any) { this.failPending(e); }
                  }, 300);
                  return;
                } else {
                  console.error('\n   ❌ [KVOVEL/UTTÖMD]: Alla modeller uttömda. Avbryter omedelbart.');
                  this.failPending(new Error(`Avbröt på grund av kvotfel/1011 (kod: ${code}, orsak: ${reason})`));
                  return;
                }
              }

              if (!this.currentResolver && !this.pendingText) return;

              if ((code === 1006 || code === 503) && this.reconnectAttempts < this.maxReconnectAttempts) {
                this.reconnectAttempts++;
                const delay = (this.reconnectAttempts === this.maxReconnectAttempts ? 60000 : Math.pow(2, this.reconnectAttempts) * 1000) + Math.floor(Math.random() * 1000);
                console.warn(`\n⚠️ [${code} AVBROTT]: Återansluter automatiskt (försök ${this.reconnectAttempts}/${this.maxReconnectAttempts}) om ${delay}ms...`);
                this.reconnectTimer = setTimeout(async () => {
                  try {
                    await this.connect();
                    if (this.pendingText && this.session && !this.isClosed) {
                      console.log('   🔄 Skickar om väntande text efter återanslutning...');
                      await this.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: this.pendingText }] }], turnComplete: true });
                    }
                  } catch (e: any) { this.failPending(e); }
                }, delay);
                return;
              }

              this.failPending(new Error(`WebSocket stängdes av servern (kod: ${code}, orsak: ${reason})`));
            },
          },
        });

        const session = await sessionPromise;
        await handshakePromise;
        clearTimeout(hsTimer);
        this.isConnecting = false;

        if (this.isClosed) throw new Error('WebSocket stängdes omedelbart efter handskakning.');

        this.session = session;
        console.log(' Uppkopplad!');
        return;
      } catch (err: any) {
        clearTimeout(hsTimer);
        if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
        this.isConnecting = false; this.session = null; this.isClosed = true;

        if (isQuota1011Close(err?.code ?? err, err?.message)) {
          const fb = activateStickyFallback(activeModel);
          if (fb) {
            this.config.model = fb; this.reconnectAttempts = 0;
            console.warn(`\n⚠️ [HANDSKAKNING 1011/KVOFEL]: Växlar direkt till reservmodell ${fb}...`);
            continue;
          } else {
            console.error('\n   ❌ [KVOVEL/UTTÖMD]: Alla modeller uttömda under handskakning.');
            throw new Error(`Avbröt på grund av kvotfel/1011 under handskakning: ${err?.message || err}`);
          }
        }

        if (attempt < this.maxReconnectAttempts && !this.isIntentionalClose) {
          const delay = Math.pow(2, attempt + 1) * 1000 + Math.floor(Math.random() * 1000);
          console.warn(`\n⚠️ [HANDSKAKNING AVBRÖTS]: ${err?.message || err}. Försöker igen (${attempt + 1}/${this.maxReconnectAttempts}) om ${delay}ms...`);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw err;
      }
    }
  }

  async send(text: string, timeoutMs = 300000): Promise<string> {
    this.pendingText = text; this.accumulatedText = '';
    if (!this.session || this.isClosed) await this.connect();

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.currentResolver = null; this.currentRejecter = null; this.pendingText = null;
        reject(new Error(`Bidi Live timeout efter ${timeoutMs}ms`));
      }, timeoutMs);

      this.currentResolver = (val: string) => { clearTimeout(timer); clearTimeout(this.idleTimer); this.pendingText = null; resolve(val); };
      this.currentRejecter = (err: any) => { clearTimeout(timer); clearTimeout(this.idleTimer); this.pendingText = null; reject(err); };

      console.log('   📤 Skickar uppdrag till modellen...');
      this.reconnectAttempts = 0;
      this.waitForSession()
        .then((activeSession) => {
          activeSession.sendClientContent({ turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true });
        })
        .catch((err: any) => { this.failPending(err); });
    });
  }

  close(): void {
    this.isIntentionalClose = true;
    clearTimeout(this.idleTimer);
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    this.pendingText = null;

    if (this.session?.close) {
      try { this.session.close(); } catch (err) { void err; }
    }
    this.session = null; this.isClosed = true;
  }
}
