import { ProvningsportOptions, Port, PortResult } from '../model/types';
import { ProvningsportOptionsSchema } from '../contracts/pathSchema';
import { validateCodeSyntax, runInMemoryTypeCheck } from './inMemoryTypeCheck';
import { inspectTestAlibis } from './alibiInspector';

export function extractCompactErrorSignature(log: string | undefined | null, maxLines: number = 15): string {
  if (typeof log !== 'string' || !log) {
    return '';
  }
  const clean = log.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
  const lines = clean.split('\n').map(l => l.trim()).filter(l => l.length > 0);

  const keywords = [
    'error', 'fail', 'transform failed', 'syntaxerror', 'typeerror',
    'referenceerror', 'assertionerror', 'cannot find package',
    'failed to resolve import', 'error ts', 'expected:', 'received:'
  ];

  const matchingLines: string[] = [];
  for (const line of lines) {
    const lowerLine = line.toLowerCase();
    if (keywords.some(kw => lowerLine.includes(kw))) {
      matchingLines.push(line);
    }
  }

  const limit = Math.min(maxLines, 15);
  if (matchingLines.length > 0) {
    return matchingLines.slice(0, limit).join('\n');
  }

  return lines.slice(0, limit).join('\n');
}

export function isInvalidFailFirstOutput(output: string): boolean {
  if (!output) return false;
  const clean = output.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
  const lower = clean.toLowerCase();

  if (lower.includes('transform failed') ||
      lower.includes('syntaxerror:') ||
      lower.includes('referenceerror:') ||
      lower.includes('cannot find package')) {
    return true;
  }

  const match = clean.match(/(?:failed to resolve import|cannot find module)\s+["']([^"']+)["']/i);
  if (match) {
    const modPath = match[1];
    if (!modPath.startsWith('./') && !modPath.startsWith('../') && !modPath.startsWith('/') && !modPath.startsWith('http://') && !modPath.startsWith('https://')) {
      return true;
    }
  }

  if (lower.includes('assertionerror:') || /typeerror:.*is not a function/i.test(clean)) {
    return false;
  }

  if (lower.includes('typeerror:')) {
    return true;
  }

  return false;
}

export function skapaProvningsport(options: ProvningsportOptions): Port {
  const parseResult = ProvningsportOptionsSchema.safeParse(options);
  if (!parseResult.success) {
    return async () => ({
      oppnad: false,
      orsak: `Ogiltiga alternativ för provningsport: ${parseResult.error.message}`,
      omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
    });
  }

  const validOptions = parseResult.data;

  return async (kontext): Promise<PortResult> => {
    if (validOptions.testKod) {
      const syntaxResult = validateCodeSyntax(validOptions.testKod, validOptions.testFilVag);
      if (!syntaxResult.valid) {
        return {
          oppnad: false,
          orsak: `Syntaxfel i testkod: ${syntaxResult.errors.join('; ')}`,
          omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
        };
      }

      const alibiResult = inspectTestAlibis(validOptions.testKod, {
        filePath: validOptions.testFilVag,
        minTests: validOptions.minTests,
        requiredCalls: validOptions.requiredCalls,
      });
      if (!alibiResult.godkand) {
        return {
          oppnad: false,
          orsak: alibiResult.felmeddelande || 'Testet bröt mot arkitektoniska alibin',
          omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
        };
      }
    }

    if (validOptions.testKod && validOptions.virtualFiles) {
      const typeResult = runInMemoryTypeCheck(
        { ...validOptions.virtualFiles, [validOptions.testFilVag]: validOptions.testKod },
        { targetFiles: [validOptions.testFilVag], allowedMissingModules: validOptions.allowedMissingModules }
      );
      if (!typeResult.valid) {
        const formattedErrors = typeResult.errors.map(e => `[TS${e.code}] ${e.message}`).join('; ');
        return {
          oppnad: false,
          orsak: `Typfel i testkod: ${formattedErrors}`,
          omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
        };
      }
    }

    const resultat = await validOptions.testExekverare(validOptions.testFilVag);

    if (resultat.passerade === true) {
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
        orsak: 'Ogiltigt Fail-First-fel: ' + extractCompactErrorSignature(felmeddelande),
        omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
      };
    }

    if (felmeddelande.toLowerCase().includes(options.forvantatFel.toLowerCase())) {
      return { oppnad: true };
    }

    return {
      oppnad: false,
      orsak: `Testet fallerade av oväntad orsak: ${extractCompactErrorSignature(felmeddelande)}. Förväntade: "${options.forvantatFel}"`,
      omvandelseKrav: 'ÅTGÄRDA_TESTSYNTAX',
    };
  };
}

