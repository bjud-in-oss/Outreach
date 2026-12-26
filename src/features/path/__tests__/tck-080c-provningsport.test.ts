import { describe, it, expect } from 'vitest';
import {
  skapaProvningsport,
  isInvalidFailFirstOutput,
  extractCompactErrorSignature,
} from '../engine/provningsport';
import { ProvningsportOptionsSchema } from '../contracts/pathSchema';

describe('TCK-080C-PROVNINGSPORT Trestegs RAM-förkontroll och Fail-First', () => {
  describe('Mekanisk Acceptans 1: Schemavalidering, syntax och alibispärr', () => {
    it('ska kasta valideringsfel när testExekverare inte är en funktion', () => {
      const invalidOptions = {
        testFilVag: '/mock/path.test.ts',
        forvantatFel: 'AssertionError',
        testExekverare: 'inte en funktion' as unknown,
      };

      expect(() => ProvningsportOptionsSchema.parse(invalidOptions)).toThrow();

      const port = skapaProvningsport(invalidOptions as any);
      expect(port).toBeDefined();
    });

    it('ska stoppa porten vid trasig TypeScript-syntax utan att anropa testExekverare', async () => {
      let executed = false;
      const options = {
        testFilVag: '/mock/broken_syntax.test.ts',
        forvantatFel: 'AssertionError',
        testKod: 'const broken = ;',
        testExekverare: async (vag: string) => {
          executed = true;
          return { passed: false, passerade: false, felmeddelande: 'Syntax fel' };
        },
      };

      const port = skapaProvningsport(options);
      const resultat = await port({});

      expect(resultat.oppnad).toBe(false);
      expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
      expect(executed).toBe(false);
    });

    it('ska stoppa porten vid AST-alibibrott utan att anropa testExekverare', async () => {
      let executed = false;
      const options = {
        testFilVag: '/mock/alibi_brutit.test.ts',
        forvantatFel: 'AssertionError',
        testKod: 'it("bad test", () => { const x = "a" as any; });',
        minTests: 1,
        testExekverare: async (vag: string) => {
          executed = true;
          return { passed: false, passerade: false, felmeddelande: 'Alibibrott' };
        },
      };

      const port = skapaProvningsport(options);
      const resultat = await port({});

      expect(resultat.oppnad).toBe(false);
      expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
      expect(executed).toBe(false);
    });
  });

  describe('Mekanisk Acceptans 2: In-memory typkontroll före ADR-019-låsning', () => {
    it('ska stoppa porten när testkod läser påhittat fält på HostSession', async () => {
      let executed = false;
      const virtualFiles = {
        '/mock/session.ts': 'export interface HostSession { phone: string; expiresAtMs: number; }',
      };
      
      const testKod = "import { it, expect } from 'vitest'; import { HostSession } from './session'; it('should fail typecheck', () => { const session: HostSession = { phone: '0700000000', expiresAtMs: 123456 }; console.log(session.authenticatedAtMs); });";

      const options = {
        testFilVag: '/mock/typed_session.test.ts',
        forvantatFel: 'AssertionError',
        testKod,
        virtualFiles,
        allowedMissingModules: ['vitest'],
        testExekverare: async (vag: string) => {
          executed = true;
          return { passed: false, passerade: false, felmeddelande: 'Type error' };
        },
      };

      const port = skapaProvningsport(options);
      const resultat = await port({});

      expect(resultat.oppnad).toBe(false);
      expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
      expect(resultat.orsak).toContain('2339');
      expect(executed).toBe(false);
    });

    it('ska gå vidare till testExekverare när typkontroll är korrekt', async () => {
      let executed = false;
      const virtualFiles = {
        '/mock/session.ts': 'export interface HostSession { phone: string; expiresAtMs: number; }',
      };
      
      const testKod = "import { it, expect } from 'vitest'; import { HostSession } from './session'; it('should pass typecheck', () => { const session: HostSession = { phone: '0700000000', expiresAtMs: 123456 }; expect(session.phone).toBe('0700000000'); });";

      const options = {
        testFilVag: '/mock/valid_session.test.ts',
        forvantatFel: 'AssertionError',
        testKod,
        virtualFiles,
        allowedMissingModules: ['vitest'],
        testExekverare: async (vag: string) => {
          executed = true;
          return { passed: false, passerade: false, felmeddelande: 'AssertionError: expected false to be true' };
        },
      };

      const port = skapaProvningsport(options);
      const resultat = await port({});

      expect(resultat.oppnad).toBe(true);
      expect(executed).toBe(true);
    });
  });

  describe('Mekanisk Acceptans 3: Skärpt Fail-First för externa paket och blandade TypeError', () => {
    it('ska identifiera ogiltiga Fail-First utfall korrekt', () => {
      expect(isInvalidFailFirstOutput('Failed to resolve import "okant-externt-paket"')).toBe(true);
      expect(isInvalidFailFirstOutput('Fristående TypeError: Cannot read properties of undefined')).toBe(true);
    });

    it('ska tillåta saknade lokala relativa moduler', () => {
      expect(isInvalidFailFirstOutput('Failed to resolve import "../engine/ny"')).toBe(false);
    });

    it('ska tillåta blandad TypeError med AssertionError eller is not a function', () => {
      const output = 'TypeError: runStep is not a function\nTypeError: Cannot read properties of undefined';
      expect(isInvalidFailFirstOutput(output)).toBe(false);
    });

    it('ska stänga porten för extern bare-specifier import', async () => {
      let executed = false;
      const options = {
        testFilVag: '/mock/extern.test.ts',
        forvantatFel: 'AssertionError',
        testExekverare: async (vag: string) => {
          executed = true;
          return { passed: false, passerade: false, felmeddelande: 'Failed to resolve import "okant-externt-paket"' };
        },
      };

      const port = skapaProvningsport(options);
      const resultat = await port({});

      expect(resultat.oppnad).toBe(false);
      expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
    });
  });

  describe('Mekanisk Acceptans 4: Kompakt felsignatur vid oväntat Fail-First-avslag', () => {
    it('ska extrahera kompakt felsignatur från lång logg och stänga porten', () => {
      const lines = [
        'FAIL /mock/long.test.ts',
        'Error: Ovantat byggfel',
        '    at Object.<anonymous> (/mock/long.test.ts:10:5)',
        '    at Module._compile (node:internal/modules/cjs/loader:1254:14)',
        '    at Object.Module._extensions..js (node:internal/modules/cjs/loader:1308:10)',
        '    at Module.load (node:internal/modules/cjs/loader:1117:32)',
        '    at Function.executeUserEntryPoint [as runMain] (node:internal/modules/cjs/loader:958:12)',
        '    at node:internal/main/run_main_module:17:47',
        '',
        'Test Files: 1 failed (1 total)',
        'Tests:       1 failed (1 total)',
        'Start at:    07:00:00',
        'Duration:    1.23s',
      ];
      const log = lines.join('\n');
      const sig = extractCompactErrorSignature(log, 15);
      
      expect(sig).toContain('Error: Ovantat byggfel');
    });

    it('ska stänga porten när testExekverare returnerar lång oväntad logg', async () => {
      const longLog = Array.from({ length: 30 }, (_, i) => `Line ${i + 1}: stacktrace info`).join('\n');
      const options = {
        testFilVag: '/mock/stacktrace.test.ts',
        forvantatFel: 'AssertionError',
        testExekverare: async (vag: string) => {
          return { passed: false, passerade: false, felmeddelande: longLog };
        },
      };

      const port = skapaProvningsport(options);
      const resultat = await port({});

      expect(resultat.oppnad).toBe(false);
      expect(resultat.omvandelseKrav).toBe('ÅTGÄRDA_TESTSYNTAX');
      expect(resultat.orsak).toBeDefined();
      expect(resultat.orsak?.length).toBeLessThan(1000);
    });
  });
});
