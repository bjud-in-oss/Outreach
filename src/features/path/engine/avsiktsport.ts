import { Port, AvsiktsportOptions } from '../model/types';
import { AvsiktsportOptionsSchema } from '../contracts/pathSchema';
import { parseRequiredFiles, checkPrerequisites } from './ticketParser';

export function skapaAvsiktsport(options: AvsiktsportOptions): Port {
  AvsiktsportOptionsSchema.parse(options);

  return async (kontext) => {
    if (options.biljettText && !options.isMaint) {
      const parsed = parseRequiredFiles(options.biljettText);
      const hasTestFile = parsed.files.some(f => 
        f.includes('__tests__/') || /\.(?:test|spec)\.(?:ts|tsx|js|jsx)$/i.test(f)
      );
      if (hasTestFile) {
        return {
          oppnad: false,
          orsak: 'Otillåtna testfiler deklarerade i icke-MAINT biljett',
          omvandelseKrav: 'KORRIGERA_BILJETT'
        };
      }
    }

    if (options.biljettText && options.ticketsIndexText !== undefined) {
      const { satisfied, missing } = checkPrerequisites(options.biljettText, options.ticketsIndexText);
      if (!satisfied) {
        return {
          oppnad: false,
          orsak: `Saknade verifierade förutsättningar: ${missing.join(', ')}`,
          omvandelseKrav: 'KORRIGERA_BILJETT'
        };
      }
    }

    const fraga = options.exempel 
      ? `${options.beskrivning} (Exempel: ${options.exempel})` 
      : options.beskrivning;
      
    const raaSvar = await options.prompter(fraga);
    const rentSvar = (raaSvar || '').trim().toLowerCase();

    if (rentSvar === '') {
      return { 
        oppnad: false, 
        orsak: 'Tomt svar (Enter) godkänner aldrig avsiktsporten — ange aktivt godkännande (ja/kör/ok) eller avbryt.', 
        omvandelseKrav: 'SAMRÅD' 
      };
    }

    if (['y', 'ja', 'kör', 'ok'].includes(rentSvar)) {
      return { oppnad: true };
    }

    if (['n', 'nej', 'stopp', 'avbryt'].includes(rentSvar)) {
      return { 
        oppnad: false, 
        orsak: 'Människan avvisade intentionen vid Avsiktsporten', 
        omvandelseKrav: 'AVBRYT' 
      };
    }

    return { 
      oppnad: false, 
      orsak: `Människan begärde förtydligande: "${(raaSvar || '').trim()}"`, 
      omvandelseKrav: 'SAMRÅD' 
    };
  };
}