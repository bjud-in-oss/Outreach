import { describe, it, expect } from 'vitest';
import { skapaBesiktningsport } from '../engine/besiktningsport';
import * as provningsportMod from '../engine/provningsport';

describe('TCK-069B-BESIKTNINGSPORT Fail-First Invariants', () => {
  it('skall kasta fel vid ogiltiga options till skapaBesiktningsport', () => {
    expect(() => {
      skapaBesiktningsport({ inspekterare: 'ej-fn' as any });
    }).toThrow();
  });

  it('skall inte exportera knackaPaPorten från provningsport', () => {
    expect('knackaPaPorten' in provningsportMod).toBe(false);
  });
});
