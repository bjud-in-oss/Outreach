import { PathContext, Port, PortResult, BesiktningsportOptions } from '../model/types';
import { BesiktningsportOptionsSchema } from '../contracts/pathSchema';

export function skapaBesiktningsport(options: BesiktningsportOptions): Port {
  BesiktningsportOptionsSchema.parse(options);

  return async (kontext: PathContext): Promise<PortResult> => {
    const resultat = await options.inspekterare(kontext);
    
    if (resultat.godkand) {
      return { oppnad: true };
    }
    
    return { 
      oppnad: false, 
      orsak: "Besiktning underkänd: " + (resultat.felmeddelande || "Okänt fel"), 
      omvandelseKrav: "ÅTGÄRDA_BESIKTNING" 
    };
  };
}
