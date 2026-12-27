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

export function extraheraBesiktningsFelrubriker(rawLog: string, maxTecken = 1600): string {
  if (!rawLog) return '';

  const linjer = rawLog.split('\n');
  const godkandaPrefix = ['✓', '✔', 'PASS ', 'PASS:'];

  // Matchar felrubriker
  const felMarkorer = [
    'FAIL', 'AssertionError', 'TestingLibraryElementError', 
    'Unable to find', 'Expected:', 'Received:', 'TypeError:', 
    'SyntaxError:', 'ReferenceError:', 'error TS', '❯'
  ];

  const bevaradeLinjer: string[] = [];

  for (let i = 0; i < linjer.length; i++) {
    const rad = linjer[i];
    const strippad = rad.replace(/\u001b\[[0-9]{1,2}(;[0-9]{1,2})?m/g, '').trim();

    if (!strippad) {
      bevaradeLinjer.push(rad);
      continue;
    }

    // Filtrera bort godkända rader
    if (godkandaPrefix.some(p => strippad.startsWith(p))) {
      continue;
    }

    // Kolla om rad är felrubrik / felmarkör
    const arFel = felMarkorer.some(m => strippad.includes(m));
    if (arFel) {
      bevaradeLinjer.push(rad);
      continue;
    }

    // Bevara även första korta HTML/DOM-raden (<...>, max 160 tecken) direkt efter TestingLibraryElementError/Unable to find
    if (i > 0) {
      const foregaendeRad = linjer[i - 1].replace(/\u001b\[[0-9]{1,2}(;[0-9]{1,2})?m/g, '').trim();
      if ((foregaendeRad.includes('TestingLibraryElementError') || foregaendeRad.includes('Unable to find')) && 
          strippad.startsWith('<') && strippad.endsWith('>') && strippad.length <= 160) {
        bevaradeLinjer.push(rad);
        continue;
      }
    }

    // Om inga felrubriker finns (eller raden inte klassats som fel), bevara oklassificerad text
    bevaradeLinjer.push(rad);
  }

  const resultatStr = bevaradeLinjer.join('\n');
  if (resultatStr.length <= maxTecken) {
    return resultatStr;
  }

  const suffix = '... [TRUNKERAD]';
  const tillgangligt = maxTecken - suffix.length;
  return resultatStr.substring(0, tillgangligt) + suffix;
}

export function harledDiffOchCommitFiler(biljettText: string, extraFiler?: string[]): string[] {
  if (!biljettText) {
    const bas = ['doc/TICKETS.md'];
    return extraFiler ? Array.from(new Set([...extraFiler, ...bas])) : bas;
  }

  const rader = biljettText.split('\n');
  const hittadeFiler: string[] = [];
  let iMalfilerSeccion = false;

  const forbidden = ['.git', '.env', 'node_modules'];
  const regexFilEndelse = /\b[a-zA-Z0-9_\-/]+\.(js|ts|html|css|json|webmanifest|svg|md|jsx|tsx)\b/gi;

  for (let rad of rader) {
    const trimmed = rad.trim();

    if (trimmed.includes('Målfiler')) {
      iMalfilerSeccion = true;
      continue;
    }

    if (iMalfilerSeccion) {
      // "avbryt vid tomrad/##/**"
      if (!trimmed || trimmed.startsWith('##') || trimmed.startsWith('**')) {
        break;
      }

      const matchningar = trimmed.match(regexFilEndelse);
      if (matchningar) {
        for (let match of matchningar) {
          // Normalisera \ och inledande ./
          let normaliserad = match.replace(/\\/g, '/').replace(/^\.\//, '');

          // spärra .., absoluta sökvägar, .git, .env och node_modules
          if (normaliserad.startsWith('..') || normaliserad.startsWith('/') || forbidden.some(f => normaliserad.includes(f))) {
            continue;
          }

          if (normaliserad.length > 0 && !hittadeFiler.includes(normaliserad)) {
            hittadeFiler.push(normaliserad);
          }
        }
      }
    }
  }

  const basFiler = ['doc/TICKETS.md'];
  const allaFilkandidater = [...hittadeFiler, ...(extraFiler || []), ...basFiler];

  // Dedup behåller ordning och filtrerar bort otillåtna
  const filtreradUnik = Array.from(new Set(allaFilkandidater)).filter(f => 
    !f.startsWith('..') && 
    !f.startsWith('/') && 
    !forbidden.some(forb => f.includes(forb))
  );

  return filtreradUnik;
}

export function skapaBesiktningsport(options: BesiktningsportOptions): Port {
  BesiktningsportOptionsSchema.parse(options);

  return async (kontext: PathContext): Promise<PortResult> => {
    // (1) await options.inspekterare(kontext)
    const resultat = await options.inspekterare(kontext);
    
    if (!resultat.godkand) {
      return { 
        oppnad: false, 
        orsak: "Besiktning underkänd: " + extraheraBesiktningsFelrubriker(resultat.felmeddelande || "Okänt fel"), 
        omvandelseKrav: "ÅTGÄRDA_BESIKTNING" 
      };
    }

    // (2) Om options.bevisGranskare finns
    if (options.bevisGranskare) {
      const bevisResultat = await options.bevisGranskare(kontext);
      if (bevisResultat.harBrist === true) {
        // anropa ALDRIG prompter
        const kritikFil = bevisResultat.filnamn ? ` fil ${bevisResultat.filnamn}` : '';
        const kritikRad = bevisResultat.radnummer ? `:rad ${bevisResultat.radnummer}` : '';
        const kritikText = (bevisResultat.slutligKritik && bevisResultat.slutligKritik.kritikText) ? ` (${bevisResultat.slutligKritik.kritikText})` : '';
        return { 
          oppnad: false, 
          omvandelseKrav: 'FAS3_BRIST_STOPP', 
          orsak: `Fas 3 Brist hittad i${kritikFil}${kritikRad}${kritikText}` 
        };
      }
    }

    // (3) Om options.prompter finns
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
            // Om ingen fragaOmDiff finns, tolka fritext som osäkert och kräv justering
            return { oppnad: false, omvandelseKrav: 'JUSTERA_BESIKTNING' };
          }
        }
      }

      // Om max rundor nås utan godkännande
      return { oppnad: false, omvandelseKrav: 'JUSTERA_BESIKTNING' };
    }

    return { oppnad: true };
  };
}
