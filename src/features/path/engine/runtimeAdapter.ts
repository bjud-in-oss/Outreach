import { SessionAdapter, CompiledPrompt, StepResult } from '../model/types';

export function skapaMockSessionAdapter(svarstabell: Record<string, string> = {}): SessionAdapter {
  return {
    skicka: async (prompt: CompiledPrompt) => {
      const stegIdMatch = prompt.userPrompt.match(/StegId: ([^\n]+)/);
      const stegId = stegIdMatch ? stegIdMatch[1] : '';
      
      const svar = svarstabell[stegId] || svarstabell[prompt.userPrompt] || '';
      
      return { svar };
    }
  };
}

export interface StegExekverareConfig {
  ticketId: string;
  malDoman: string;
  basUppdrag?: string;
}

export function skapaStegExekverare(adapter: SessionAdapter, domanEllerKonfig: string | StegExekverareConfig) {
  return async (stegId: string, input: Record<string, unknown>): Promise<StepResult> => {
    let systemInstruction = 'Exekverar steg.';
    if (typeof domanEllerKonfig !== 'string') {
      const parts = [`Domän: ${domanEllerKonfig.malDoman}`, `Ticket: ${domanEllerKonfig.ticketId}`];
      if (domanEllerKonfig.basUppdrag) {
        parts.push(`Uppdrag: ${domanEllerKonfig.basUppdrag}`);
      }
      systemInstruction = parts.join(' | ');
    }

    const prompt: CompiledPrompt = {
      systemInstruction,
      userPrompt: `StegId: ${stegId}\nInput: ${JSON.stringify(input)}`,
      beraknadeTokensUngefar: 50
    };

    try {
      const result = await adapter.skicka(prompt);
      if (result.svar) {
        return { success: true, data: result.svar };
      }
      return { success: false, data: 'Inget svar erhölls' };
    } catch (error) {
      return { success: false, data: error instanceof Error ? error.message : 'Okänt fel' };
    }
  };
}
