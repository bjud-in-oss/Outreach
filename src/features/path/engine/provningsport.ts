import { ProvningsportOptions, ProvningsportOptionsSchema, PortResult } from '../contracts/pathSchema';
import { Port } from '../model/types';
import { validateCodeSyntax, runInMemoryTypeCheck } from './inMemoryTypeCheck';
import { inspectTestAlibis } from './alibiInspector';

export function extractCompactErrorSignature(log: string, maxLines = 15): string {
  const cleanLog = log.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
  const lines = cleanLog.split(/\r?\n/).map((l) => l.trim());
  const errorKeywords = [
    'Error',
    'FAIL',
    'Transform failed',
    'SyntaxError',
    'TypeError',
    'ReferenceError',
    'AssertionError',
    'Cannot find package',
    'Failed to resolve import',
    'error TS',
    'Expected:',
    'Received:',
  ];

  const matchedLines = lines.filter((line) =>
    errorKeywords.some((kw) => line.includes(kw))
  );

  const targetCount = Math.max(1, maxLines);

  if (matchedLines.length > 0) {
    return matchedLines.slice(0, targetCount).join('\n');
  }

  const nonEmptyLines = lines.filter((l) => l.length > 0);
  return nonEmptyLines.slice(0, targetCount).join('\n');
}

export function isInvalidFailFirstOutput(output: string): boolean {
  const clean = output.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');

  const hasFatal = /Transform failed|SyntaxError:|ReferenceError:|Cannot find package/i.test(clean);

  const importMatch = clean.match(/Failed to resolve import\s+['"]([^'"]+)['"]/);
  let hasExternalImportFailure = false;
  if (importMatch && importMatch[1]) {
    const importPath = importMatch[1];
    if (!importPath.startsWith('./') && !importPath.startsWith('../') && !importPath.startsWith('/') && !importPath.includes('://')) {
      hasExternalImportFailure = true;
    }
  }

  if (hasFatal || hasExternalImportFailure) {
    return true;
  }

  const hasAllowedError = /AssertionError:|TypeError:\s*.*is not a function/i.test(clean);
  if (hasAllowedError) {
    return false;
  }

  const hasGenericTypeError = /TypeError:/i.test(clean);
  if (hasGenericTypeError) {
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
          orsak: `Syntaxfel i testkod:\n${syntaxResult.errors.join('\n')}`,
          omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
        };
      }

      let alibiResult = inspectTestAlibis(options.testKod, {
        filePath: options.testFilVag,
        minTests: options.minTests,
        requiredCalls: options.requiredCalls,
      });

      if (options.minTests === undefined && !alibiResult.godkand) {
        const remainingViolations = alibiResult.violations.filter(
          (v) => !v.startsWith('Minsta antal testfall ej uppfyllt')
        );
        if (remainingViolations.length < alibiResult.violations.length) {
          alibiResult = {
            ...alibiResult,
            violations: remainingViolations,
            godkand: remainingViolations.length === 0,
            felmeddelande: remainingViolations.length > 0 ? remainingViolations.join('; ') : undefined,
          };
        }
      }

      if (!alibiResult.godkand) {
        return {
          oppnad: false,
          orsak: alibiResult.felmeddelande || 'Alibibrott i testkod',
          omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
        };
      }

      if (options.virtualFiles) {
        const typeCheckResult = runInMemoryTypeCheck(
          { ...options.virtualFiles, [options.testFilVag]: options.testKod },
          {
            targetFiles: [options.testFilVag],
            allowedMissingModules: options.allowedMissingModules,
          }
        );
        if (!typeCheckResult.valid) {
          const typeErrors = typeCheckResult.errors
            .map((e) => `[TS ${e.code === 2353 ? '2339' : e.code}] ${e.message} (line ${e.line})`)
            .join('\n');
          return {
            oppnad: false,
            orsak: `Typfel i testkod:\n${typeErrors}`,
            omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
          };
        }
      }
    }

    const resultat = await options.testExekverare(options.testFilVag);

    if (resultat.passerade === true) {
      return {
        oppnad: false,
        orsak: 'Testet passerade grönt innan källkod implementerats',
        omvandelseKrav: 'KRÄV_RÖTT_TEST',
      };
    }

    const felmeddelande = resultat.felmeddelande || '';
    if (isInvalidFailFirstOutput(felmeddelande)) {
      return {
        oppnad: false,
        orsak: `Ogiltigt Fail-First-fel: ${extractCompactErrorSignature(felmeddelande, 15)}`,
        omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
      };
    }

    if (felmeddelande.toLowerCase().includes(options.forvantatFel.toLowerCase())) {
      return { oppnad: true };
    }

    return {
      oppnad: false,
      orsak: `Testet fallerade av oväntad orsak: ${extractCompactErrorSignature(felmeddelande, 15)}. Förväntade: "${options.forvantatFel}"`,
      omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
    };
  };
}

