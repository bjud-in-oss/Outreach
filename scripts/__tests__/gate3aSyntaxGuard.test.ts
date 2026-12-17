import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execFileSync } from 'child_process';
import { validateTestFileSyntax } from '../lib/gate3aSyntaxGuard';

describe('gate3aSyntaxGuard Factory TDD', () => {
  it('should detect syntax errors in broken TS and JS files in memory', () => {
    const brokenTs = `
      describe('broken', () => {
        it('fails', () => {
          expect(true).toBe(true);
        // missing closing brace
      });
    `;
    const resTs = validateTestFileSyntax(brokenTs, 'broken.test.ts');
    expect(resTs.valid).toBe(false);
    expect(resTs.errors.length).toBeGreaterThan(0);

    const brokenJs = `
      console.error('x'):
    `;
    const resJs = validateTestFileSyntax(brokenJs, 'broken.js');
    expect(resJs.valid).toBe(false);
    expect(resJs.errors.length).toBeGreaterThan(0);
  });

  it('should pass valid TS and JS files in memory', () => {
    const validTs = `
      import { describe, it, expect } from 'vitest';
      import { val } from '../features/framtida_doman';
      describe('valid', () => {
        it('works', () => {
          const x = { a: 1 } as const;
          expect(x.a).toBe(1);
        });
      });
    `;
    const resTs = validateTestFileSyntax(validTs, 'valid.test.ts');
    expect(resTs.errors).toEqual([]);
    expect(resTs.valid).toBe(true);

    const validJs = `
      export function hello() {
        return "world";
      }
    `;
    const resJs = validateTestFileSyntax(validJs, 'valid.js');
    expect(resJs.errors).toEqual([]);
    expect(resJs.valid).toBe(true);
  });

  it('should fail CLI check when file has syntax errors', () => {
    const tmpDir = os.tmpdir();
    const tmpFile = path.join(tmpDir, 'syntax_fail_' + Date.now() + '.test.ts');
    fs.writeFileSync(tmpFile, 'invalid typescript syntax here >>> {', 'utf-8');

    try {
      const tsScript = path.resolve(process.cwd(), 'scripts/drivers/ts.js');
      execFileSync('node', [tsScript, '--check-alibi', '--file', tmpFile], { encoding: 'utf-8' });
      expect.unreachable('Should have thrown due to exit code 1');
    } catch (err: any) {
      expect(err.status).toBe(1);
      const output = err.stdout + err.stderr;
      expect(output).toContain('❌ GATE 3a BROTT (SYNTAXFEL)');
    } finally {
      if (fs.existsSync(tmpFile)) {
        fs.unlinkSync(tmpFile);
      }
    }
  });
});
