import { Port, PathContext, PathRecipe, PortResult, PathPhase } from "../model/types";

export class PortNekadError extends Error {
  constructor(public orsak?: any, public omvandelseKrav?: string) {
    const meddelande = typeof orsak === "string" ? orsak : (orsak?.orsak || "Ingen orsak angavs");
    super(`Port nekad: ${meddelande}`);
    this.name = "PortNekadError";
    if (typeof orsak === "object" && orsak !== null) {
      this.omvandelseKrav = orsak.omvandelseKrav || omvandelseKrav;
    }
  }
}

export async function knackaPaPorten(port: any, kontext: PathContext): Promise<PortResult> {
  const exekverbar = typeof port === "function" ? port : (port?.oppna || port?.port || port?.run);
  if (typeof exekverbar !== "function") {
    throw new PortNekadError("Objektet saknar körbar portfunktion", "OGILTIG_PORT");
  }
  const resultat: PortResult = await exekverbar(kontext || {});
  if (!resultat || !resultat.oppnad) {
    throw new PortNekadError(resultat?.orsak || "Porten förblev stängd", resultat?.omvandelseKrav);
  }
  return resultat;
}

export async function exekveraRecept(
  recipe: PathRecipe, 
  kontext: PathContext = {},
  options: { 
    maxOmvandelseForsok?: number; 
    onOmvandelse?: (fel: any, kontext: PathContext, forsok: number) => void | Promise<void>;
  } = {}
): Promise<{ success: boolean; sucess: boolean; slutfold: boolean }> {
  const maxForsok = options.maxOmvandelseForsok ?? 1;
  const nodLista = (recipe as any)?.nodes || (recipe as any)?.noder || (recipe as any)?.steg || [];
  
  for (const node of nodLista) {
    const nodFas = bestamFasForSteg(node.id);
    const berikadKontext: PathContext = {
      ...kontext,
      aktuellFas: nodFas
    };

    let forsok = 0;
    let stegKlart = false;

    while (!stegKlart) {
      try {
        const rawType = (node.type || "").toUpperCase();
        if (rawType === "STEP" || (!rawType && (node.execute || node.run || node.exekvera))) {
          const exec = node.execute || node.run || node.exekvera;
          if (typeof exec === "function") {
            const result = await exec(berikadKontext);
            if (!result || (!result.success && result.status !== 'success')) {
              throw new Error(`Steg misslyckades: ${node.name || node.id || "Okänt steg"}`);
            }
          }
        } else if (rawType === "PORT" || (!rawType && node.port)) {
          const portFn = node.port || node.run || node.oppna;
          if (portFn) {
            await knackaPaPorten(portFn, berikadKontext);
          }
        } else if (typeof node === "function") {
          await knackaPaPorten(node, berikadKontext);
        }
        stegKlart = true;
      } catch (err: any) {
        forsok++;
        if (options.onOmvandelse) {
          await options.onOmvandelse(err, berikadKontext, forsok);
        }

        const isTerminal = err instanceof PortNekadError && (err.omvandelseKrav === 'AVBRYT' || err.omvandelseKrav === 'OGILTIG_PORT');
        if (isTerminal || forsok >= maxForsok) {
          throw err;
        }
      }
    }
  }
  return { success: true, sucess: true, slutfold: true };
}

export function bestamFasForSteg(stegId: string): PathPhase {
  const norm = (stegId || '').toLowerCase();
  
  if (norm.startsWith('p4') || norm.startsWith('step-fas3') || norm.includes('besiktning')) {
    return 'besiktning';
  }
  if (norm.startsWith('p3') || norm.startsWith('step-fas2') || norm.includes('konstruktion')) {
    return 'konstruktion';
  }
  if (norm.startsWith('p2') || norm.startsWith('step-1b') || norm.startsWith('step-2') || norm.startsWith('step-3') || norm.includes('provning')) {
    return 'provning';
  }
  return 'avsikt';
}
