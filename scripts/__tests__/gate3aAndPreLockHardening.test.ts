import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { shouldResetIdleTimer } from '../lib/liveModelPolicy.js';
import {
  buildPreFailFirstTestReviewInstruction,
  buildPreFailFirstTestReviewContext,
  extractNeighborSignatures,
} from '../lib/fas2TestReview.js';
import { buildTestStageAnchor } from '../lib/fas2Loop.js';

describe('Factory TDD: Gate 3a as any, trimmad idleTimer & grannkontrakt i Pre-Lock', () => {
  const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');

  it('1. stoppar as any/<any> i testkod men godkänner as never och strängliteral', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate3a-any-'));
    try {
      const bad = path.join(tmp, 'bad.test.ts');
      fs.writeFileSync(bad, "import { it, expect } from 'vitest';\nit('a', () => { const x = ({} as any); expect(x).toBeDefined(); });\n");
      expect(() => execFileSync('node', [tsScript, '--check-alibi', '--file', bad], { stdio: 'pipe' })).toThrow();

      const good = path.join(tmp, 'good.test.ts');
      fs.writeFileSync(good, "import { it, expect } from 'vitest';\nit('ok', () => { const s = 'x as any'; const n = 'bad' as never; expect(s.length + String(n).length).toBeGreaterThan(0); });\n");
      expect(execFileSync('node', [tsScript, '--check-alibi', '--file', good], { encoding: 'utf8' })).toContain('Gate 3a godkänd');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });

  it('2. nollställer inte idleTimer på blanktecken eller rena kontrolltaggar', () => {
    expect(shouldResetIdleTimer({}, '   \n\t ')).toBe(false);
    expect(shouldResetIdleTimer({}, '</s><ctrl0>')).toBe(false);
    expect(shouldResetIdleTimer({ serverContent: { outputTranscription: { text: '  </s> ' } } })).toBe(false);
    expect(shouldResetIdleTimer({}, 'Riktig text')).toBe(true);
  });

  it('3. extraherar domänens grannkontrakt och ger dem + målfiler till Steg 3a och Pre-Lock', () => {
    const sigs = extractNeighborSignatures(process.cwd(), 'path', ['src/features/path/engine/provningsport.ts']);
    expect(sigs).toContain('PortNekadError');
    expect(sigs).toContain('omvandelseKrav');
    expect(sigs).toContain('passerade: boolean');

    const anchor = buildTestStageAnchor('KONTRAKT', '--- m.ts ---\nexport const m = 1;', sigs);
    expect(anchor).toContain('GRANNKONTRAKT');
    expect(anchor).toContain('PortNekadError');

    const ctx = buildPreFailFirstTestReviewContext(anchor, 't.test.ts', "it('a', () => {});", { hardErrors: [], advisoryWarnings: [] });
    expect(ctx).toContain('GRANNKONTRAKT');
    expect(ctx).toContain('PortNekadError');
    expect(anchor).toContain('export const m = 1;');
    expect(ctx).not.toContain('BEFINTLIGA MÅLFILER');
    expect(buildPreFailFirstTestReviewInstruction()).toMatch(/7\..*Error-klass|ReferenceError/i);
  });
});
