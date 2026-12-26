import { it, expect, describe } from 'vitest';
import { 
  skapaProvningsport, 
  isInvalidFailFirstOutput, 
  extractCompactErrorSignature 
} from '../engine/provningsport';
import { ProvningsportOptionsSchema } from '../contracts/pathSchema';

describe('TCK-080C3 Provningsport hermetisk test', () => {

  it('punkt 1: kastar synkront vid ogiltigt schema, stoppar trasig syntax och alibibrott', async () => {
    expect(() => skapaProvningsport({ invalid: true } as any)).toThrow();

    let executed = false;
    
    const portBrokenSyntax = skapaProvningsport({
      testFilVag: 'test-broken.ts',
      forvantatFel: 'syntax',
      testExekverare: async (filePath: string) => {
        executed = true;
        return { passersade: false, felmeddelande: 'ok' };
      },
      testKod: 'const broken = ;'
    });
    
    const resSyntax = await portBrokenSyntax({});
    expect(resSyntax.oppnad).toBe(false);
    expect(resSyntax.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(executed).toBe(false);

    executed = false;
    const portAlibi = skapaProvningsport({
      testFilVag: 'test-alibi.ts',
      forvantatFel: 'alibi',
      testExekverare: async (filePath: string) => {
        executed = true;
        return { passersade: false, felmeddelande: 'ok' };
      },
      testKod: 'it("bad", () => { const x = "a" as any; });'
    });
    
    const resAlibi = await portAlibi({});
    expect(resAlibi.oppnad).toBe(false);
    expect(resAlibi.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(executed).toBe(false);
  });

  it('punkt 2: in-memory typkontroll och ADR-019 gränsdragning', async () => {
    let executed = false;

    const portBadType = skapaProvningsport({
      testFilVag: 'test-type.ts',
      forvantatFel: 'typfel',
      testExekverare: async (filePath: string) => {
        executed = true;
        return { passersade: false, felmeddelande: 'ok' };
      },
      testKod: `import { it } from 'vitest'; it('sub', () => { const session = { phone: '0701234567', expiresAtMs: 1000 }; console.log(session.authenticatedAtMs); });`,
      virtualFiles: {
        'HostSession': 'export interface HostSession { phone: string; expiresAtMs: number; }'
      },
      allowedMissingModules: ['vitest']
    });
    
    const resBadType = await portBadType({});
    expect(resBadType.oppnad).toBe(false);
    expect(resBadType.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(resBadType.orsak).toContain('2339');
    expect(executed).toBe(false);

    executed = false;
    const portGoodType = skapaProvningsport({
      testFilVag: 'test-type-ok.ts',
      forvantatFel: 'AssertionError',
      testExekverare: async (filePath: string) => {
        executed = true;
        return { passersade: false, felmeddelande: 'AssertionError: fail' };
      },
      testKod: `import { expect, it } from 'vitest'; it('sub', () => { const session = { phone: '0701234567', expiresAtMs: 1000 }; expect(session.phone).toBe('0701234567'); });`,
      virtualFiles: {
        'HostSession': 'export interface HostSession { phone: string; expiresAtMs: number; }'
      },
      allowedMissingModules: ['vitest']
    });
    
    const resGoodType = await portGoodType({});
    expect(resGoodType.oppnad).toBe(true);
    expect(executed).toBe(true);
  });

  it('punkt 3: skärpt fail-first för externa paket och blandade typer', async () => {
    const outA = `Failed to resolve import "okant-externt-paket"`;
    expect(isInvalidFailFirstOutput(outA)).toBe(true);

    const outB = `Failed to resolve import "../engine/ny"`;
    expect(isInvalidFailFirstOutput(outB)).toBe(false);

    const portB = skapaProvningsport({
      testFilVag: 'test-b.ts',
      forvantatFel: 'resolve',
      testExekverare: async (filePath: string) => ({ passersade: false, felmeddelande: outB })
    });
    expect((await portB({})).oppnad).toBe(true);

    const outC = `TypeError: Cannot read properties of undefined`;
    expect(isInvalidFailFirstOutput(outC)).toBe(true);

    const outD = `TypeError: Cannot read properties of undefined\nTypeError: runStep is not a function`;
    expect(isInvalidFailFirstOutput(outD)).toBe(false);

    const portD = skapaProvningsport({
      testFilVag: 'test-d.ts',
      forvantatFel: 'runstep',
      testExekverare: async (filePath: string) => ({ passersade: false, felmeddelande: outD })
    });
    expect((await portD({})).oppnad).toBe(true);
  });

  it('punkt 4: ANSI strippning, kompakt felsignatur och fail-first matchning', async () => {
    const rawLog = [
      '\u001b[31mFAIL\u001b[0m',
      'Error: Ovantat byggfel',
      'at Object.<anonymous> (test.ts:1:1)',
      'at Module._compile (internal/modules/cjs/loader.js:1085:14)',
      'at Object.Module._extensions..js (internal/modules/cjs/loader.js:1135:10)',
      'at Module.load (internal/modules/cjs/loader.js:975:32)',
      'at Function.Module._load (internal/modules/cjs/loader.js:835:12)',
      'at Function.executeUserEntryPoint [as runMain] (internal/modules/run_main.js:77:12)',
      'at internal/main/run_main_line.js:47:45',
      'at internal/main/run_main_line.js:48:3',
      'stack line 1',
      'stack line 2',
      'stack line 3',
      'stack line 4',
      'stack line 5',
      'stack line 6',
      'stack line 7',
      'stack line 8',
      'stack line 9',
      'stack line 10',
      'stack line 11',
      'stack line 12',
      'stack line 13',
      'stack line 14',
      'stack line 15'
    ].join('\n');

    const sig = extractCompactErrorSignature(rawLog, 15);
    expect(sig).not.toContain('\u001b');
    const lines = sig.split('\n');
    expect(lines.length).toBeLessThanOrEqual(15);
    expect(lines[0].toLowerCase()).toContain('fail');
    expect(lines[1]).toContain('Error: Ovantat byggfel');

    const port = skapaProvningsport({
      testFilVag: 'test-ansi.ts',
      forvantatFel: 'AssertionError',
      testExekverare: async (filePath: string) => ({ passersade: false, felmeddelande: rawLog })
    });
    
    const res = await port({});
    expect(res.oppnad).toBe(false);
    expect(res.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    expect(res.orsak).not.toContain('\u001b');
  });

});
