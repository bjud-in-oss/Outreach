import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  buildFas3ReviewContext,
  buildFas3ReviewInstruction,
  shouldRecordFas3Critique,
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
      expect(ctx).toContain('const alpha = 1;');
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
    expect(instr).toContain('testbuggar');
    expect(instr).toContain('INGEN');

    expect(shouldRecordFas3Critique('INGEN')).toBe(false);
    expect(shouldRecordFas3Critique('  Status: INGEN. ')).toBe(false);
    expect(shouldRecordFas3Critique('Ingen konstruktiv kritik.')).toBe(false);
    expect(shouldRecordFas3Critique('Försvagad grind i provningsport.ts: rad 83.')).toBe(true);
    expect(shouldRecordFas3Critique('Tänker högt... Koden är ärlig.\n\nINGEN')).toBe(false);
    expect(shouldRecordFas3Critique('INGEN\nAllt stämmer mot kontraktet.')).toBe(false);
    expect(shouldRecordFas3Critique('provningsport.ts: rad 83 har ingen kontroll för transform failed.')).toBe(true);
    expect(shouldRecordFas3Critique('metaReflection.ts: rad 42 hanterar inte INGEN-status korrekt.')).toBe(true);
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
});
