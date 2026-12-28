import { OrchestratorConfig } from '../contracts/pathSchema';
import { SessionAdapter, Port, PathRecipe } from '../model/types';
import { exekveraRecept, PortNekadError } from './pathRunner';
import { skapaClassicRecept } from '../recipes/classicRecipe';
import { skapaLeanRecept } from '../recipes/leanRecipe';
import { skapaStegExekverare } from './runtimeAdapter';
import { korFemVarforTratt } from './outerReconciliation';

export interface CykelRollbackPort {
  skapaSnapshot: (cycleId: string) => void | Promise<void>;
  aterstallSnapshot: (cycleId: string) => void | Promise<void>;
}

export interface YttreOmvandelseOptions {
  adapter: SessionAdapter;
  ticketId: string;
  malDoman: string;
  hamtaKontext: () => {
    kallkodsFiler: Record<string, string>;
    testFilVag?: string;
    testKod?: string;
    adrRubriker?: string[];
  };
  onAteroppnaProvningsport?: (cycleId: string, motivering: string) => void | Promise<void>;
}

export function valideraCykelRollback(aktivtCycleId: string, begartCycleId: string): void {
  if (!aktivtCycleId || !begartCycleId || aktivtCycleId !== begartCycleId) {
    throw new Error('OGILTIG_CYKEL_ROLLBACK');
  }
}

export function skapaAdr019DodlagesVakt() {
  let sig: string | null = null;
  let count = 0;
  return {
    registreraForsok: (input: { adr019Avslag: boolean; kodMuterad: boolean; felSignatur: string }) => {
      const normSig = input.felSignatur.replace(/\b\d+ms\b/g, 'Xms');
      if (!input.adr019Avslag) { sig = null; count = 0; return { dodlage: false }; }
      if (!input.kodMuterad) { sig = normSig; count = 0; return { dodlage: true, orsak: 'ADR-019 avslag utan kodmutering' }; }
      if (sig === normSig) {
        count += 1;
        return { dodlage: count >= 2, orsak: count >= 2 ? 'Upprepad fel-signatur vid kodmutering (kosmesisk patch)' : undefined };
      }
      sig = normSig; count = 1;
      return { dodlage: false };
    },
    nollstall: () => { sig = null; count = 0; }
  };
}

export function skapaPathOrkestrerare(options: { 
  adapter: SessionAdapter; 
  portar: { avsikt: Port; provning: Port; konstruktion: Port; besiktning: Port }; 
  config: OrchestratorConfig;
  cycleId?: string;
  vfsRollback?: CykelRollbackPort;
  yttreOmvandelse?: YttreOmvandelseOptions;
  onMaintBesiktning?: (info: { ticketId: string; cycleId: string; adapter?: SessionAdapter }) => Promise<'godkann' | 'angra'>;
  onMarkeraVerified?: (ticketId: string) => void | Promise<void>;
}) {
  const stegExekverare = skapaStegExekverare(options.adapter, {
    ticketId: options.config.ticketId,
    malDoman: options.config.malDoman,
    basUppdrag: options.config.uppdrag
  });

  const receptOptions = {
    avsikt: options.portar.avsikt,
    provning: options.portar.provning,
    konstruktion: options.portar.konstruktion,
    besiktning: options.portar.besiktning,
    stegExekverare
  };

  const recipe = options.config.receptTyp === 'classic' ? skapaClassicRecept(receptOptions) : skapaLeanRecept(receptOptions);

  return {
    recept: recipe,
    kor: async () => korPathCykel(recipe, options.config.kontextMinne || {}, {
      cycleId: options.cycleId || options.config.ticketId,
      maxYttreOmvandelseForsok: options.config.maxYttreOmvandelseForsok ?? 4,
      uppdragsTyp: options.config.uppdragsTyp ?? 'TCK',
      ticketId: options.config.ticketId,
      adapter: options.adapter,
      vfsRollback: options.vfsRollback,
      yttreOmvandelse: options.yttreOmvandelse,
      onMaintBesiktning: options.onMaintBesiktning,
      onMarkeraVerified: options.onMarkeraVerified
    })
  };
}

export async function korPathCykel(
  recipe: PathRecipe, 
  kontextMinne: Record<string, unknown> = {}, 
  options: { 
    cycleId?: string; 
    maxYttreOmvandelseForsok?: number; 
    uppdragsTyp?: 'TCK' | 'MAINT';
    ticketId?: string;
    adapter?: SessionAdapter;
    vfsRollback?: CykelRollbackPort;
    yttreOmvandelse?: YttreOmvandelseOptions;
    onMaintBesiktning?: (info: { ticketId: string; cycleId: string; adapter?: SessionAdapter }) => Promise<'godkann' | 'angra'>;
    onMarkeraVerified?: (ticketId: string) => void | Promise<void>;
  } = {}
) {
  const logg: string[] = [];
  const cycleId = options.cycleId;
  const vfsRollback = options.vfsRollback;
  const yttreOmvandelse = options.yttreOmvandelse;
  const maxOmvandelse = options.maxYttreOmvandelseForsok ?? 4;
  const dodlagesVakt = skapaAdr019DodlagesVakt();

  let yttreForsok = 0;
  let ateroppingSkedd = false;
  let arForstaFelet = true;

  while (yttreForsok < maxOmvandelse) {
    try {
      const result = await exekveraRecept(recipe, { minne: kontextMinne || {} }, {
        onOmvandelse: (fel, _kontext, forsok) => {
          logg.push(`Omvändelse försök ${forsok}: ${fel instanceof Error ? fel.message : String(fel)}`);
        }
      });

      if (!result.success) throw new Error('Steg exekvering misslyckades utan kastad exception');
      logg.push(`Recept slutfört: ${recipe.id}`);

      if (options.uppdragsTyp === 'MAINT' && options.onMaintBesiktning) {
        const beslut = await options.onMaintBesiktning({
          ticketId: options.ticketId || 'unknown',
          cycleId: cycleId || 'unknown',
          adapter: options.adapter
        });

        if (beslut === 'angra') {
          if (vfsRollback && cycleId) {
            valideraCykelRollback(cycleId, cycleId);
            await vfsRollback.aterstallSnapshot(cycleId);
          }
          return { success: false, slutfold: false, verifierad: false, kasserad: true, cycleId, logg };
        } else if (beslut === 'godkann') {
          if (options.onMarkeraVerified) await options.onMarkeraVerified(options.ticketId || 'unknown');
          return { success: true, slutfold: true, verifierad: true, kasserad: false, cycleId, logg };
        }
      }

      return { success: true, slutfold: result.slutfold || false, logg };
    } catch (error: unknown) {
      if (error instanceof PortNekadError && (error.omvandelseKrav === 'AVBRYT' || error.omvandelseKrav === 'OGILTIG_PORT')) {
        throw error;
      }
      yttreForsok++;
      const felSignatur = error instanceof Error ? error.message : String(error);
      logg.push(`Yttre omvändelseförsök ${yttreForsok} utlöst av: ${felSignatur}`);

      if (yttreForsok >= maxOmvandelse) throw error;

      const adr019Avslag = /adr[-|_]?019/i.test(felSignatur);
      const vaktRes = dodlagesVakt.registreraForsok({ adr019Avslag, kodMuterad: !arForstaFelet, felSignatur });
      if (vaktRes.dodlage) {
        dodlagesVakt.nollstall();
        throw new Error(`DÖDLÄGE_ADR_019: ${vaktRes.orsak || 'Upprepat avslag'}: ${felSignatur}`);
      }

      arForstaFelet = false;

      let testbuggFelAttKasta: Error | undefined;

      if (yttreOmvandelse) {
        const hamta = yttreOmvandelse.hamtaKontext ? yttreOmvandelse.hamtaKontext() : { kallkodsFiler: {}, testFilVag: undefined, testKod: undefined, adrRubriker: undefined };
        try {
          const res = await korFemVarforTratt(yttreOmvandelse.adapter, {
            ticketId: yttreOmvandelse.ticketId,
            malDoman: yttreOmvandelse.malDoman,
            felLogg: felSignatur,
            kallkodsFiler: hamta.kallkodsFiler || {},
            testFilVag: hamta.testFilVag,
            testKod: hamta.testKod,
            adrRubriker: hamta.adrRubriker,
          });

          if (res.dom === 'TESTBUGG_ATEROPPNA_PROVNINGSPORT') {
            if (ateroppingSkedd) {
              testbuggFelAttKasta = new Error('MAX_PROVNINGSPORT_ATEROPPNINGAR: testbugg återöppning har redan skett i denna cykel.');
            } else {
              ateroppingSkedd = true;
              logg.push(`Testbugg upptäckt: ${res.testbuggMotivering || 'Ingen motivering'}`);

              if (vfsRollback && cycleId) {
                valideraCykelRollback(cycleId, cycleId);
                await vfsRollback.aterstallSnapshot(cycleId);
              }

              if (yttreOmvandelse.onAteroppnaProvningsport) {
                await yttreOmvandelse.onAteroppnaProvningsport(cycleId || 'default', res.testbuggMotivering || 'Testbugg hantering');
              }
              continue;
            }
          }
        } catch (femErr) {
          logg.push(`Fel vid korFemVarforTratt: ${femErr instanceof Error ? femErr.message : String(femErr)}`);
        }
      }

      if (testbuggFelAttKasta) {
        throw testbuggFelAttKasta;
      }

      if (vfsRollback && cycleId) {
        try {
          valideraCykelRollback(cycleId, cycleId);
          await vfsRollback.aterstallSnapshot(cycleId);
        } catch (rbErr) {
          logg.push(`Fel vid återställning av snapshot: ${rbErr instanceof Error ? rbErr.message : String(rbErr)}`);
        }
      }
    }
  }

  return { success: false, slutfold: false, logg };
}
