import { describe, it, expect } from 'vitest';
import { kompileraPrompt } from '../engine/promptCompiler';
import { PromptCompileInput } from '../contracts/pathSchema';

describe('kompileraPrompt - TCK-069B Fail-First Test', () => {
  it('should correctly inject kontextMinne during konstruktion phase', () => {
    const input: any = {
      fas: 'konstruktion',
      uppdrag: 'Test task',
      kontextMinne: [
        {
          typ: 'systemisk_invariant',
          innehåll: 'Invariant content'
        }
      ]
    };

    const result = kompileraPrompt(input);

    expect(result.systemInstruction).toContain('Invariant content');
  });
});
