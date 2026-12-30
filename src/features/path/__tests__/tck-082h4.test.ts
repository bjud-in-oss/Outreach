import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  formateraFilRadFakta,
  byggMellanCykelKontext,
  korUtkastMeny,
  MellanCykelUtkastSchema,
  UtkastMenyVal
} from '../engine/cycleDraftMaker';

describe('transient_TCK-082H4: Mekaniska filradsfakta, klyvningsförslag och onOutput', () => {
  it('skall triangulera rader, tak och trösklar korrekt via formateraFilRadFakta och byggMellanCykelKontext', async () => {
    const bigTsRader = Array.from({ length: 200 }, () => 'x').join('\n');
    const bigCardTsxRader = Array.from({ length: 130 }, () => 'x').join('\n');
    const smallTsRader = Array.from({ length: 50 }, () => 'x').join('\n');

    const filer = {
      'virtual/big.ts': bigTsRader,
      'virtual/BigCard.tsx': bigCardTsxRader,
      'virtual/small.ts': smallTsRader,
    };

    const formaterad = formateraFilRadFakta(filer);
    expect(formaterad).toContain('- virtual/big.ts: 200 / 250 rader [NÄRA TAKET]');
    expect(formaterad).toContain('- virtual/BigCard.tsx: 130 / 125 rader [ÖVER TAKET]');
    expect(formaterad).toContain('- virtual/small.ts: 50 / 250 rader');
    expect(formaterad).not.toContain('virtual/small.ts: 50 / 250 rader [');

    const tomFormaterad = formateraFilRadFakta({});
    expect(tomFormaterad).toBe('');

    const kontextMedFiler = await byggMellanCykelKontext({
      sokFraga: 'test fraga',
      andradeFiler: filer,
    });
    expect(kontextMedFiler.kontextText).toContain('## Filrader');
    expect(kontextMedFiler.kontextText).toContain('200 / 250 rader [NÄRA TAKET]');

    const kontextUtanFiler = await byggMellanCykelKontext({
      sokFraga: 'test fraga utan filer',
    });
    expect(kontextUtanFiler.kontextText).not.toContain('## Filrader');
  });

  it('skall validera MellanCykelUtkastSchema med och utan klyvningsförslag bakåtkompatibelt', () => {
    const komplettUtkast = {
      biljettId: 'TCK-100',
      biljettMarkdown: '# Biljett',
      rekommenderatVal: 'spara_och_kor' as UtkastMenyVal,
      resonemangForlikas: 'test resonemang',
      tvasparsForslag: [],
      ersatterBiljettId: 'TCK-099',
      delBiljetter: [
        {
          biljettId: 'TCK-099A',
          titel: 'Del 1',
          malfiler: ['src/a.ts'],
          biljettMarkdown: '# Sub 1',
        },
      ],
    };

    const parsedKomplett = MellanCykelUtkastSchema.parse(komplettUtkast);
    expect(parsedKomplett.biljettId).toBe('TCK-100');
    expect(parsedKomplett.ersatterBiljettId).toBe('TCK-099');
    expect(parsedKomplett.delBiljetter).toHaveLength(1);
    expect(parsedKomplett.delBiljetter?.[0]).toMatchObject({
      biljettId: 'TCK-099A',
      titel: 'Del 1',
      malfiler: ['src/a.ts'],
    });

    const gammaltUtkast = {
      biljettId: 'TCK-098',
      biljettMarkdown: '# Gammal',
      rekommenderatVal: 'kassera' as UtkastMenyVal,
      resonemangForlikas: 'gammalt resonemang',
    };
    const parsedGammalt = MellanCykelUtkastSchema.parse(gammaltUtkast);
    expect(parsedGammalt.biljettId).toBe('TCK-098');
    expect(parsedGammalt.ersatterBiljettId).toBeUndefined();
    expect(parsedGammalt.delBiljetter).toBeUndefined();

    const ogiltigDelBiljett = {
      ...komplettUtkast,
      delBiljetter: [
        {
          biljettId: 'TCK-099B',
          titel: 'TomLista',
          malfiler: [],
          biljettMarkdown: '# Tom list',
        },
      ],
    };

    expect(() => MellanCykelUtkastSchema.parse(ogiltigDelBiljett as never)).toThrow();
    expect(MellanCykelUtkastSchema.safeParse(ogiltigDelBiljett as unknown).success).toBe(false);
  });

  it('skall hantera klyvningsmenyn och onOutput utan console-mutering i korUtkastMeny', async () => {
    const utkastMedKlyvning = {
      biljettId: 'TCK-101',
      biljettMarkdown: '# Klyvningsbiljett',
      rekommenderatVal: 'spara_till_senare' as UtkastMenyVal,
      resonemangForlikas: 'bättre att dela upp',
      ersatterBiljettId: 'TCK-099',
      delBiljetter: [
        {
          biljettId: 'TCK-099A',
          titel: 'Första halvan',
          malfiler: ['src/part1.ts'],
          biljettMarkdown: '# Del A',
        },
        {
          biljettId: 'TCK-099B',
          titel: 'Andra halvan',
          malfiler: ['src/part2.ts'],
          biljettMarkdown: '# Del B',
        },
      ],
    };

    let senastaUtskrift = '';
    const onOutput = (text: string) => {
      senastaUtskrift = text;
    };

    const prompter = async (): Promise<string> => '2';

    const resultat = await korUtkastMeny({
      utkast: utkastMedKlyvning,
      prompter,
      onOutput,
    });

    expect(resultat.beslut).toBe('spara_till_senare');
    expect(senastaUtskrift).toContain('Ersätter (SUPERSEDED): TCK-099');
    expect(senastaUtskrift).toContain('Klyvningsförslag:');
    expect(senastaUtskrift).toContain('TCK-099A');
    expect(senastaUtskrift).toContain('TCK-099B');

    const utkastUtanKlyvning = {
      biljettId: 'TCK-102',
      biljettMarkdown: '# Enkel',
      rekommenderatVal: 'spara_och_kor' as UtkastMenyVal,
      resonemangForlikas: 'enkel biljett',
    };

    let enkelUtskrift = '';
    const onOutputEnkel = (text: string) => {
      enkelUtskrift = text;
    };

    await korUtkastMeny({
      utkast: utkastUtanKlyvning,
      prompter,
      onOutput: onOutputEnkel,
    });

    expect(enkelUtskrift).not.toContain('Klyvningsförslag:');
    expect(enkelUtskrift).not.toContain('SUPERSEDED');
  });
});
