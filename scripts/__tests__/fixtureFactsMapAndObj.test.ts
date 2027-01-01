import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { countLines, getLineLimitForFile } from '../lib/sizeGate.js';
import { extractTestFixtureFacts } from '../lib/gate3aSyntaxGuard.js';

describe('Factory TDD: extractTestFixtureFacts läser Map-tupler och objektliteraler', () => {
  it('1. extraherar exakta 1-baserade radnummer ur new Map([...]) och objektliteraler utan .join()-dubbletter', () => {
    const code = [
      'const storage = new Map<string, string>([',
      "  ['docs/guide.md', '# Intro\\n\\nText\\n\\n```ts\\n# IGNORE\\nconst x = 1;\\n```\\n\\n## Setup\\nSlut'],",
      ']);',
      'const files = {',
      "  'app/readme.md': '# A\\nrad2\\n## B',",
      '  inlineNote: "rad1\\nrad2\\nrad3",',
      '};',
      "const joined = ['rad1', 'en mycket lång andra rad som överstiger fyrtio tecken här'].join('\\n');",
    ].join('\n');

    const facts = extractTestFixtureFacts(code, 'src/__tests__/transient_TCK-084A.test.ts');
    expect(facts).toContain('• docs/guide.md:');
    expect(facts).toContain('10:## Setup');
    expect(facts).toContain('• app/readme.md:');
    expect(facts).toContain('3:## B');
    expect(facts).toContain('• inlineNote:');
    expect(facts).toContain('• joined:');
    expect(facts).not.toContain('• rad1:');

    const subRel = 'scripts/lib/gate3aAssertionGuard.js';
    expect(countLines(path.resolve(process.cwd(), subRel))).toBeLessThanOrEqual(getLineLimitForFile(subRel));
  });
});
