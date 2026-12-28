import { describe, it, expect } from 'vitest';
import { buildFas3ReviewInstruction } from '../lib/fas3Review.js';

describe('Factory TDD: Fas 3-instruktion flaggar hårdkodade test-filvägar', () => {
  it('kräver att Fas 3-granskaren fångar hårdkodade test-filvägar i regex/replace', () => {
    const instr = buildFas3ReviewInstruction();
    expect(instr).toMatch(/hårdkodade test-filvägar/i);
  });
});
