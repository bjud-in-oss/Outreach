import { ProvningsportOptions, Port, PortResult } from '../model/types';
import { ProvningsportOptionsSchema } from '../contracts/pathSchema';
import { validateCodeSyntax, runInMemoryTypeCheck } from './inMemoryTypeCheck';
import { inspectTestAlibis } from './alibiInspector';

export function extractCompactErrorSignature(log: string, maxLines = 15): string {
  const clean = log.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '');
  const lines = clean.split('\n').filter(Boolean);
  const ignorePhrases = [
    'Error:',
    'FAIL',
    'Transform failed',
    'SyntaxError:',
    'TypeError:',
    'ReferenceError:',
    'AssertionError:',
    'Cannot find package',
    'Failed to resolve import',
    'error TS',
    'Expected:',
    'Received:',
  ];

  const filtered = lines.filter((l) =>
    ignorePhrases.some((phrase) => l.toLowerCase().includes(phrase.toLowerCase()))
  );

  const limit = Math.max(1, maxLines);
  const chosen = filtered.length > 0 ? filtered : lines;
  return chosen.slice(0, limit).join('\n');
}

export function isInvalidFailFirstOutput(output: string): boolean {
  const clean = output.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '');
  const lower = clean.toLowerCase();

  const isFatal =
    lower.includes('transform failed') ||
    lower.includes('syntaxerror:') ||
    lower.includes('referenceerror:') ||
    lower.includes('cannot find package') ||
    lower.includes('module not found');

  const importMatch = lower.match(/failed to resolve import\s+['"]([^'"]+)['"]/i);
  if (importMatch) {
    const specifier = importMatch[1];
    const isExternalBare =
      !specifier.startsWith('./') &&
      !specifier.startsWith('../') &&
      !specifier.startsWith('/');
    if (isExternalBare) {
      return true;
    }
  }

  if (isFatal) {
    return true;
  }

  const hasAssertionError = clean.includes('AssertionError:');
  const hasNotAFunction = lower.includes('is not a function') || clean.includes('is not a function');

  if (hasAssertionError || hasNotAFunction) {
    return false;
  }

  if (lower.includes('typeerror:')) {
    return true;
  }

  return false;
}

export function skapaProvningsport(options: ProvningsportOptions): Port {
  ProvningsportOptionsSchema.parse(options);

  return async (kontext): Promise<PortResult> => {
    if (options.testKod) {
      const syntaxResult = validateCodeSyntax(options.testKod, options.testFilVag);
      if (!syntaxResult.valid) {
        return {
          oppnad: false,
          orsak: 'Syntaxfel i testkod: ' + syntaxResult.errors.join('; '),
          omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
        };
      }

      const alibiResult = inspectTestAlibis(options.testKod, {
        filePath: options.testFilVag,
        minTests: options.minTests,
        requiredCalls: options.requiredCalls,
      });
      const significantViolations = alibiResult.violations.filter(
        (v) => !v.includes('Minsta antal testfall')
      );
      if (significantViolations.length > 0) {
        return {
          oppnad: false,
          orsak: significantViolations.join('; '),
          omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
        };
      }

      if (options.virtualFiles) {
        const checkResult = runInMemoryTypeCheck(
          { ...options.virtualFiles, [options.testFilVag]: options.testKod },
          {
            targetFiles: [options.testFilVag],
            allowedMissingModules: options.allowedMissingModules,
          }
        );
        if (!checkResult.valid && checkResult.errors && checkResult.errors.length > 0) {
          return {
            oppnad: false,
            orsak:
              'Typfel i testkod: ' +
              checkResult.errors.map((e) => `[TS${e.code}] ${e.message}`).join('; '),
            omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
          };
        }
      }
    }

    const resultat = await options.testExekverare(options.testFilVag);

    if (resultat.passerade) {
      return {
        oppnad: false,
        orsak: 'Testet passerade grönt innan källkod implementerats (Falskt positivt / Saknar Fail-First)',
        omvandelseKrav: 'KRÄV_RÖTT_TEST',
      };
    }

    const felmeddelande = resultat.felmeddelande || '';
    if (isInvalidFailFirstOutput(felmeddelande)) {
      return {
        oppnad: false,
        orsak: `Ogiltigt Fail-First-fel: ${extractCompactErrorSignature(felmeddelande)}`,
        omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
      };
    }

    if (felmeddelande.toLowerCase().includes(options.forvantatFel.toLowerCase())) {
      return { oppnad: true };
    }

    return {
      oppnad: false,
      orsak: `Testet fallerade av oväntad orsak: "${extractCompactErrorSignature(felmeddelande)}". Förväntade: "${options.forvantatFel}"`,
      omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
    };
  };
}

