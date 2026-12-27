import { describe, it, expect } from 'vitest';
import {
  extraheraBesiktningsFelrubriker,
  harledDiffOchCommitFiler,
  skapaBesiktningsport
} from '../engine/besiktningsport';

describe('TCK-082A2-BESIKTNINGSPORT - Mekanisk Acceptans & Transienta tester', () => {
  it('1. Ska strippa ANSI-koder och filtrera brus i en 45-raders logg', () => {
    const loggerRader: string[] = [];
    for (let i = 1; i <= 20; i++) {
      loggerRader.push(`\u001b[32mbrusrad-${i.toString().padStart(2, '0')}\u001b[0m`);
    }
    loggerRader.push('\u001b[32m✓ godkand rad\u001b[0m');
    loggerRader.push('\u001b[31mFAIL: Testet misslyckades\u001b[0m');
    loggerRader.push('\u001b[31mTestingLibraryElementError: Unable to find an element with the text: Spara\u001b[0m');
    loggerRader.push('<button>Spara</button>');
    loggerRader.push('\u001b[31mExpected: "ja"\u001b[0m');
    loggerRader.push('\u001b[31mReceived: "nej"\u001b[0m');
    for (let i = 21; i <= 35; i++) {
      loggerRader.push(`\u001b[2mavslutande brusrad ${i}\u001b[0m`);
    }

    const rawLog = loggerRader.join('\n');
    const resultat = extraheraBesiktningsFelrubriker(rawLog, 320);

    expect(resultat).not.toContain('\u001b');
    expect(resultat).not.toContain('brusrad-01');
    expect(resultat).not.toContain('✓ godkand rad');
    expect(resultat).toContain('FAIL: Testet misslyckades');
    expect(resultat).toContain('TestingLibraryElementError: Unable to find');
    expect(resultat).toContain('<button>Spara</button>');
    expect(resultat).toContain('Expected: "ja"');
    expect(resultat).toContain('Received: "nej"');
    expect(resultat.length).toBeLessThanOrEqual(320);
  });

  it('1b. Ska strippa ANSI men bevara oklassificerad text när inga felmarkörer finns', () => {
    const renText = '\u001b[36mDetta är rent meddelande utan felmarkörer\u001b[0m';
    const resultat = extraheraBesiktningsFelrubriker(renText);
    expect(resultat).not.toContain('\u001b');
    expect(resultat).toBe('Detta är rent meddelande utan felmarkörer');
  });

  it('2. Ska härleda diff- och commit-filer i enradigt format med strikt sökvägsspärr', () => {
    const biljettTextEnradig = '**Målfiler:** `public/sw.js`, `motesbryggan.html`, `../hemlig.ts`, `.env`\nBrödtext med `src/ignorerad.ts`';
    const extraFiler = ['src/shared/base.ts'];
    const filer = harledDiffOchCommitFiler(biljettTextEnradig, extraFiler);

    expect(filer).toContain('public/sw.js');
    expect(filer).toContain('motesbryggan.html');
    expect(filer).toContain('src/shared/base.ts');
    expect(filer).toContain('doc/TICKETS.md');

    expect(filer).not.toContain('../hemlig.ts');
    expect(filer).not.toContain('hemlig.ts');
    expect(filer).not.toContain('.env');
    expect(filer).not.toContain('src/ignorerad.ts');
  });

  it('2b. Ska härleda i flerradigt format och blockera förbjudna sökvägar', () => {
    const biljettTextFlerradig = `## Målfiler
./package.json
public\\manifest.webmanifest
/etc/passwd
node_modules/x.js
src/features/path/engine/besiktningsport.ts`;
    const filer = harledDiffOchCommitFiler(biljettTextFlerradig);

    expect(filer).toContain('package.json');
    expect(filer).toContain('public/manifest.webmanifest');
    expect(filer).toContain('src/features/path/engine/besiktningsport.ts');
    expect(filer).toContain('doc/TICKETS.md');

    expect(filer).not.toContain('/etc/passwd');
    expect(filer).not.toContain('node_modules/x.js');
    expect(filer).not.toContain('node_modules');
  });

  it('3. Ska integrera underkänd inspekterare och godkänd prompter i Besiktningsporten', async () => {
    const loggerRader: string[] = [];
    for (let i = 1; i <= 20; i++) loggerRader.push(`brusrad-${i}`);
    loggerRader.push('FAIL: Testet fallerade');
    loggerRader.push('Expected: sant');

    const underkandPort = skapaBesiktningsport({
      inspekterare: async () => ({
        godkand: false,
        felmeddelande: loggerRader.join('\n')
      }),
      biljettText: '**Målfiler:** `public/sw.js`'
    });

    const res1 = await underkandPort({});
    expect(res1.oppnad).toBe(false);
    expect(res1.omvandelseKrav).toBe('ÅTGÄRDA_BESIKTNING');
    expect(res1.orsak).not.toContain('\u001b');
    expect(res1.orsak).not.toContain('brusrad');
    expect(res1.orsak).toContain('FAIL: Testet fallerade');
    expect(res1.orsak).toContain('Expected: sant');

    const godkandPort = skapaBesiktningsport({
      inspekterare: async () => ({ godkand: true }),
      biljettText: '**Målfiler:** `public/sw.js`, `../hemlig.ts`',
      prompter: async (fraga: string) => {
        expect(fraga).toContain('public/sw.js');
        expect(fraga).toContain('doc/TICKETS.md');
        expect(fraga).not.toContain('hemlig.ts');
        expect(fraga).not.toContain('Spara spec');
        return 'ja';
      }
    });

    const res2 = await godkandPort({});
    expect(res2.oppnad).toBe(true);
  });
});
