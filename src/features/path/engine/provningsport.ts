import { ProvningsportOptions, Port, PortResult } from '../model/types';
import { ProvningsportOptionsSchema, CallableFnSchema } from '../contracts/pathSchema';
import { validateCodeSyntax, runInMemoryTypeCheck } from './inMemoryTypeCheck';
import { inspectTestAlibis } from './alibiInspector';
import {
  PreFailFirstGranskare,
  PreFailFirstReviewResultSchema,
  findUnawaitedAsyncAssertionLines,
  findGlobalMutationLines,
} from './preFailFirstReview';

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
    lower.includes('syntaxerror:') ||
    lower.includes('referenceerror:') ||
    lower.includes('cannot find package') ||
    lower.includes('module not found');

  const importMatch = clean.match(/failed to resolve import\s+['"]([^'"]+)['"]/i);
  if (importMatch) {
    const specifier = importMatch[1];
    if (!specifier.startsWith('./') && !specifier.startsWith('../') && !specifier.startsWith('/')) {
      return true;
    }
    return false;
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

export function skapaProvningsport(
  options: ProvningsportOptions & { semantiskGranskare?: PreFailFirstGranskare },
  semantiskGranskareParam?: PreFailFirstGranskare
): Port {
  const semantiskGranskare = semantiskGranskareParam ?? options.semantiskGranskare;
  ProvningsportOptionsSchema.parse(options);
  if (semantiskGranskare !== undefined) {
    CallableFnSchema.parse(semantiskGranskare);
  }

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
      if (!alibiResult.godkand) {
        return {
          oppnad: false,
          orsak: alibiResult.felmeddelande,
          omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
        };
      }

      const unawaitedLines = findUnawaitedAsyncAssertionLines(options.testKod, options.testFilVag);
      if (unawaitedLines.length > 0) {
        return {
          oppnad: false,
          orsak: `Oavvaktade async-anrop på rad: ${unawaitedLines.join(', ')}`,
          omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
        };
      }

      const mutLines = findGlobalMutationLines(options.testKod, options.testFilVag);
      if (mutLines.length > 0) {
        return {
          oppnad: false,
          orsak: `Global mutation detekterad på rad: ${mutLines.join(', ')}`,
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
            orsak: 'Typfel i testkod: ' + checkResult.errors.map((e) => '[TS' + e.code + '] ' + e.message).join('; '),
            omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
          };
        }
      }

      if (semantiskGranskare) {
        try {
          const rawRes = await semantiskGranskare({
            testFilVag: options.testFilVag,
            testKod: options.testKod,
            tsFel: [],
          });
          const res = PreFailFirstReviewResultSchema.parse(rawRes);
          if (!res.godkand || (res.fynd && res.fynd.length > 0)) {
            const kategori = res.fynd && res.fynd.length > 0 ? String(res.fynd[0].kategori) : 'UKÄNT_KATEGORIBROTT';
            const radnummer = res.fynd && res.fynd.length > 0 ? res.fynd[0].radnummer : 0;
            return {
              oppnad: false,
              orsak: `Semantisk granskning avböjd: ${kategori} på rad ${radnummer}`,
              omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
            };
          }
        } catch (err) {
          return {
            oppnad: false,
            orsak: `Kritiskt fel i semantisk granskare: ${err instanceof Error ? err.message : String(err)}`,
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

