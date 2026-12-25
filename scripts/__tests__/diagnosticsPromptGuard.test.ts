import { describe, it, expect } from 'vitest';
import { buildDiagnosticsSynthesisInstruction } from '../lib/channelRunner.js';

describe('Factory TDD: 5-Varför Kanal 2 förbjuder påhittade falsifieringsresultat', () => {
  it('kräver prövning mot läst kod, förbjuder påhittade experiment och nämner TESTBUGG', () => {
    const instr = buildDiagnosticsSynthesisInstruction();
    expect(instr).not.toContain('falsifieringsresultatet');
    expect(instr).toMatch(/lästa käll- och testkoden/i);
    expect(instr).toMatch(/hitta ALDRIG på körda experiment/i);
    expect(instr).toContain('TESTBUGG');
  });
});
