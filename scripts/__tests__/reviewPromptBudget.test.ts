import { describe, it, expect } from 'vitest';
import { buildFas3ReviewInstruction } from '../lib/fas3Review.js';
import { buildPreFailFirstTestReviewInstruction } from '../lib/fas2TestReview.js';

describe('Factory TDD: Prosa-stopp (teckenbudget) i granskningsprompter', () => {
  it('håller Fas 3- och Pre-Lock-instruktionerna kompakta utan engångsfraser', () => {
    const fas3 = buildFas3ReviewInstruction();
    const preLock = buildPreFailFirstTestReviewInstruction();

    expect(fas3).not.toMatch(/hårdkodade test-filvägar/i);
    expect(fas3.length).toBeLessThanOrEqual(1100);
    expect(preLock.length).toBeLessThanOrEqual(2100);
  });
});
