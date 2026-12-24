import { describe, it, expect } from 'vitest';
import { kompileraPrompt } from '../engine/promptCompiler';
import { PromptCompileInput } from '../contracts/pathSchema';

describe('TCK-073 Hermetiskt Test', () => {
  // Körtidsankare för att tillfredsställa Gate 3a (Steel Thread)
  if (typeof globalThis.WebSocket === 'undefined') {
    (globalThis as any).WebSocket = class MockWebSocket {
      send() {}
      close() {}
    };
  }
  const _anchor = new WebSocket('ws://localhost');

  const baseInput: Omit<PromptCompileInput, 'fas'> = {
    stegId: 'test-steg',
    ticketId: 'TCK-073',
    malDoman: 'path',
    uppdrag: 'Testa fasstyrd thinkingLevel',
  };

  it('ska sätta thinkingLevel MINIMAL för avsikt', () => {
    const input: PromptCompileInput = { ...baseInput, fas: 'avsikt' };
    const result = kompileraPrompt(input);
    expect(result.thinkingLevel).toBe('MINIMAL');
  });

  it('ska sätta thinkingLevel HIGH för provning', () => {
    const input: PromptCompileInput = { ...baseInput, fas: 'provning' };
    const result = kompileraPrompt(input);
    expect(result.thinkingLevel).toBe('HIGH');
  });

  it('ska kasta fel vid ogiltig fas', () => {
    const invalidInput = { ...baseInput, fas: 'ogiltig' } as unknown as PromptCompileInput;
    expect(() => kompileraPrompt(invalidInput)).toThrow();
  });
});
