import { describe, it, expect } from 'vitest';
import { kompileraPrompt } from '../engine/promptCompiler';

const stabilPrefix = '[SYSTEM_PREFIX] Outreach Coordination Engine - Strikta systemiska invarianter och kontrakt efterlevs. ';

describe('TCK-078 Fas 2-testskydd och ADR-033 Scenariotriad i promptCompiler', () => {

  it('ska uppfylla kraven för fas avsikt (Acceptanskrav 1)', () => {
    const input = {
      fas: 'avsikt' as const,
      stegId: 'test-steg',
      ticketId: 'TCK-078',
      malDoman: 'path',
      uppdrag: 'Testa intention',
      kontextMinne: [
        { typ: 'lokal_adr', innehåll: '  Lokal ADR avsikt som ska ignoreras  ' }
      ]
    };

    const res = kompileraPrompt(input);

    expect(res.thinkingLevel).toBe('MINIMAL');
    expect(res.systemInstruction.startsWith(stabilPrefix)).toBe(true);
    expect(res.systemInstruction).toContain('Scenariotriad');
    expect(res.systemInstruction).toContain('Att följa');
    expect(res.systemInstruction).toContain('Att vända om');
    expect(res.systemInstruction).toContain('Att förlikas');
    expect(res.systemInstruction).toContain('utan Gherkin-tvång');
    expect(res.systemInstruction).not.toContain('formulera korta Gherkin-scenarier');
    expect(res.systemInstruction).not.toContain('Lokal ADR');
  });

  it('ska uppfylla kraven för fas konstruktion (Acceptanskrav 2)', () => {
    const invariantText = 'Systemisk invariant ett';
    const input = {
      fas: 'konstruktion' as const,
      stegId: 'test-steg',
      ticketId: 'TCK-078',
      malDoman: 'path',
      uppdrag: 'TDD testskydd',
      kontextMinne: [
        { typ: 'systemisk_invariant', innehåll: invariantText },
        { typ: 'annan_typ', innehåll: 'Ignorera mig' }
      ]
    };

    const res = kompileraPrompt(input);

    expect(res.thinkingLevel).toBe('HIGH');
    expect(res.systemInstruction.startsWith(stabilPrefix)).toBe(true);
    expect(res.systemInstruction).toContain('TDD');
    expect(res.systemInstruction).toContain(invariantText);
    expect(res.systemInstruction).toContain('transienta testet redan finns');
    expect(res.systemInstruction).toContain('konsolideras automatiskt av Fas 3');
    expect(res.systemInstruction).toContain('testfiler aldrig får skrivas eller patchas under Fas 2');
  });

  it('ska injicera icke-tomma lokal_adr i provning och konstruktion, men inte avsikt eller besiktning (Acceptanskrav 3)', () => {
    const lokalAdrText = 'Detta är en lokal ADR för domänen.';
    const baseInput = {
      fas: 'provning' as const,
      stegId: 'test-steg',
      ticketId: 'TCK-078',
      malDoman: 'path',
      uppdrag: 'Testa lokal ADR',
      kontextMinne: [
        { typ: 'lokal_adr', innehåll: '   ' }, // blank should be ignored
        { typ: 'lokal_adr', innehåll: lokalAdrText }
      ]
    };

    const provningRes = kompileraPrompt(baseInput);
    expect(provningRes.systemInstruction).toContain(`Lokal ADR (path): ${lokalAdrText}`);

    const konstruktionRes = kompileraPrompt({ ...baseInput, fas: 'konstruktion' as const });
    expect(konstruktionRes.systemInstruction).toContain(`Lokal ADR (path): ${lokalAdrText}`);

    const avsiktRes = kompileraPrompt({ ...baseInput, fas: 'avsikt' as const });
    expect(avsiktRes.systemInstruction).not.toContain('Lokal ADR');

    const besiktningRes = kompileraPrompt({ ...baseInput, fas: 'besiktning' as const });
    expect(besiktningRes.systemInstruction).not.toContain('Lokal ADR');
  });

  it('ska uppfylla deterministisk tokenberäkning och prefixinvarians i alla faser (Acceptanskrav 4)', () => {
    const baseInput = {
      fas: 'konstruktion' as const,
      stegId: 'test-steg',
      ticketId: 'TCK-078',
      malDoman: 'path',
      uppdrag: 'Beräkna tokens noggrant',
    };

    const resWithout = kompileraPrompt(baseInput);
    expect(resWithout.systemInstruction.startsWith(stabilPrefix)).toBe(true);

    const extraText = 'Detta är extra kontext som ska räknas.';
    const inputWith = {
      ...baseInput,
      kontextMinne: [{ typ: 'lokal_adr', innehåll: extraText }]
    };

    const resWith = kompileraPrompt(inputWith);
    expect(resWith.systemInstruction.startsWith(stabilPrefix)).toBe(true);
    
    // beraknadeTokensUngefar: 150 + komplettInput.uppdrag.length * 2 + Math.ceil(extraKontextText.length / 4)
    // uppdrag: 'Beräkna tokens noggrant'.length = 25. 25 * 2 = 50.
    // extraText.length = 37. Math.ceil(37 / 4) = 10.
    // total = 150 + 50 + 10 = 210.
    const expectedTokens = 150 + baseInput.uppdrag.length * 2 + Math.ceil(extraText.length / 4);
    expect(resWith.beraknadeTokensUngefar).toBe(expectedTokens);
    expect(resWith.beraknadeTokensUngefar).toBeGreaterThan(resWithout.beraknadeTokensUngefar || 0);

    // check unchanged when lokal_adr under avsikt
    const avsiktInputWith = { ...baseInput, fas: 'avsikt' as const, kontextMinne: [{ typ: 'lokal_adr', innehåll: extraText }] };
    const avsiktInputWithout = { ...baseInput, fas: 'avsikt' as const };
    const resAvsiktWith = kompileraPrompt(avsiktInputWith);
    const resAvsiktWithout = kompileraPrompt(avsiktInputWithout);
    expect(resAvsiktWith.beraknadeTokensUngefar).toBe(resAvsiktWithout.beraknadeTokensUngefar);
  });
});
