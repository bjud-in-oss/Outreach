import { MetaKritikResultat, MetaKritikResultatSchema } from '../contracts/pathSchema';

export interface KoadeBatchPost {
  prioritet: 'HOG' | 'MEDEL' | 'LAG';
  text: string;
}

export interface ProcessMemorySections {
  aktivaRegler: string[];
  koadeBatch: KoadeBatchPost[];
  avvisadeForslag: string[];
  papperskorg: string[];
}

function extractAktivaRegler(preambleText: string): string[] {
  const blocks = preambleText.split(/\n(?=## )/);
  const regler: string[] = [];
  const sec1Block = blocks.find(b => b.trim().toLowerCase().startsWith('## 1. aktiva processregler'));
  
  if (sec1Block) {
    for (const line of sec1Block.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed.startsWith('## ') || !trimmed) continue;
      regler.push(trimmed.startsWith('* ') || trimmed.startsWith('- ') ? trimmed.substring(2).trim() : trimmed);
    }
  } else {
    for (const block of blocks) {
      for (const line of block.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed.startsWith('#') || !trimmed) continue;
        regler.push(trimmed.startsWith('* ') || trimmed.startsWith('- ') ? trimmed.substring(2).trim() : trimmed);
      }
      if (regler.length > 0) break;
    }
  }
  return regler;
}

function parseBatchPostLine(line: string): KoadeBatchPost | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('*') && !trimmed.startsWith('-')) return null;
  let content = trimmed.substring(1).trim();
  let prioritet: 'HOG' | 'MEDEL' | 'LAG' = 'LAG';
  while (true) {
    const uc = content.toUpperCase();
    if (uc.startsWith('[HOG]') || uc.startsWith('[HÖG]')) { prioritet = 'HOG'; content = content.substring(5).trim(); }
    else if (uc.startsWith('[MEDEL]')) { prioritet = 'MEDEL'; content = content.substring(7).trim(); }
    else if (uc.startsWith('[LAG]')) { prioritet = 'LAG'; content = content.substring(5).trim(); }
    else break;
  }
  return { prioritet, text: content };
}

function parseListSection(text: string, isKoade = false, stripTagStr?: string): any[] {
  const lines = text.split(/\r?\n/);
  const result: any[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('## ') || !trimmed) continue;
    if (isKoade) {
      const post = parseBatchPostLine(trimmed);
      if (post && post.text) result.push(post);
    } else {
      let item = trimmed.startsWith('* ') || trimmed.startsWith('- ') ? trimmed.substring(2).trim() : trimmed;
      if (stripTagStr && item.toUpperCase().startsWith(stripTagStr.toUpperCase())) {
        item = item.substring(stripTagStr.length).trim();
      }
      if (item) result.push(item);
    }
  }
  return result;
}

export function parseProcessImprovements(markdown: string): ProcessMemorySections {
  const koadeMatch = markdown.match(/## 2\.\s+köade batch-förbättringar/i);
  const avvisadeMatch = markdown.match(/## 3\.\s+avvisade & vederlagda förslag/i);
  const papperskorgMatch = markdown.match(/## 4\.\s+papperskorg/i);

  const idxKoade = koadeMatch ? koadeMatch.index! : -1;
  const idxAvvisade = avvisadeMatch ? avvisadeMatch.index! : -1;
  const idxPapperskorg = papperskorgMatch ? papperskorgMatch.index! : -1;

  const endKoade = idxKoade === -1 ? markdown.length : idxKoade;
  const endAvvisade = idxAvvisade === -1 ? markdown.length : idxAvvisade;
  const endPapperskorg = idxPapperskorg === -1 ? markdown.length : idxPapperskorg;

  const preambleText = markdown.substring(0, endKoade).trim();
  const koadeText = idxKoade === -1 ? '' : markdown.substring(idxKoade, Math.min(endAvvisade === -1 ? markdown.length : endAvvisade, endPapperskorg === -1 ? markdown.length : endPapperskorg)).trim();
  const avvisadeText = idxAvvisade === -1 ? '' : markdown.substring(idxAvvisade, endPapperskorg === -1 ? markdown.length : endPapperskorg).trim();
  const papperskorgText = idxPapperskorg === -1 ? '' : markdown.substring(idxPapperskorg).trim();

  return {
    aktivaRegler: extractAktivaRegler(preambleText),
    koadeBatch: parseListSection(koadeText, true) as KoadeBatchPost[],
    avvisadeForslag: parseListSection(avvisadeText, false, '[AVVISAD_FELAKTIG]') as string[],
    papperskorg: parseListSection(papperskorgText, false) as string[],
  };
}

export function appliceraKritikPaProcessMinne(
  markdown: string,
  kritik: MetaKritikResultat,
  maxAvvisade = 10
): string {
  MetaKritikResultatSchema.parse(kritik);
  const sections = parseProcessImprovements(markdown);

  const koadeMatch = markdown.match(/## 2\.\s+köade batch-förbättringar/i);
  const idxKoade = koadeMatch ? koadeMatch.index! : -1;
  const preambleText = idxKoade === -1 ? markdown.trim() : markdown.substring(0, idxKoade).trim();

  const bedomning = kritik.bedomning;
  const kritikText = kritik.kritikText.trim();
  const prioritet = kritik.prioritet || 'MEDEL';

  if (bedomning === 'STOR_SKILLNAD' || bedomning === 'LITEM_BATCH') {
    sections.koadeBatch.push({ prioritet, text: kritikText });
  } else if (bedomning === 'AVVISAD_FELAKTIG') {
    if (!sections.avvisadeForslag.includes(kritikText)) {
      sections.avvisadeForslag.push(kritikText);
    }
  } else if (bedomning === 'MAKULERAD_INAKTUELL') {
    if (!sections.papperskorg.includes(kritikText)) {
      sections.papperskorg.push(kritikText);
    }
  }

  const priorityWeight = (p: string) => p === 'HOG' ? 3 : p === 'MEDEL' ? 2 : 1;
  const sortedKoade = [...sections.koadeBatch].sort((a, b) => priorityWeight(b.prioritet) - priorityWeight(a.prioritet));

  const koadeSection = `## 2. Köade Batch-förbättringar\n${sortedKoade.map(p => `* [${p.prioritet}] ${p.text}`).join('\n')}`;
  const avvisadeSection = `## 3. Avvisade & Vederlagda Förslag\n${sections.avvisadeForslag.slice(-maxAvvisade).map(i => `* ${i}`).join('\n')}`;
  const papperskorgSection = `## 4. Papperskorg (Makulerade & Inaktuella Beslut)\n${sections.papperskorg.map(i => `* ${i}`).join('\n')}`;

  return `${preambleText}\n\n${koadeSection}\n\n${avvisadeSection}\n\n${papperskorgSection}`.trim();
}

export function formateraProcessMinneKontext(markdown: string, maxAvvisade = 5): string {
  const s = parseProcessImprovements(markdown);
  let res = `# Processminne Kontext\n\n## 1. Aktiva Processregler & Erfarenhetsbank\n`;
  res += s.aktivaRegler.length === 0 ? `*(Inga aktiva regler)*\n` : s.aktivaRegler.map(r => `* ${r}`).join('\n') + '\n';
  res += `\n## 2. Köade Batch-förbättringar\n`;
  res += s.koadeBatch.length === 0 ? `*(Inga köade batchposter)*\n` : s.koadeBatch.map(p => `* [${p.prioritet}] ${p.text}`).join('\n') + '\n';
  res += `\n## 3. Avvisade & Vederlagda Förslag\n`;
  const rec = s.avvisadeForslag.slice(-maxAvvisade);
  res += rec.length === 0 ? `*(Inga avvisade förslag)*\n` : rec.map(i => `* ${i}`).join('\n') + '\n';
  return res.trim();
}
