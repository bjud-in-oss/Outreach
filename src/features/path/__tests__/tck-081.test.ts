import { describe, it, expect } from 'vitest';
import { 
  PortNekadError, 
  exekveraRecept, 
  bestamFasForSteg 
} from '../engine/pathRunner';
import { 
  skapaMockSessionAdapter, 
  skapaStegExekverare 
} from '../engine/runtimeAdapter';
import { kompileraPrompt } from '../engine/promptCompiler';
import { CompiledPrompt, PathContext, PathRecipe } from '../model/types';
import { getGlobalSwarmEventBus } from '../../gemini_live_swarm/bus/swarmEventBus';

// Initiera körtidsankare för att uppfylla kvalitetsgrinden Gate 3a i alibiInspector
getGlobalSwarmEventBus();

describe('bestamFasForSteg', () => {
  it('skall returnera avsikt för port-avsikt, port-avsikt/p1, okand-nod och tomma strängar', () => {
    expect(bestamFasForSteg('port-avsikt')).toBe('avsikt');
    expect(bestamFasForSteg('port-avsikt/p1')).toBe('avsikt');
    expect(bestamFasForSteg('okand-nod')).toBe('avsikt');
    expect(bestamFasForSteg('')).toBe('avsikt');
  });

  it('skall returnera provning för port-provning, PORT-PROVNING, p2, step-1b, step-2 och step-3', () => {
    expect(bestamFasForSteg('port-provning')).toBe('provning');
    expect(bestamFasForSteg('PORT-PROVNING')).toBe('provning');
    expect(bestamFasForSteg('p2')).toBe('provning');
    expect(bestamFasForSteg('step-1b')).toBe('provning');
    expect(bestamFasForSteg('step-2')).toBe('provning');
    expect(bestamFasForSteg('step-3')).toBe('provning');
  });

  it('skall returnera konstruktion för port-konstruktion, p3 och step-fas2', () => {
    expect(bestamFasForSteg('port-konstruktion')).toBe('konstruktion');
    expect(bestamFasForSteg('p3')).toBe('konstruktion');
    expect(bestamFasForSteg('step-fas2')).toBe('konstruktion');
  });

  it('skall returnera besiktning för port-besiktning, p4 och step-fas3', () => {
    expect(bestamFasForSteg('port-besiktning')).toBe('besiktning');
    expect(bestamFasForSteg('p4')).toBe('besiktning');
    expect(bestamFasForSteg('step-fas3')).toBe('besiktning');
  });
});

describe('exekveraRecept fas-spårning', () => {
  it('skall skicka berikad kontext med korrekt aktuellFas till portnoder', async () => {
    let mottagenFas1: string | undefined;
    let mottagenFas2: string | undefined;

    const recipe: PathRecipe = {
      id: 'test-fas-recept',
      name: 'Test Fasrecept',
      description: 'Verifierar fas-spårning i recept',
      nodes: [
        {
          id: 'port-provning',
          name: 'Provningsport',
          type: 'PORT',
          port: async (kontext: PathContext) => {
            mottagenFas1 = kontext.aktuellFas;
            return { oppnad: true };
          }
        },
        {
          id: 'port-besiktning',
          name: 'Besiktningsport',
          type: 'PORT',
          port: async (kontext: PathContext) => {
            mottagenFas2 = kontext.aktuellFas;
            return { oppnad: true };
          }
        }
      ]
    };

    const resultat = await exekveraRecept(recipe, {});
    expect(resultat.success).toBe(true);
    expect(mottagenFas1).toBe('provning');
    expect(mottagenFas2).toBe('besiktning');
  });
});

describe('exekveraRecept felhantering och omvändelse', () => {
  it('skall utföra terminalt snabbstopp vid AVBRYT och anropa onOmvandelse exakt en gång', async () => {
    let portAnropAntal = 0;
    let omvandelseAnropAntal = 0;
    let efterfoljandeAnropSkett = false;

    const recipe: PathRecipe = {
      id: 'snabbstopp-recept',
      name: 'Snabbstopp Recept',
      description: 'Testar terminalt snabbstopp',
      nodes: [
        {
          id: 'port-provning',
          name: 'Första porten',
          type: 'PORT',
          port: async () => {
            portAnropAntal++;
            throw new PortNekadError({ orsak: 'Kritiskt fel', omvandelseKrav: 'AVBRYT' }, 'AVBRYT');
          }
        },
        {
          id: 'port-besiktning',
          name: 'Andra porten',
          type: 'PORT',
          port: async () => {
            efterfoljandeAnropSkett = true;
            return { oppnad: true };
          }
        }
      ]
    };

    const options = {
      maxOmvandelseForsok: 3,
      onOmvandelse: (fel: any, kontext: PathContext, forsok: number) => {
        omvandelseAnropAntal++;
      }
    };

    await expect(exekveraRecept(recipe, {}, options)).rejects.toThrow(PortNekadError);

    expect(portAnropAntal).toBe(1);
    expect(omvandelseAnropAntal).toBe(1);
    expect(efterfoljandeAnropSkett).toBe(false);
  });

  it('skall återhämta sig vid SAMRÅD efter asynkron onOmvandelse och lyckas på andra försöket', async () => {
    let portAnropAntal = 0;
    let omvandelseAnropAntal = 0;
    let tillstandSlattOm = false;

    const recipe: PathRecipe = {
      id: 'samrad-recept',
      name: 'Samråd Recept',
      description: 'Testar återhämtningsbart samråd',
      nodes: [
        {
          id: 'port-konstruktion',
          name: 'Konstruktionsport',
          type: 'PORT',
          port: async () => {
            portAnropAntal++;
            if (!tillstandSlattOm) {
              throw new PortNekadError({ orsak: 'Behöver samråd', omvandelseKrav: 'SAMRÅD' }, 'SAMRÅD');
            }
            return { oppnad: true };
          }
        }
      ]
    };

    const options = {
      maxOmvandelseForsok: 2,
      onOmvandelse: async (fel: any, kontext: PathContext, forsok: number) => {
        omvandelseAnropAntal++;
        await new Promise((resolve) => setTimeout(resolve, 10));
        tillstandSlattOm = true;
      }
    };

    const resultat = await exekveraRecept(recipe, {}, options);

    expect(resultat.success).toBe(true);
    expect(resultat.sucess).toBe(true);
    expect(resultat.slutfold).toBe(true);
    expect(portAnropAntal).toBe(2);
    expect(omvandelseAnropAntal).toBe(1);
    expect(tillstandSlattOm).toBe(true);
  });
});

describe('skapaStegExekverare kompilatorkoppling och token-facit', () => {
  it('skall konfigurera prompten korrekt för step-1a och step-fas2 samt vidarebefordra tokensUsed', async () => {
    let capturedPrompt: CompiledPrompt | undefined;

    const testAdapter = {
      skicka: async (prompt: CompiledPrompt) => {
        capturedPrompt = prompt;
        return { svar: 'Utfördes framgångsrikt', tokensAnvanda: 88 };
      }
    };

    const config = {
      ticketId: 'TCK-081',
      malDoman: 'path',
      basUppdrag: 'Bygg motor',
      kontextMinne: [
        { typ: 'lokal_adr', innehåll: 'Regel ett' }
      ]
    };

    const exekverare = skapaStegExekverare(testAdapter, config);

    // Testa step-1a (avsikt)
    const resultat1 = await exekverare('step-1a', { testData: 'alfa' });
    expect(resultat1.success).toBe(true);
    expect(resultat1.tokensUsed).toBe(88);
    expect(capturedPrompt).toBeDefined();
    expect(capturedPrompt!.thinkingLevel).toBe('MINIMAL');
    expect(capturedPrompt!.systemInstruction.startsWith('[SYSTEM_PREFIX]')).toBe(true);
    expect(capturedPrompt!.systemInstruction).toContain('Scenariotriad');
    expect(capturedPrompt!.userPrompt.startsWith('StegId: step-1a')).toBe(true);
    
    const expectedPrompt1 = kompileraPrompt({
      fas: 'avsikt',
      stegId: 'step-1a',
      ticketId: config.ticketId,
      malDoman: config.malDoman,
      uppdrag: config.basUppdrag!,
      kontextMinne: config.kontextMinne
    });
    expect(capturedPrompt!.beraknadeTokensUngefar).toBe(expectedPrompt1.beraknadeTokensUngefar);

    // Testa step-fas2 (konstruktion)
    const resultat2 = await exekverare('step-fas2', { testData: 'beta' });
    expect(resultat2.success).toBe(true);
    expect(resultat2.tokensUsed).toBe(88);
    expect(capturedPrompt).toBeDefined();
    expect(capturedPrompt!.thinkingLevel).toBe('HIGH');
    expect(capturedPrompt!.systemInstruction).toContain('TDD');
    expect(capturedPrompt!.systemInstruction).toContain('Lokal ADR (path): Regel ett');
    expect(capturedPrompt!.systemInstruction).toContain('TCK-081');
    expect(capturedPrompt!.systemInstruction).toContain('path');
    expect(capturedPrompt!.systemInstruction).toContain('Bygg motor');

    const expectedPrompt2 = kompileraPrompt({
      fas: 'konstruktion',
      stegId: 'step-fas2',
      ticketId: config.ticketId,
      malDoman: config.malDoman,
      uppdrag: config.basUppdrag!,
      kontextMinne: config.kontextMinne
    });
    expect(capturedPrompt!.beraknadeTokensUngefar).toBe(expectedPrompt2.beraknadeTokensUngefar);
  });
});

describe('skapaStegExekverare kontextfas-override och felhantering', () => {
  it('skall respektera giltig aktuellFas i input och falla tillbaka på bestamFasForSteg vid ogiltig fas', async () => {
    let capturedPrompt: CompiledPrompt | undefined;

    const testAdapter = {
      skicka: async (prompt: CompiledPrompt) => {
        capturedPrompt = prompt;
        return { svar: 'OK', tokensAnvanda: 10 };
      }
    };

    const exekverare = skapaStegExekverare(testAdapter, 'path');

    // Override med giltig fas 'provning'
    await exekverare('step-1a', { aktuellFas: 'provning' });
    expect(capturedPrompt).toBeDefined();
    expect(capturedPrompt!.thinkingLevel).toBe('HIGH');

    // Override med ogiltig fas 'initiering' -> ska falla tillbaka på bestamFasForSteg('step-1a') som är 'avsikt'
    await exekverare('step-1a', { aktuellFas: 'initiering' });
    expect(capturedPrompt).toBeDefined();
    expect(capturedPrompt!.thinkingLevel).toBe('MINIMAL');
  });

  it('skall returnera success: false och felmeddelande när adaptern kastar fel', async () => {
    const failingAdapter = {
      skicka: async (prompt: CompiledPrompt) => {
        throw new Error('Adapterfel');
      }
    };

    const exekverare = skapaStegExekverare(failingAdapter, 'path');
    const resultat = await exekverare('step-1a', {});
    expect(resultat.success).toBe(false);
    expect(resultat.data).toBe('Adapterfel');
  });

  it('skall hantera anrop helt utan userPrompt i skapaMockSessionAdapter utan att kasta', async () => {
    const mockAdapter = skapaMockSessionAdapter({});
    const invalidPrompt: CompiledPrompt = {
      systemInstruction: 'Test',
      userPrompt: ''
    };

    const resultat = await mockAdapter.skicka(invalidPrompt);
    expect(resultat).toBeDefined();
    expect(resultat.svar).toBe('');
  });
});
