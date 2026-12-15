import { describe, it, expect } from 'vitest';
import { 
  ProvningsportOptionsSchema, 
  AvsiktsportOptionsSchema, 
  BidiLiveAdapterConfigSchema 
} from '../contracts/pathSchema';

describe('TCK-069A Zod SSOT Function Validation', () => {
  
  describe('ProvningsportOptionsSchema', () => {
    it('should accept valid options with a function for testExekverare', () => {
      const validOptions = {
        testFilVag: 'src/__tests__/example.test.ts',
        forvantatFel: 'none',
        testExekverare: async () => ({ passed: true, exitCode: 0 }),
        testKod: 'console.log("test");'
      };

      const result = ProvningsportOptionsSchema.safeParse(validOptions);
      expect(result.success).toBe(true);
    });

    it('should reject invalid options when testExekverare is not a function', () => {
      const invalidOptions = {
        testFilVag: 'src/__tests__/example.test.ts',
        forvantatFel: 'none',
        testExekverare: 'not-a-function',
        testKod: 'console.log("test");'
      };

      const result = ProvningsportOptionsSchema.safeParse(invalidOptions);
      expect(result.success).toBe(false);
    });
  });

  describe('AvsiktsportOptionsSchema', () => {
    it('should accept valid options with a function for prompter', () => {
      const validOptions = {
        prompter: async (q: string) => `Answer to: ${q}`,
        beskrivning: 'A prompt interface',
        exempel: 'Example usage'
      };

      const result = AvsiktsportOptionsSchema.safeParse(validOptions);
      expect(result.success).toBe(true);
    });

    it('should reject invalid options when prompter is not a function', () => {
      const invalidOptions = {
        prompter: 123,
        beskrivning: 'A prompt interface',
        exempel: 'Example usage'
      };

      const result = AvsiktsportOptionsSchema.safeParse(invalidOptions);
      expect(result.success).toBe(false);
    });
  });

  describe('BidiLiveAdapterConfigSchema', () => {
    it('should accept valid options with a function for executeTool', () => {
      const validOptions = {
        apiKey: 'secret-key',
        model: 'gemini-3.8-live',
        modality: 'AUDIO',
        maxReconnectAttempts: 6,
        baseBackoffMs: 1000,
        maxJitterMs: 1000,
        executeTool: async () => ({ result: 'success' })
      };

      const result = BidiLiveAdapterConfigSchema.safeParse(validOptions);
      expect(result.success).toBe(true);
    });

    it('should reject invalid options when executeTool is not a function', () => {
      const invalidOptions = {
        executeTool: 'should-be-a-function'
      };

      const result = BidiLiveAdapterConfigSchema.safeParse(invalidOptions);
      expect(result.success).toBe(false);
    });
  });

});
