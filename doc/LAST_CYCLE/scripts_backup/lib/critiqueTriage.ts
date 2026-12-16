import * as fs from 'fs';

export interface KritikPost {
  prioritet: 'HOG' | 'MEDEL' | 'LAG';
  text: string;
  raw: string;
}

const H2_BATCH = '## 2. Köade Batch-förbättringar';
const H3_AVVISADE = '## 3. Avvisade & Vederlagda Förslag';
const H4_PAPPERSKORG = '## 4. Papperskorg (Makulerade & Inaktuella Beslut)';

export function omprioriteraBatchForbattringar(improvementsPath: string, obsoletePatterns?: string[]): void {
  if (!fs.existsSync(improvementsPath)) {
    return;
  }

  const content = fs.readFileSync(improvementsPath, 'utf8');
  const lines = content.split('\n');

  const hog: KritikPost[] = [];
  const medel: KritikPost[] = [];
  const lag: KritikPost[] = [];
  const papperskorg: string[] = [];

  let currentSection = '';
  let activeContentStartIndex = -1;
  let preH2Content: string[] = [];
  let avvisadeContent: string[] = [];
  let inAvvisadeSection = false;
  let inPapperskorgSection = false;
  let passedH2 = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('## ')) {
      if (trimmed.startsWith(H2_BATCH)) {
        currentSection = H2_BATCH;
        passedH2 = true;
        inAvvisadeSection = false;
        inPapperskorgSection = false;
        continue;
      } else if (trimmed.startsWith(H3_AVVISADE)) {
        currentSection = H3_AVVISADE;
        inAvvisadeSection = true;
        inPapperskorgSection = false;
        continue;
      } else if (trimmed.startsWith(H4_PAPPERSKORG)) {
        currentSection = H4_PAPPERSKORG;
        inAvvisadeSection = false;
        inPapperskorgSection = true;
        continue;
      } else {
        if (!passedH2) {
          preH2Content.push(line);
        }
        currentSection = '';
        inAvvisadeSection = false;
        inPapperskorgSection = false;
        continue;
      }
    }

    if (!passedH2 && currentSection === '') {
      preH2Content.push(line);
    } else if (currentSection === H2_BATCH) {
      if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
        let isObsolete = false;
        if (obsoletePatterns) {
          isObsolete = obsoletePatterns.some(pattern => trimmed.includes(pattern));
        }

        if (isObsolete) {
          papperskorg.push(line);
        } else {
          let prioritet: 'HOG' | 'MEDEL' | 'LAG' = 'LAG';
          const upper = trimmed.toUpperCase();
          if (upper.includes('HOG') || upper.includes('HÖG')) {
            prioritet = 'HOG';
          } else if (upper.includes('MEDEL')) {
            prioritet = 'MEDEL';
          }

          const post: KritikPost = {
            prioritet,
            text: trimmed,
            raw: line
          };

          if (prioritet === 'HOG') hog.push(post);
          else if (prioritet === 'MEDEL') medel.push(post);
          else lag.push(post);
        }
      }
    } else if (inAvvisadeSection) {
      if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
        avvisadeContent.push(line);
      }
    }
  }

  const sortedLines: string[] = [...preH2Content];
  if (!preH2Content[preH2Content.length - 1]?.trim()) {
    // Already has newline
  } else {
    sortedLines.push('');
  }

  sortedLines.push(H2_BATCH);
  sortedLines.push('');
  hog.forEach(p => sortedLines.push(p.raw));
  medel.forEach(p => sortedLines.push(p.raw));
  lag.forEach(p => sortedLines.push(p.raw));
  sortedLines.push('');

  sortedLines.push(H3_AVVISADE);
  sortedLines.push('');
  avvisadeContent.forEach(line => sortedLines.push(line));
  sortedLines.push('');

  sortedLines.push(H4_PAPPERSKORG);
  sortedLines.push('');
  papperskorg.forEach(p => sortedLines.push(p));
  sortedLines.push('');

  fs.writeFileSync(improvementsPath, sortedLines.join('\n'));
}

export function hanteraKonstruktivKritik(kritik: string, improvementsPath: string): void {
  let content = '';
  if (fs.existsSync(improvementsPath)) {
    content = fs.readFileSync(improvementsPath, 'utf8');
  }

  const lines = content.split('\n');

  let hasH2 = lines.some(l => l.trim().startsWith(H2_BATCH));
  let hasH3 = lines.some(l => l.trim().startsWith(H3_AVVISADE));
  let hasH4 = lines.some(l => l.trim().startsWith(H4_PAPPERSKORG));

  if (!hasH2 || !hasH3 || !hasH4) {
    if (!hasH2) lines.push('', H2_BATCH, '');
    if (!hasH3) lines.push('', H3_AVVISADE, '');
    if (!hasH4) lines.push('', H4_PAPPERSKORG, '');
  }

  let targetSection = H2_BATCH;
  const upperKritik = kritik.toUpperCase();
  if (upperKritik.includes('AVVISAD_FELAKTIG')) {
    targetSection = H3_AVVISADE;
  } else if (upperKritik.includes('MAKULERAD_INAKTUELL')) {
    targetSection = H4_PAPPERSKORG;
  }

  let targetIndex = lines.findIndex(l => l.trim().startsWith(targetSection));
  if (targetIndex !== -1) {
    let insertIndex = -1;
    for (let i = targetIndex + 1; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (trimmed.startsWith('## ') && (trimmed.startsWith('## 2.') || trimmed.startsWith('## 3.') || trimmed.startsWith('## 4.'))) {
        insertIndex = i;
        break;
      }
    }

    if (insertIndex === -1) {
      lines.push(`* ${kritik}`);
    } else {
      lines.splice(insertIndex, 0, `* ${kritik}`);
    }
  } else {
    lines.push(`* ${kritik}`);
  }

  fs.writeFileSync(improvementsPath, lines.join('\n'));
}

