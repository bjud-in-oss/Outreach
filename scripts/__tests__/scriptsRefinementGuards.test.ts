import { describe, it, expect } from 'vitest';
import { buildRetryAnchor, validateTicketScope } from '../lib/ticketAndAnchor.js';
import { buildPreFailFirstTestReviewContext } from '../lib/fas2TestReview.js';
import {
  exekveraForseglingsGrind,
  buildFas3ReviewContext,
  buildBroadFas3ReviewContext,
  filterProdGitDiff,
} from '../lib/fas3Review.js';

describe('Factory TDD: Retry-kvot, bokstavs-prereq, prod-diff i Fas 3 & saneringsordning', () => {
  it('1. kvoterar buildRetryAnchor så stor testfil inte klipper bort källkodsslutet', () => {
    const out = buildRetryAnchor('T'.repeat(4000), 'const a = 1;\n' + 'B'.repeat(200) + '\nconst SLUT_KALLKOD = 42;', 'FELLOGG_UNIK', 2000);
    expect(out).toContain('SLUT_KALLKOD = 42');
    expect(out).toContain('FELLOGG_UNIK');
    const med = buildRetryAnchor('A'.repeat(12000), 'B'.repeat(12000) + '\nSLUT_DEFAULT', 'LOG');
    expect(med).toContain('SLUT_DEFAULT');
    expect(med).not.toContain('...[TRUNKERAD]');
  });

  it('2. kontrollerar exakta bokstavssuffix i validateTicketScope för Förutsättning', () => {
    expect(validateTicketScope('# T\n**Målfiler:** `f1.ts`\n**Förutsättning:** `TCK-082G2`', false, 'test').valid).toBe(true);
    const bad = validateTicketScope('# T\n**Målfiler:** `f1.ts`\n**Förutsättning:** `TCK-081A`', false, 'test');
    expect(bad.valid).toBe(false);
    expect(bad.reason).toContain('TCK-081A');
  });

  it('3. filtrerar bort nya testfiler ur Fas 3 GIT DIFF så produktionsdiffen alltid syns i Steg 1 & 2', () => {
    const rawDiff = [
      'diff --git a/src/features/path/__tests__/tck-082h1.test.ts b/src/features/path/__tests__/tck-082h1.test.ts',
      'new file mode 100644',
      '+' + 'X'.repeat(6000),
      'diff --git a/src/features/path/engine/outer.ts b/src/features/path/engine/outer.ts',
      '-const oldRule = 1;',
      '+const newRule = 2;',
    ].join('\n');
    expect(filterProdGitDiff(rawDiff)).not.toContain('tck-082h1.test.ts');
    expect(filterProdGitDiff(rawDiff)).toContain('-const oldRule = 1;');
    expect(filterProdGitDiff('+ inline snippet')).toBe('+ inline snippet');

    const ctx1 = buildFas3ReviewContext('TCK-X', [], process.cwd(), undefined, { gitDiff: rawDiff });
    expect(ctx1).toContain('-const oldRule = 1;');
    expect(ctx1).not.toContain('X'.repeat(200));
    const ctx2 = buildBroadFas3ReviewContext('TCK-X', 'BRIST', 'path', process.cwd(), { gitDiff: rawDiff });
    expect(ctx2).toContain('-const oldRule = 1;');
    expect(ctx2).not.toContain('tck-082h1.test.ts');
  });

  it('4. kör cleanupLegacy först efter godkänd Fas 3 och före markVerified/push', async () => {
    const blocked: string[] = [];
    await expect(exekveraForseglingsGrind({
      ticketId: 'TCK-X', kritikText: 'Bekräftad brist på rad 9.', isMaint: false,
      recordCritique: () => blocked.push('record'), cleanupLegacy: () => blocked.push('cleanup'),
      markVerified: () => blocked.push('verified'), commitAndPush: () => blocked.push('push'),
    })).rejects.toThrow(/FAS3_BRIST_STOPP/);
    expect(blocked).toEqual(['record']);

    const ok: string[] = [];
    await exekveraForseglingsGrind({
      ticketId: 'TCK-X', kritikText: 'INGEN', isMaint: false,
      cleanupLegacy: () => ok.push('cleanup'), markVerified: () => ok.push('verified'), commitAndPush: () => ok.push('push'),
    });
    expect(ok).toEqual(['cleanup', 'verified', 'push']);
  });

  it('5. exkluderar redan godkända brownfield-advisoryWarnings ur Pre-Lock-kontext men behåller hardErrors', () => {
    const ctx = buildPreFailFirstTestReviewContext('Kontrakt', 'src/__tests__/transient_X.test.ts', 'const x = 1;', {
      hardErrors: ["src/__tests__/transient_X.test.ts(1,1): error TS2304: Cannot find name 'bad'."],
      advisoryWarnings: ["src/__tests__/transient_X.test.ts(2,1): error TS2353: 'andringsDiff' does not exist."],
    });
    expect(ctx).toContain('TS2304');
    expect(ctx).not.toContain('TS-VARNINGAR');
    expect(ctx).not.toContain('andringsDiff');
  });
});
