import { expect, test } from 'vitest';
import { 
  parseProcessImprovements, 
  appliceraKritikPaProcessMinne, 
  formateraProcessMinneKontext 
} from '../engine/processMemoryParser';
import { MetaKritikResultat } from '../contracts/pathSchema';

test('Sektionssäker Markdown-parsning och taggrensning', () => {
  const markdown = `# Processminne

## 1. Aktiva Processregler & Erfarenhetsbank
* Tillåt endast typade händelser i EventBus

## 2. Historik & Lärdomar
* [HISTORIK] Migrerade till Zod validering

## 2. Köade Batch-förbättringar
* [HOG] Implementera strikt Zod-validering i parsers
- [MEDEL] Uppdatera dokumentation för FSD-isolering
* [HÖG] Säkerställ noll alibi-mönster i tester
* Vanlig prioritet utan tagg

## 3. Avvisade & Vederlagda Förslag
* Äldre avvisat förslag

## 4. Papperskorg (Makulerade & Inaktuella Beslut)
* Gammal makulerad idé`;

  const result = parseProcessImprovements(markdown);

  expect(result.aktivaRegler).toEqual(['Tillåt endast typade händelser i EventBus']);
  expect(result.koadeBatch).toEqual([
    { prioritet: 'HOG', text: 'Implementera strikt Zod-validering i parsers' },
    { prioritet: 'MEDEL', text: 'Uppdatera dokumentation för FSD-isolering' },
    { prioritet: 'HOG', text: 'Säkerställ noll alibi-mönster i tester' },
    { prioritet: 'LAG', text: 'Vanlig prioritet utan tagg' }
  ]);
  expect(result.avvisadeForslag).toEqual(['Äldre avvisat förslag']);
  expect(result.papperskorg).toEqual(['Gammal makulerad idé']);
});

test('appliceraKritikPaProcessMinne kastar vid ogiltigt kritikobjekt', () => {
  const markdown = `# Processminne\n\n## 1. Aktiva Processregler & Erfarenhetsbank\n* Regel`;
  const invalidFeedback = { bedomning: 'STOR_SKILLNAD' };

  expect(() => appliceraKritikPaProcessMinne(markdown, invalidFeedback as never)).toThrow();
});

test('prioritetssortering, sektionsbevarande och undvikande av rubrikduplicering', () => {
  const markdown = `# Processminne

## 1. Aktiva Processregler & Erfarenhetsbank
* Regel 1

## 2. Historik & Lärdomar
* Historik 1

## 2. Köade Batch-förbättringar
* [LAG] Låg prioritet post

## 3. Avvisade & Vederlagda Förslag

## 4. Papperskorg (Makulerade & Inaktuella Beslut)`;

  const kritik: MetaKritikResultat = {
    bedomning: 'LITEM_BATCH',
    kritikText: 'Kräv ny struktur',
    motivering: 'Minskade fel',
    prioritet: 'HOG'
  };

  const updatedOnce = appliceraKritikPaProcessMinne(markdown, kritik);
  const parsedOnce = parseProcessImprovements(updatedOnce);

  expect(parsedOnce.koadeBatch[0]).toEqual({ prioritet: 'HOG', text: 'Kräv ny struktur' });
  expect(parsedOnce.koadeBatch[1]).toEqual({ prioritet: 'LAG', text: 'Låg prioritet post' });

  const updatedTwice = appliceraKritikPaProcessMinne(updatedOnce, kritik);
  const parsedTwice = parseProcessImprovements(updatedTwice);

  expect(parsedTwice.koadeBatch.filter(b => b.text === 'Kräv ny struktur').length).toBe(2);
  expect(updatedTwice.split('## 1. Aktiva Processregler & Erfarenhetsbank').length).toBe(2);
  expect(updatedTwice.split('## 2. Köade Batch-förbättringar').length).toBe(2);
});

test('3-vägs routning, maxAvvisade-tak och auto-initiering av saknade rubriker', () => {
  const rawMarkdown = `# Processminne\n\n## 1. Aktiva Processregler & Erfarenhetsbank\n* Grundregel`;

  const avvisad1: MetaKritikResultat = {
    bedomning: 'AVVISAD_FELAKTIG',
    kritikText: 'Dåligt förslag 1',
    motivering: 'Inte genomförbart'
  };
  const avvisad2: MetaKritikResultat = {
    bedomning: 'AVVISAD_FELAKTIG',
    kritikText: 'Dåligt förslag 2',
    motivering: 'Kostsamt'
  };
  const avvisad3: MetaKritikResultat = {
    bedomning: 'AVVISAD_FELAKTIG',
    kritikText: 'Dåligt förslag 3',
    motivering: 'Onödigt'
  };

  let state = appliceraKritikPaProcessMinne(rawMarkdown, avvisad1, 2);
  state = appliceraKritikPaProcessMinne(state, avvisad2, 2);
  state = appliceraKritikPaProcessMinne(state, avvisad3, 2);

  const parsed = parseProcessImprovements(state);
  expect(parsed.avvisadeForslag.length).toBe(2);
  expect(parsed.avvisadeForslag).toEqual(['Dåligt förslag 2', 'Dåligt förslag 3']);
  expect(parsed.koadeBatch.length).toBe(0);

  const makulerad: MetaKritikResultat = {
    bedomning: 'MAKULERAD_INAKTUELL',
    kritikText: 'Gammal modul',
    motivering: 'Ersatt'
  };

  state = appliceraKritikPaProcessMinne(state, makulerad, 2);
  const reParsed = parseProcessImprovements(state);
  expect(reParsed.papperskorg).toEqual(['Gammal modul']);
});

test('formateraProcessMinneKontext returnerar kompakt kontext utan papperskorg', () => {
  const markdown = `# Processminne

## 1. Aktiva Processregler & Erfarenhetsbank
* Regel A

## 2. Köade Batch-förbättringar
* [MEDEL] Batch B

## 3. Avvisade & Vederlagda Förslag
* Avvisad 1
* Avvisad 2
* Avvisad 3

## 4. Papperskorg (Makulerade & Inaktuella Beslut)
* Skräp`;

  const kontext = formateraProcessMinneKontext(markdown, 2);

  expect(kontext).toContain('## 1. Aktiva Processregler & Erfarenhetsbank');
  expect(kontext).toContain('* Regel A');
  expect(kontext).toContain('## 2. Köade Batch-förbättringar');
  expect(kontext).toContain('* [MEDEL] Batch B');
  expect(kontext).toContain('## 3. Avvisade & Vederlagda Förslag');
  expect(kontext).toContain('* Avvisad 2');
  expect(kontext).toContain('* Avvisad 3');
  expect(kontext).not.toContain('Avvisad 1');
  expect(kontext).not.toContain('## 4. Papperskorg');
  expect(kontext).not.toContain('Skräp');
});
