import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { buildTestStageAnchor, buildGate3aRecoveryPrompt } from '../lib/fas2Loop.js';
import { getFas2FollowupPrompt } from '../lib/fas2Tooling.js';

describe('Factory TDD: Steg 3a skrivskyddsankare & Fas 2 followup-minne', () => {
  it('märker befintliga målfiler som skrivskyddade före Fail-First och varnar i Gate 3a', () => {
    const anchor = buildTestStageAnchor('KONTRAKT', '--- a.ts ---\nexport const a = 1;');
    expect(anchor).toContain('\n\nBEFINTLIGA MÅLFILER');
    expect(anchor).toContain('SKRIVSKYDDAD REFERENS');
    expect(anchor).not.toContain('apply_patch');

    const rec = buildGate3aRecoveryPrompt('src/__tests__/transient_X.test.ts', 'saknar anrop');
    expect(rec).toContain('ADR-019');
    expect(rec).toContain('src/features/');
    expect(rec).toContain('transient_X.test.ts');
  });
  it('listar redan uppdaterade filer i getFas2FollowupPrompt så de inte patchas igen', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fas2-follow-'));
    try {
      const tck = path.join(tmp, 'TCK-X.md');
      fs.writeFileSync(
        tck,
        '**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/engine/besiktningsport.ts`\n',
        'utf8'
      );
      const msg = getFas2FollowupPrompt(tck, false, 'path', [
        'src/features/path/contracts/pathSchema.ts',
      ]);
      expect(msg).toContain('src/features/path/engine/besiktningsport.ts');
      expect(msg).toContain('Redan uppdaterade (patcha EJ igen)');
      expect(msg).toContain('src/features/path/contracts/pathSchema.ts');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
