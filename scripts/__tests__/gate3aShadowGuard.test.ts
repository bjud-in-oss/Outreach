import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { findShadowedRequiredCalls } from '../lib/gate3aSyntaxGuard.js';
import { buildPreFailFirstTestReviewInstruction } from '../lib/fas2TestReview.js';
import { buildGate3aRecoveryPrompt } from '../lib/fas2Loop.js';

describe('Factory TDD: Gate 3a lokal skuggning (anti-shadowing)', () => {
  const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');

  it('1. stoppar lokalt definierade funktioner/klasser utan import men friar riktiga importer och strängar', () => {
    const shadowed = "function skapaPort() { return 1; }\nclass MinKlass {}\nskapaPort();";
    expect(findShadowedRequiredCalls(shadowed, ['skapaPort', 'MinKlass'])).toEqual(['skapaPort', 'MinKlass']);

    const clean = "import { skapaPort } from '../features/path';\nconst s = 'function skapaPort() {}';\nskapaPort();";
    expect(findShadowedRequiredCalls(clean, ['skapaPort'])).toEqual([]);
  });

  it('2. fäller lokalt skuggad funktion i ts.js CLI och täcks av Pre-Lock regel 8 & recovery', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-shad-'));
    try {
      const bad = path.join(tmp, 'bad.test.ts');
      fs.writeFileSync(bad, "import { it, expect } from 'vitest';\nfunction myFn() { return 1; }\nit('a', () => { expect(myFn()).toBe(1); });\n");
      expect(() => execFileSync('node', [tsScript, '--check-alibi', '--file', bad, '--require-calls', 'myFn'], { stdio: 'pipe' })).toThrow();

      const ok = path.join(tmp, 'ok.test.ts');
      fs.writeFileSync(ok, "import { it, expect } from 'vitest';\nimport { myFn } from '../features/path';\nit('a', () => { expect(myFn()).toBe(1); });\n");
      expect(execFileSync('node', [tsScript, '--check-alibi', '--file', ok, '--require-calls', 'myFn'], { encoding: 'utf8' })).toContain('Gate 3a godkänd');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }

    expect(buildPreFailFirstTestReviewInstruction()).toMatch(/8\..*lokal/i);
    expect(buildGate3aRecoveryPrompt('t.test.ts', 'skuggning')).toMatch(/lokala kopior/i);
  });
});
