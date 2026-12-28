import { describe, it, expect } from 'vitest';
import { getRequiredFiles, resolveTransientTestExt } from '../lib/ticketAndAnchor.js';

describe('TCK-MAINT-087: getRequiredFiles bevarar .tsx utan backtick-läckage', () => {
  it('bevarar .tsx i flerradig domänbiljett utan att läcka kodsymboler i backticks', () => {
    const prompt = [
      '**Måldomän:** motesbryggan_invite',
      '**Målfiler:**',
      '- src/features/motesbryggan_invite/ui/InviteBoardCard.tsx',
      '- src/features/motesbryggan_invite/ui/OpenInviteBoard.tsx',
      '- src/features/motesbryggan_invite/utils/helper.ts',
      '## Mekanisk Acceptans:',
      'Använd `render` och `screen` med `InviteCard`.',
    ].join('\n');
    const files = getRequiredFiles(prompt, false, 'motesbryggan_invite');
    expect(files).toEqual([
      'src/features/motesbryggan_invite/ui/InviteBoardCard.tsx',
      'src/features/motesbryggan_invite/ui/OpenInviteBoard.tsx',
      'src/features/motesbryggan_invite/utils/helper.ts',
    ]);
  });

  it('läser bara enradig Målfiler-rad och bevarar .tsx i src/shared för isMaint', () => {
    const inlinePrompt = '**Målfiler:** `src/features/demo/A.tsx`, `src/features/demo/b.ts`\n## Mekanisk Acceptans:\nTesta `foo`.';
    expect(getRequiredFiles(inlinePrompt, false, 'demo')).toEqual([
      'src/features/demo/A.tsx',
      'src/features/demo/b.ts',
    ]);
    const maintPrompt = '**Måldomän:** scripts\nUppdatera src/shared/ui/Card.tsx utan skuggfil.';
    const maintFiles = getRequiredFiles(maintPrompt, true, 'scripts');
    expect(maintFiles).toContain('src/shared/ui/Card.tsx');
    expect(maintFiles).not.toContain('src/shared/ui/Card.ts');
  });
});

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { getRequiredFiles as getToolingRequiredFiles } from '../lib/fas2Tooling.js';

describe('TCK-MAINT-087 (tillägg): fas2Tooling.getRequiredFiles bevarar .tsx', () => {
  it('returnerar exakta .tsx-sökvägar från biljettfil utan .ts-skuggfiler', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tck-tsx-'));
    try {
      const tckFile = path.join(tmpDir, 'TCK-TEST.md');
      fs.writeFileSync(tckFile, [
        '**Målfiler:**',
        '- src/features/motesbryggan_invite/ui/InviteBoardCard.tsx',
        '- src/features/motesbryggan_invite/ui/OpenInviteBoard.tsx',
      ].join('\n'), 'utf8');
      const files = getToolingRequiredFiles(tckFile, false, 'motesbryggan_invite');
      expect(files).toEqual([
        'src/features/motesbryggan_invite/ui/InviteBoardCard.tsx',
        'src/features/motesbryggan_invite/ui/OpenInviteBoard.tsx',
      ]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Factory TDD: resolveTransientTestExt ignorerar .tsx i brödtext', () => {
  it('ger ts för ren .ts-målfil även om brödtext nämner .tsx/React, men tsx vid .tsx-målfil', () => {
    const bodyOnly = '**Målfiler:** `src/features/path/engine/a.ts`\nParsar .tsx och React i sträng.';
    expect(resolveTransientTestExt(bodyOnly, false, 'path')).toBe('ts');
    const uiTicket = '**Målfiler:** `src/features/path/ui/Card.tsx`';
    expect(resolveTransientTestExt(uiTicket, false, 'path')).toBe('tsx');
  });
});
