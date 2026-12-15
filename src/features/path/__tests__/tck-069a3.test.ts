import { describe, it, expect } from 'vitest';
import { CallableFnSchema } from '../contracts/pathSchema';

describe('CallableFnSchema', () => {
  it('should validate functions successfully', () => {
    const validFn = () => 'test';
    const result = CallableFnSchema.safeParse(validFn);
    expect(result.success).toBe(true);
  });

  it('should reject non-functions', () => {
    const invalidValues = [
      'not a function',
      123,
      true,
      { not: 'a function' },
      ['not', 'a', 'function'],
      null,
      undefined,
    ];

    for (const val of invalidValues) {
      const result = CallableFnSchema.safeParse(val);
      expect(result.success).toBe(false);
    }
  });

  it('should allow casting and execution of valid functions', () => {
    const fn = (a: number, b: number) => a + b;
    const result = CallableFnSchema.parse(fn);
    
    expect(typeof result).toBe('function');
    expect(result(5, 10)).toBe(15);
  });
});
