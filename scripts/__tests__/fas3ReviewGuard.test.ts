import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  buildFas3ReviewContext,
  buildFas3ReviewInstruction,
  shouldRecordFas3Critique,
  createFas3ReviewSessionConfig,
  shouldRunBroadFas3Review,
  buildBroadFas3ReviewInstruction,
  buildBroadFas3ReviewContext,
} from '../lib/fas3Consolidation.js';

describe('Factory TDD: Fas 3 komplett granskningskontext', () => {
  it('inkluderar biljettkontrakt, git-diff, konsoliderat test, målfiler med radantal och trunkerar säkert', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fas3-ctx-'));
    try {
      const rel = 'src/features/path/engine/demo.ts';
      const testRel = 'src/features/path/__tests__/demo.test.ts';
      for (const [p, body] of [
        [rel, 'const alpha = 1;\nconst beta = 2;\n'],
        [testRel, "it('kontrollerar', () => {});\n"],
      ]) {
        const full = path.join(tmp, p);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, body, 'utf8');
      }

      const ctx = buildFas3ReviewContext('TCK-999', [rel, 'src/__tests__/borta.test.ts'], tmp, 8000, {
        ticketText: 'FÖRBJUDET: filtrera inte bort Minsta antal testfall.',
        gitDiff: '+ const sneaky = true;',
        testFilePath: testRel,
      });
      expect(ctx).toContain('TCK-999');
      expect(ctx).toContain('BILJETTKONTRAKT');
      expect(ctx).toContain('FÖRBJUDET: filtrera inte bort');
      expect(ctx).toContain('GIT DIFF');
      expect(ctx).toContain('+ const sneaky = true;');
      expect(ctx).toContain('KONSOLIDERAT TEST');
      expect(ctx).toContain("it('kontrollerar', () => {});");
      expect(ctx).toContain('src/features/path/engine/demo.ts (3 rader)');
      expect(ctx).toContain('1: const alpha = 1;');
      expect(ctx).toContain('2: const beta = 2;');
      expect(ctx).not.toContain('ÄR GRÖNA');
      expect(ctx).not.toContain('borta.test.ts');

      const shortCtx = buildFas3ReviewContext('TCK-999', [rel], tmp, 40);
      expect(shortCtx.length).toBeLessThanOrEqual(60);
      expect(shortCtx).toContain('[TRUNKERAD]');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('kräver jämförelse mot biljettkontrakt, git-diff och testbuggar samt filtrerar ren INGEN', () => {
    const instr = buildFas3ReviewInstruction();
    expect(instr).toContain('pnpm verify');
    expect(instr).toContain('biljettkontraktet');
    expect(instr).toContain('git-diff');
    expect(instr).toMatch(/borttagna.*-/i);
    expect(instr).toMatch(/säkerhetsvillkor/i);
    expect(instr).toMatch(/enskilt testfall/i);
    expect(instr).toMatch(/saknade assertions.*Mekanisk Acceptans/i);
    expect(instr).toMatch(/oavvaktad|\.then/i);
    expect(instr).toMatch(/\.\.\//);
    expect(instr).toContain('testbuggar');
    expect(instr).toContain('INGEN');
    expect(instr).toMatch(/Zod-gränser/i);
    const longTck = 'A'.repeat(5000) + 'SLUTKRAV_5200';
    expect(buildFas3ReviewContext('TCK-999', [], process.cwd(), 28000, { ticketText: longTck })).toContain('SLUTKRAV_5200');

    expect(shouldRecordFas3Critique('INGEN')).toBe(false);
    expect(shouldRecordFas3Critique('  Status: INGEN. ')).toBe(false);
    expect(shouldRecordFas3Critique('Ingen konstruktiv kritik.')).toBe(false);
    expect(shouldRecordFas3Critique('Försvagad grind i provningsport.ts: rad 83.')).toBe(true);
    expect(shouldRecordFas3Critique('Tänker högt... Koden är ärlig.\n\nINGEN')).toBe(false);
    expect(shouldRecordFas3Critique('INGEN\nAllt stämmer mot kontraktet.')).toBe(false);
    expect(shouldRecordFas3Critique('provningsport.ts: rad 83 har ingen kontroll för transform failed.')).toBe(true);
    expect(shouldRecordFas3Critique('metaReflection.ts: rad 42 hanterar inte INGEN-status korrekt.')).toBe(true);
    expect(shouldRecordFas3Critique('Ingen. Koden bekräftar inte påståendena i Steg 1.')).toBe(false);
    expect(shouldRecordFas3Critique('Status: INGEN. Falsklarm motbevisat.')).toBe(false);
    expect(shouldRecordFas3Critique('Ingen kontroll för transform failed på rad 83.')).toBe(true);
    expect(shouldRecordFas3Critique('INGEN</s>')).toBe(false);
    expect(shouldRecordFas3Critique('INGEN<ctrl0>')).toBe(false);
    expect(shouldRecordFas3Critique('Det finns ingen brist. Koden följer specifikationen.')).toBe(false);
    expect(shouldRecordFas3Critique('Inga brister hittades i koden.')).toBe(false);
    expect(shouldRecordFas3Critique('Det finns ingen kontroll för transform failed på rad 83.')).toBe(true);
  });

  it('bevarar långa testfiler (>3500 tecken) och flaggar Fas 2-friktion i kontexten', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fas3-long-'));
    try {
      const testRel = 'src/features/path/__tests__/long.test.ts';
      const fullTest = path.join(tmp, testRel);
      fs.mkdirSync(path.dirname(fullTest), { recursive: true });
      fs.writeFileSync(fullTest, 'a'.repeat(5000) + '\nTEST_4_SEN_RAD\n', 'utf8');

      const ctx = buildFas3ReviewContext('TCK-999', [], tmp, undefined, {
        testFilePath: testRel,
        fas2Retries: 4,
        fas2Reversals: 1,
      });
      expect(ctx).toContain('TEST_4_SEN_RAD');
      expect(ctx).not.toContain('ÄR GRÖNA');
      expect(ctx).toContain('HÖG FAS 2-FRIKTION');
      expect(ctx).toContain('4 självrättningar');
      expect(ctx).toContain('1 5-Varför');

      const cleanCtx = buildFas3ReviewContext('TCK-999', [], tmp, undefined, {
        fas2Retries: 0,
        fas2Reversals: 0,
      });
      expect(cleanCtx).not.toContain('HÖG FAS 2-FRIKTION');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('bygger brusfri Fas 3-session utan SI/REPOTOPOGRAFI-brus i MINIMAL-läge', () => {
    const fakeAi = { live: {} };
    const cfg = createFas3ReviewSessionConfig(fakeAi, 'gemini-4-live');
    expect(cfg.ai).toBe(fakeAi);
    expect(cfg.model).toBe('gemini-4-live');
    expect(cfg.thinkingLevel).toBe('MINIMAL');
    expect(cfg.systemInstruction).toBe(buildFas3ReviewInstruction());
    expect(cfg.systemInstruction).not.toContain('REPOTOPOGRAFI');
    expect(cfg.systemInstruction).not.toContain('TILLGÄNGLIGA PAKET');
  });

  it('utlöser Steg 2 enbart vid faktisk BRIST, kräver radbevis för INGEN och skickar med radnumrerad kod', () => {
    expect(shouldRunBroadFas3Review('INGEN', 0, 0)).toBe(false);
    expect(shouldRunBroadFas3Review('INGEN', 2, 1)).toBe(false);
    expect(shouldRunBroadFas3Review('BRIST: rad 41 oavvaktad .then', 0, 0)).toBe(true);

    const broadInstr = buildBroadFas3ReviewInstruction();
    expect(broadInstr).toContain('Att förlikas');
    expect(broadInstr).toMatch(/motbevisa/i);
    expect(broadInstr).toMatch(/radnummer/i);
    expect(broadInstr).toContain('INGEN');
    expect(broadInstr).toMatch(/hjälpfunktion/i);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fas3-broad-'));
    try {
      fs.mkdirSync(path.join(tmp, 'doc'), { recursive: true });
      fs.writeFileSync(path.join(tmp, 'doc', 'DECISIONS.md'), '## ADR-019: Testskydd\nText\n## ADR-035: Factory TDD\n', 'utf8');
      const ctx = buildBroadFas3ReviewContext('TCK-999', 'BRIST: rad 41', 'path', tmp, {
        ticketText: 'Kontrakt: .js ska filtreras bort.',
        featureIndexText: '{"path":{"files":["engine/konstruktionsport.ts"]}}',
        codeContext: '--- KONSOLIDERAT TEST ---\n41: jsPort({}).then(res => expect(res.oppnad).toBe(true));',
      });
      expect(ctx).toContain('BRIST: rad 41');
      expect(ctx).toContain('## ADR-019: Testskydd');
      expect(ctx).toContain('41: jsPort({}).then');
      expect(ctx).toContain('konstruktionsport.ts');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
