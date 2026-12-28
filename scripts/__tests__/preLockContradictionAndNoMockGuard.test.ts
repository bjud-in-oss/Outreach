import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import { buildPreFailFirstTestReviewInstruction } from '../lib/fas2TestReview.js';

describe('Factory TDD: Pre-Lock bevarandekrav/rubriker & Steg 3a vi.mock-förbud', () => {
  it('1. Pre-Lock flaggar .not.toContain mot bevarandekrav och påhittade rubriker i .toContain', () => {
    const instr = buildPreFailFirstTestReviewInstruction();
    expect(instr).toMatch(/\.not\.toContain/i);
    expect(instr).toMatch(/påhittade rubriker|etiketter/i);
  });

  it('2. Steg 3a startprompt förbjuder vi.mock och declare module redan på försök 1', () => {
    const src = fs.readFileSync('scripts/lib/fas2Loop.ts', 'utf8');
    const line = src.split('\n').find((l) => l.includes('const initTestPrompt')) || '';
    expect(line).toContain('vi.mock');
    expect(line).toContain('declare module');
  });
});
