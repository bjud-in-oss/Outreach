import { 
  KonstruktionsportOptions, 
  Port, 
  PortResult
} from '../model/types';
import { KonstruktionsportOptionsSchema } from '../contracts/pathSchema';
import { inspectConstructionFiles } from './constructionInspector';
import { runInMemoryTypeCheck, normalizeVirtualPath } from './inMemoryTypeCheck';

export function filterTypeCheckTargetFiles(
  virtualFiles: Record<string, string>,
  targetFiles?: string[]
): string[] {
  const targetList = targetFiles && targetFiles.length > 0 
    ? targetFiles 
    : Object.keys(virtualFiles);

  const testRegex = /(^|\/)__tests__\/|\.(test|spec|legacy)\.[tj]sx?$/i;

  return Array.from(new Set(targetList.map(p => {
    let norm = normalizeVirtualPath(p);
    if (!norm) return '';
    while (norm.startsWith('/')) {
      norm = norm.slice(1);
    }
    return norm;
  }))).filter(path => {
    const isTsOrTsx = /\.(ts|tsx)$/i.test(path);
    const isNotTest = !testRegex.test(path);
    return Boolean(path) && isTsOrTsx && isNotTest;
  });
}

export function skapaKonstruktionsport(options: KonstruktionsportOptions): Port {
  KonstruktionsportOptionsSchema.parse(options);

  return async function(kontext: any): Promise<PortResult> {
    for (const krav of options.matris) {
      const inspektion = await options.inspekterare(krav, options.barrelVag);

      if (!inspektion.existerar) {
        return { 
          oppnad: false, 
          orsak: `Källkodsfil saknas: "${krav.filVag}"`, 
          omvandelseKrav: 'SKAPA_FILER' 
        };
      }

      if (krav.maxRader && inspektion.antalRader > krav.maxRader) {
        return { 
          oppnad: false, 
          orsak: `Fil "${krav.filVag}" överskrider radgräns (${inspektion.antalRader} > ${krav.maxRader})`, 
          omvandelseKrav: 'MODULÄR_EXPANSION' 
        };
      }

      if (krav.kravsExport && inspektion.exporteradIIndex === false) {
        return { 
          oppnad: false, 
          orsak: `Modul "${krav.filVag}" saknar exportdeklaration i barrel-filen`, 
          omvandelseKrav: 'UPPDATERA_INDEX' 
        };
      }
    }

    if (options.virtualFiles) {
      const astResult = inspectConstructionFiles(options.virtualFiles, {
        isMaint: options.isMaint,
        targetFiles: options.targetFiles,
        allowedFiles: options.allowedFiles
      });

      if (!astResult.godkand && astResult.violations.length > 0) {
        const firstVio = astResult.violations[0];
        const orsak = astResult.violations.map(v => 
          `[${v.rule}] ${v.file}${v.line ? `:${v.line}` : ''}: ${v.message}`
        ).join('\n');
        
        let omvandelseKrav = 'ÅTGÄRDA_KONSTRUKTION';
        if (firstVio.rule === 'SCOPE_VIOLATION') {
          omvandelseKrav = 'ÅTGÄRDA_OMFÅNG';
        } else if (firstVio.rule === 'LINE_LIMIT') {
          omvandelseKrav = 'MODULÄR_EXPANSION';
        }

        return { oppnad: false, orsak, omvandelseKrav };
      }

      const tsTargetFiles = filterTypeCheckTargetFiles(options.virtualFiles, options.targetFiles);

      if (tsTargetFiles.length > 0) {
        const typeResult = runInMemoryTypeCheck(options.virtualFiles, {
          targetFiles: tsTargetFiles,
          allowedMissingModules: options.allowedMissingModules,
          checkUnusedLocals: options.checkUnusedLocals
        });

        if (!typeResult.valid) {
          const orsak = typeResult.errors.map(d =>
            `[TS${d.code}] ${d.file}${d.line ? `:${d.line}` : ''}: ${d.message}`
          ).join('\n');

          return {
            oppnad: false,
            orsak,
            omvandelseKrav: 'ÅTGÄRDA_TYPFEL'
          };
        }
      }
    }

    return { oppnad: true };
  };
}
