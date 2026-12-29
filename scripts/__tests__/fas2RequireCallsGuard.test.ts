import { describe, it, expect } from 'vitest';
import { extractRequiredCalls } from '../lib/fas2Loop.js';

describe('Factory TDD: extractRequiredCalls i fas2Loop', () => {
  it('1. snittar mot Exakta Kontrakt och målfil samt blockerar strängexempel', () => {
    const ticket = [
      '## Exakta Kontrakt',
      '```typescript',
      'export function extractPublicExportSignatures(sourceCode: string): string[];',
      'export function nyKravFn(): void;',
      '```',
      '### Regler',
      'Bevara allt.',
      '**Mekanisk Acceptans:**',
      '1. `extractPublicExportSignatures(src)` ska ge `async function exekveraRecept(`.',
      '2. `byggPlan(` och `runStep(` och `Ersätter (SUPERSEDED)` och `äfoo()` ignoreras.',
      '3. Anropa `nyKravFn()` och `parseAcceptanceSection(txt)` och `export function falskFn(`.',
      '## Destruktiva Handlingssteg',
      '- Komprimera.',
    ].join('\n');
    const src = 'export function parseAcceptanceSection(t: string) { return t; }';
    const calls = extractRequiredCalls(ticket, src);
    expect(calls).toContain('extractPublicExportSignatures');
    expect(calls).toContain('nyKravFn');
    expect(calls).toContain('parseAcceptanceSection');
    expect(calls).not.toContain('exekveraRecept');
    expect(calls).not.toContain('byggPlan');
    expect(calls).not.toContain('runStep');
    expect(calls).not.toContain('tter');
    expect(calls).not.toContain('foo');
    expect(calls).not.toContain('falskFn');
  });

  it('2. fallback utan kontrakt kräver verkligt anrop men stoppar blanksteg och å/ä/ö', () => {
    const t = '**Mekanisk Acceptans:**\n1. `minFunktion(x)`, `Ersätter (X)`, `äbar()`, `if (`.\n## Slut';
    expect(extractRequiredCalls(t, '')).toEqual(['minFunktion']);
  });
});
