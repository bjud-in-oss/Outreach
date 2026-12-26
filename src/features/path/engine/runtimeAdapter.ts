import { SessionAdapter, CompiledPrompt, StepResult, PromptCompileInput, PathPhase } from '../model/types';
import { kompileraPrompt } from './promptCompiler';
import { bestamFasForSteg } from './pathRunner';

export function skapaMockSessionAdapter(svarstabell: Record<string, string> = {}): SessionAdapter {
  return {
    skicka: async (prompt: CompiledPrompt) => {
      if (!prompt) {
        return { svar: '' };
      }
      const up = prompt.userPrompt || '';
      const stegIdMatch = up.match(/StegId: ([^\n]+)/);
      const stegId = stegIdMatch ? stegIdMatch[1] : '';
      
      const svar = svarstabell[stegId] || svarstabell[up] || '';
      
      return { svar };
    }
  };
}

export interface StegExekverareConfig {
  ticketId: string;
  malDoman: string;
  basUppdrag?: string;
  kontextMinne?: PromptCompileInput['kontextMinne'];
}

export function skapaStegExekverare(adapter: SessionAdapter, domanEllerKonfig: string | StegExekverareConfig) {
  return async (stegId: string, input: Record<string, unknown>): Promise<StepResult> => {
    let malDoman = '';
    let ticketId = 'default-ticket';
    let basUppdrag: string | undefined = undefined;
    let kontextMinne: PromptCompileInput['kontextMinne'] = undefined;

    if (typeof domanEllerKonfig === 'string') {
      malDoman = domanEllerKonfig;
      ticketId = 'default-ticket';
      if (Array.isArray(input.kontextMinne)) {
        kontextMinne = input.kontextMinne as PromptCompileInput['kontextMinne'];
      }
    } else {
      malDoman = domanEllerKonfig.malDoman;
      ticketId = domanEllerKonfig.ticketId;
      basUppdrag = domanEllerKonfig.basUppdrag;
      kontextMinne = domanEllerKonfig.kontextMinne;
    }

    const validPhases = ['avsikt', 'provning', 'konstruktion', 'besiktning'];
    const arGiltigFas = typeof input.aktuellFas === 'string' && validPhases.includes(input.aktuellFas);
    const fas: PathPhase = arGiltigFas ? (input.aktuellFas as PathPhase) : bestamFasForSteg(stegId);

    const uppdrag = basUppdrag || stegId;

    const kompilerad = kompileraPrompt({
      fas,
      stegId,
      ticketId,
      malDoman,
      uppdrag,
      kontextMinne,
    });

    let finalSystemInstruction = `${kompilerad.systemInstruction} | Domän: ${malDoman} | Ticket: ${ticketId}`;
    if (basUppdrag) {
      finalSystemInstruction += ` | Uppdrag: ${basUppdrag}`;
    }

    const prompt: CompiledPrompt = {
      systemInstruction: finalSystemInstruction,
      userPrompt: `StegId: ${stegId}\nInput: ${JSON.stringify(input)}`,
      thinkingLevel: kompilerad.thinkingLevel,
      beraknadeTokensUngefar: kompilerad.beraknadeTokensUngefar,
    };

    try {
      const result = await adapter.skicka(prompt);
      const data = result?.svar;
      if (data && data.trim().length > 0) {
        const returnVal: StepResult = { success: true, data };
        if (result.tokensAnvanda !== undefined) {
          returnVal.tokensUsed = result.tokensAnvanda;
        }
        return returnVal;
      }
      return { success: false, data: 'Inget svar erhölls' };
    } catch (error) {
      const felMeddelande = error instanceof Error ? error.message : String(error);
      return { success: false, data: felMeddelande };
    }
  };
}
