import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { omprioriteraBatchForbattringar, hanteraKonstruktivKritik } from '../lib/critiqueTriage';

describe('critiqueTriage', () => {
  let tempFilePath: string;

  beforeEach(() => {
    const tempDir = os.tmpdir();
    tempFilePath = path.join(tempDir, `critiqueTriage_test_${Math.random().toString(36).substring(7)}.md`);
    
    // Create initial content matching expected structure
    const initialContent = `## 1. Initiering
Något historiskt innehåll här.

## 2. Köade Batch-förbättringar

* [HOG] Förbättring 1
* [MEDEL] Förbättring 2
* [LAG] Förbättring 3

## 3. Avvisade & Vederlagda Förslag

* Gammalt avvisat förslag

## 4. Papperskorg (Makulerade & Inaktuella Beslut)

* Gammal papperskorgspost
`;
    fs.writeFileSync(tempFilePath, initialContent);
  });

  afterEach(() => {
    if (fs.existsSync(tempFilePath)) {
      fs.unlinkSync(tempFilePath);
    }
  });

  it('should preserve pre-H2 content and section 3, clear trash and sort batch improvements', () => {
    const obsoletePatterns = ['Förbättring 2'];
    omprioriteraBatchForbattringar(tempFilePath, obsoletePatterns);

    const content = fs.readFileSync(tempFilePath, 'utf8');
    
    // Verify preservation
    expect(content).toContain('## 1. Initiering');
    expect(content).toContain('Något historiskt innehåll här.');
    expect(content).toContain('## 3. Avvisade & Vederlagda Förslag');
    expect(content).toContain('Gammalt avvisat förslag');

    // Verify sorting in H2 (HOG before MEDEL before LAG)
    const h2Index = content.indexOf('## 2. Köade Batch-förbättringar');
    const h3Index = content.indexOf('## 3. Avvisade & Vederlagda Förslag');
    const h2Section = content.substring(h2Index, h3Index);

    expect(h2Section).toContain('[HOG] Förbättring 1');
    expect(h2Section).not.toContain('[MEDEL] Förbättring 2');
    expect(h2Section).toContain('[LAG] Förbättring 3');

    const hogPos = h2Section.indexOf('[HOG] Förbättring 1');
    const lagPos = h2Section.indexOf('[LAG] Förbättring 3');
    expect(hogPos).toBeLessThan(lagPos);

    // Verify trash clearing and obsolete moving
    const h4Index = content.indexOf('## 4. Papperskorg (Makulerade & Inaktuella Beslut)');
    const h4Section = content.substring(h4Index);

    expect(h4Section).not.toContain('Gammal papperskorgspost');
    expect(h4Section).toContain('Förbättring 2');
  });

  it('should route critics to correct sections', () => {
    hanteraKonstruktivKritik('Normal kritik', tempFilePath);
    hanteraKonstruktivKritik('AVVISAD_FELAKTIG kritik', tempFilePath);
    hanteraKonstruktivKritik('MAKULERAD_INAKTUELL kritik', tempFilePath);

    const content = fs.readFileSync(tempFilePath, 'utf8');

    const h2Index = content.indexOf('## 2. Köade Batch-förbättringar');
    const h3Index = content.indexOf('## 3. Avvisade & Vederlagda Förslag');
    const h4Index = content.indexOf('## 4. Papperskorg (Makulerade & Inaktuella Beslut)');

    const h2Section = content.substring(h2Index, h3Index);
    const h3Section = content.substring(h3Index, h4Index);
    const h4Section = content.substring(h4Index);

    expect(h2Section).toContain('* Normal kritik');
    expect(h3Section).toContain('* AVVISAD_FELAKTIG kritik');
    expect(h4Section).toContain('* MAKULERAD_INAKTUELL kritik');
  });
});
