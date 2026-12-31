import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { countLines, getLineLimitForFile } from '../lib/sizeGate.js';
import {
  extractTestFixtureFacts,
  detectAssertionStripping,
  findNoOpExpectLines,
} from '../lib/gate3aSyntaxGuard.js';

describe('Factory TDD: gate3aSyntaxGuard.js håller radgränsen och re-exporterar guards', () => {
  it('håller gate3aSyntaxGuard.js och eventuell klyvd modul under 250 rader', () => {
    const rel = 'scripts/lib/gate3aSyntaxGuard.js';
    expect(countLines(path.resolve(process.cwd(), rel))).toBeLessThanOrEqual(getLineLimitForFile(rel));
    const sub = 'scripts/lib/gate3aAssertionGuard.js';
    expect(countLines(path.resolve(process.cwd(), sub))).toBeLessThanOrEqual(getLineLimitForFile(sub));
  });

  it('bevarar re-exporter för fixture-fakta, assertion-strippning och no-op expect', () => {
    const facts = extractTestFixtureFacts("const sample = 'rad1\\nrad2';\n");
    expect(facts).toContain('sample');
    const strip = detectAssertionStripping("it('a', () => { expect(1).toBe(1); expect(2).toBe(2); });", "it('a', () => {});");
    expect(strip.stripped).toBe(true);
    expect(findNoOpExpectLines("expect(() => 1).toBeTruthy();\nexpect(1).toBe;")).toEqual([1, 2]);
  });
});
