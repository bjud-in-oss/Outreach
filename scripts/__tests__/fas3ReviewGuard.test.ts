import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  buildFas3ReviewContext,
  buildFas3ReviewInstruction,
  shouldRecordFas3Critique,
} from '../lib/fas3Consolidation.js';

describe('Factory TDD: Fas 3 verklig källkodskontext', () => {
  it('inkluderar faktiska ändrade målfiler med radantal och trunkerar säkert', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fas3-ctx-'));
    try {
      const rel = 'src/features/path/engine/demo.ts';
      const full = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, 'const alpha = 1;\nconst beta = 2;\n', 'utf8');

      const ctx = buildFas3ReviewContext('TCK-999', [rel, 'src/__tests__/borta.test.ts'], tmp, 5000);
      expect(ctx).toContain('TCK-999');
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

  it('tvingar Fas 3-instruktionen att granska färdig kod efter pnpm verify och filtrerar ren INGEN', () => {
    const instr = buildFas3ReviewInstruction();
    expect(instr).toContain('pnpm verify');
    expect(instr).toMatch(/faktiska källkoden/i);
    expect(instr).toContain('INGEN');

    expect(shouldRecordFas3Critique('INGEN')).toBe(false);
    expect(shouldRecordFas3Critique('  Status: INGEN. ')).toBe(false);
    expect(shouldRecordFas3Critique('Ingen konstruktiv kritik.')).toBe(false);
    expect(shouldRecordFas3Critique('Död kontroll i provningsport.ts: rad 66.')).toBe(true);
  });
});
