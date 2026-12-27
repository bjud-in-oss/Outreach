import { PathContext, Port, PortResult, BesiktningsportOptions } from '../model/types';
import { BesiktningsportOptionsSchema, BesiktningsVal } from '../contracts/pathSchema';

export function tolkaBesiktningsVal(raaSvar: string): { val: BesiktningsVal | 'FRAGA' | 'OGILTIG'; raaText: string } {
  const trimmed = raaSvar ? raaSvar.trim() : '';
  const lower = trimmed.toLowerCase();

  if (['', 's', 'spara', 'spara spec', 'spara_spec'].includes(lower)) {
    return { val: 'OGILTIG', raaText: raaSvar };
  }

  if (['godkann', 'godkänn', 'j', 'ja', 'ok'].includes(lower)) {
    return { val: 'godkann', raaText: raaSvar };
  }

  if (['justera', 'u', 'ändra', 'andra'].includes(lower)) {
    return { val: 'justera', raaText: raaSvar };
  }

  if (['angra', 'ångra', 'n', 'nej', 'kassera'].includes(lower)) {
    return { val: 'angra', raaText: raaSvar };
  }

  return { val: 'FRAGA', raaText: raaSvar };
}

function truncateResult(text: string, maxTecken: number): string {
  if (text.length <= maxTecken) return text;
  const suffix = '... [TRUNKERAD]';
  const tillgangligt = Math.max(0, maxTecken - suffix.length);
  return text.substring(0, tillgangligt) + suffix;
}

export function extraheraBesiktningsFelrubriker(rawLog: string, maxTecken = 1600): string {
  if (!rawLog) return '';

  const ansRegex = /\x1b\[[0-9;]*[a-zA-Z]/g;
  const linjer = rawLog.split('\n').map(l => l.replace(ansRegex, ''));

  const felMarkorer = [
    'FAIL', 'AssertionError', 'TestingLibraryElementError', 
    'Unable to find', 'Expected:', 'Received:', 'TypeError:', 
    'SyntaxError:', 'ReferenceError:', 'error TS', '❯'
  ];

  const hasErrorMarker = linjer.some(rad => {
    const trimmed = rad.trim();
    return felMarkorer.some(m => trimmed.includes(m));
  });

  const bevaradeLinjer: string[] = [];

  if (hasErrorMarker) {
    let prevWasDomTrigger = false;
    for (const rad of linjer) {
      const trimmed = rad.trim();
      const arFel = felMarkorer.some(m => trimmed.includes(m));

      if (arFel) {
        bevaradeLinjer.push(rad);
        prevWasDomTrigger = trimmed.includes('TestingLibraryElementError') || trimmed.includes('Unable to find');
        continue;
      }

      if (prevWasDomTrigger && trimmed.startsWith('<') && trimmed.endsWith('>') && trimmed.length <= 160) {
        bevaradeLinjer.push(rad);
        prevWasDomTrigger = false;
        continue;
      }

      prevWasDomTrigger = false;
    }
  } else {
    return truncateResult(linjer.join('\n'), maxTecken);
  }

  const resultatStr = bevaradeLinjer.join('\n');
  return truncateResult(resultatStr, maxTecken);
}

export function harledDiffOchCommitFiler(biljettText: string, extraFiler?: string[]): string[] {
  const basFiler = ['doc/TICKETS.md'];
  if (!biljettText) {
    return extraFiler ? Array.from(new Set([...extraFiler, ...basFiler])) : basFiler;
  }

  const validExts = ['js', 'ts', 'html', 'css', 'json', 'webmanifest', 'svg', 'md', 'jsx', 'tsx'];
  const rader = biljettText.split('\n');
  const hittadeFiler: string[] = [];
  let iMalfilerSeccion = false;

  function parseLineTokens(lineStr: string): string[] {
    const rawTokens = lineStr.split(/[\s,;]+/).filter(Boolean);
    const valid: string[] = [];

    for (const raw of rawTokens) {
      let cleaned = raw.replace(/^[-*`'"]+|[-*`'"]+$/g, '').replace(/[\.,;:`'"]+$/, '');
      cleaned = cleaned.replace(/\\/g, '/').replace(/^\.\//, '');

      if (
        cleaned.includes('..') || 
        cleaned.startsWith('/') || 
        cleaned.includes('.git') || 
        cleaned.includes('.env') || 
        cleaned.includes('node_modules')
      ) {
        continue;
      }

      if (validExts.some(ext => cleaned.toLowerCase().endsWith('.' + ext))) {
        valid.push(cleaned);
      }
    }
    return valid;
  }

  for (let i = 0; i < rader.length; i++) {
    const rad = rader[i];
    const trimmed = rad.trim();

    if (!iMalfilerSeccion) {
      const idx = trimmed.indexOf('Målfiler');
      if (idx !== -1) {
        const afterMålfiler = rad.substring(idx + 8);
        const tokens = parseLineTokens(afterMålfiler);

        if (tokens.length > 0) {
          for (const tk of tokens) {
            if (!hittadeFiler.includes(tk)) hittadeFiler.push(tk);
          }
          break;
        } else {
          iMalfilerSeccion = true;
        }
      }
    } else {
      if (!trimmed || trimmed.startsWith('##') || trimmed.startsWith('**')) {
        break;
      }
      const tokens = parseLineTokens(rad);
      for (const tk of tokens) {
        if (!hittadeFiler.includes(tk)) hittadeFiler.push(tk);
      }
    }
  }

  const alla = [...hittadeFiler, ...(extraFiler || []), ...basFiler];
  return Array.from(new Set(alla)).filter(f => 
    !f.includes('..') && 
    !f.startsWith('/') && 
    !f.includes('.git') && 
    !f.includes('.env') && 
    !f.includes('node_modules')
  );
}

export function skapaBesiktningsport(options: BesiktningsportOptions): Port {
  BesiktningsportOptionsSchema.parse(options);

  return async (kontext: PathContext): Promise<PortResult> => {
    const resultat = await options.inspekterare(kontext);
    
    if (!resultat.godkand) {
      return { 
        oppnad: false, 
        orsak: "Besiktning underkänd: " + extraheraBesiktningsFelrubriker(resultat.felmeddelande || "Okänt fel"), 
        omvandelseKrav: "ÅTGÄRDA_BESIKTNING" 
      };
    }

    if (options.bevisGranskare) {
      const bevisResultat = await options.bevisGranskare(kontext);
      if (bevisResultat.harBrist === true) {
        const kritikFil = bevisResultat.filnamn ? ` fil ${bevisResultat.filnamn}` : '';
        const kritikRad = bevisResultat.radnummer !== undefined ? `:rad ${bevisResultat.radnummer}` : '';
        const kritikTextVal = bevisResultat.slutligKritik?.kritikText || bevisResultat.kritikText;
        const kritikTextStr = kritikTextVal ? ` (${kritikTextVal})` : '';
        return { 
          oppnad: false, 
          omvandelseKrav: 'FAS3_BRIST_STOPP', 
          orsak: `Fas 3 Brist hittad i${kritikFil}${kritikRad}${kritikTextStr}` 
        };
      }
    }

    if (options.prompter) {
      const diffFiler = harledDiffOchCommitFiler(options.biljettText || '', options.extraFiler);
      const diffBeskrivning = diffFiler.length > 0 ? `\nHärledda diff-kriterier och commit-filer: ${diffFiler.join(', ')}` : '';
      const fragetext = `Besiktningen och bevisgranskningen passerade grönt.${diffBeskrivning}\nVänligen välj: Godkänn, Justera eller Ångra.`;

      let rundor = 0;
      let nuvarandeFraga = fragetext;

      while (rundor < 5) {
        const svarRaa = await options.prompter(nuvarandeFraga);
        const { val, raaText } = tolkaBesiktningsVal(svarRaa);

        if (val === 'godkann') {
          return { oppnad: true };
        }

        if (val === 'angra') {
          return { oppnad: false, omvandelseKrav: 'AVBRYT' };
        }

        if (val === 'justera' || val === 'OGILTIG') {
          return { oppnad: false, omvandelseKrav: 'JUSTERA_BESIKTNING' };
        }

        if (val === 'FRAGA') {
          if (options.fragaOmDiff) {
            nuvarandeFraga = await options.fragaOmDiff(raaText, kontext);
            rundor++;
            continue;
          } else {
            return { oppnad: false, omvandelseKrav: 'JUSTERA_BESIKTNING' };
          }
        }
      }

      return { oppnad: false, omvandelseKrav: 'JUSTERA_BESIKTNING' };
    }

    return { oppnad: true };
  };
}
