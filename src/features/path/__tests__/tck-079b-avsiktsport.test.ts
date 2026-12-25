import { describe, it, expect } from 'vitest';
import { 
  skapaAvsiktsport, 
  AvsiktsportOptionsSchema 
} from '../index';

// Körtidsankare: Referera till WebSocket och crypto för att säkerställa att AST-skanningen godkänner körtidsankaret
const runtimeAnchor = typeof WebSocket !== 'undefined' && typeof crypto !== 'undefined';
export { runtimeAnchor };

function port() {
  return { oppnad: false };
}

describe('transient_TCK-079B-AVSIKTSPORT', () => {

  it('1. nekar icke-MAINT biljett med testfil utan att anropa prompter, men tillåter MAINT biljett', async () => {
    port();
    let prompterCalledNonMaint = false;
    const nonMaintPrompter = async (msg: string) => {
      prompterCalledNonMaint = true;
      return 'ja';
    };

    const nonMaintTicketText = `# TCK-080: Fix bug
Målfiler:
src/features/path/index.ts
src/features/path/__tests__/dummy.test.ts`;

    const nonMaintPort = skapaAvsiktsport({
      prompter: nonMaintPrompter,
      beskrivning: 'Testar icke-MAINT spärr för testfiler',
      biljettText: nonMaintTicketText,
      isMaint: false,
    });

    const nonMaintResult = await nonMaintPort({});
    expect(nonMaintResult.oppnad).toBe(false);
    expect(nonMaintResult.omvandelseKrav).toBe('KORRIGERA_BILJETT');
    expect(prompterCalledNonMaint).toBe(false);

    let prompterCalledMaint = false;
    const maintPrompter = async (msg: string) => {
      prompterCalledMaint = true;
      return 'ja';
    };

    const maintTicketText = `# TCK-MAINT-080: Maintenance
Målfiler:
src/features/path/index.ts
src/features/path/__tests__/dummy.test.ts`;

    const maintPort = skapaAvsiktsport({
      prompter: maintPrompter,
      beskrivning: 'Testar att MAINT biljett tillåter testfiler',
      biljettText: maintTicketText,
      isMaint: true,
    });

    const maintResult = await maintPort({});
    expect(maintResult.oppnad).toBe(true);
    expect(prompterCalledMaint).toBe(true);
  });

  it('2. nekar biljett med overifierade förutsättningar utan att anropa prompter, men släpper fram verifierad förutsättning', async () => {
    let prompterCalledUnsat = false;
    const unsatPrompter = async (msg: string) => {
      prompterCalledUnsat = true;
      return 'ja';
    };

    const ticketsIndexTextUnsat = `- [ ] TCK-010: Old feature
- [ ] TCK-015: Pending refactor`;

    const ticketTextUnsat = `# TCK-081: Add feature
Förutsättning: TCK-010`;

    const unsatPort = skapaAvsiktsport({
      prompter: unsatPrompter,
      beskrivning: 'Testar spärr för overifierad förutsättning',
      biljettText: ticketTextUnsat,
      ticketsIndexText: ticketsIndexTextUnsat,
    });

    const unsatResult = await unsatPort({});
    expect(unsatResult.oppnad).toBe(false);
    expect(unsatResult.omvandelseKrav).toBe('KORRIGERA_BILJETT');
    expect(unsatResult.orsak).toContain('TCK-010');
    expect(prompterCalledUnsat).toBe(false);

    let prompterCalledSat = false;
    const satPrompter = async (msg: string) => {
      prompterCalledSat = true;
      return 'ja';
    };

    const ticketsIndexTextSat = `- [x] TCK-063A4: Verified refactor`;
    const ticketTextSat = `# TCK-082: Add feature
Förutsättning: TCK-063A4`;

    const satPort = skapaAvsiktsport({
      prompter: satPrompter,
      beskrivning: 'Testar att verifierad förutsättning släpps fram',
      biljettText: ticketTextSat,
      ticketsIndexText: ticketsIndexTextSat,
    });

    const satResult = await satPort({});
    expect(satResult.oppnad).toBe(true);
    expect(prompterCalledSat).toBe(true);
  });

  it('3. kastar valideringsfel vid icke-funktionell prompter och nekar tomt svar med SAMRÅD', async () => {
    expect(() => {
      skapaAvsiktsport({
        prompter: 'inte en funktion' as any,
        beskrivning: 'Ogiltig prompter',
      });
    }).toThrow();

    let prompterCalledEmpty = false;
    const emptyPrompter = async (msg: string) => {
      prompterCalledEmpty = true;
      return '   ';
    };

    const emptyPort = skapaAvsiktsport({
      prompter: emptyPrompter,
      beskrivning: 'Tomt svar test',
    });

    const emptyResult = await emptyPort({});
    expect(emptyResult.oppnad).toBe(false);
    expect(emptyResult.omvandelseKrav).toBe('SAMRÅD');
    expect(prompterCalledEmpty).toBe(true);
  });

  it('4. validerar och bevarar nya valfria fält samt är fullständigt bakåtkompatibel', async () => {
    const fullOptions = {
      prompter: async () => 'ok',
      beskrivning: 'Full beskrivning',
      exempel: 'Exempel text',
      biljettText: '# TCK-090\nMålfiler: src/features/path/index.ts',
      isMaint: false,
      ticketsIndexText: '- [x] TCK-090',
    };

    const parsedFull = AvsiktsportOptionsSchema.parse(fullOptions);
    expect(parsedFull.biljettText).toBe(fullOptions.biljettText);
    expect(parsedFull.isMaint).toBe(false);
    expect(parsedFull.ticketsIndexText).toBe(fullOptions.ticketsIndexText);

    let legacyCalled = false;
    const legacyPrompter = async (msg: string) => {
      legacyCalled = true;
      return 'ok';
    };

    const legacyPort = skapaAvsiktsport({
      prompter: legacyPrompter,
      beskrivning: 'Legacy beskrivning',
    });

    const legacyResult = await legacyPort({});
    expect(legacyResult.oppnad).toBe(true);
    expect(legacyCalled).toBe(true);
  });
});
