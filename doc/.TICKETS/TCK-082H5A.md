# TCK-082H5A: Kontrollerad MODULÄR_EXPANSION med anti-kringgående i constructionInspector.ts

**Måldomän:** path
**Målfiler:** `src/features/path/engine/constructionInspector.ts`
**Förutsättning:** `TCK-081` måste vara `VERIFIED` (samt del 082G1 på plats).

## Syfte
Utöka `inspectConstructionFiles` (100 % webbläsarren RAM-logik utan WebSocket, window eller filsystem) så att nya hjälpfiler inom aktiv FSD-domän tillåts vid `MODULÄR_EXPANSION` enbart när en tillåten befintlig målfil har mekaniskt radtryck (>180 rader för .ts eller >90 rader för .tsx), medan befintliga orörda grannfiler, korsdomäner, testfiler, MAINT-läge och kringgående utan radtryck fortsatt stoppas med `SCOPE_VIOLATION`.

## Exakta Kontrakt
```typescript
export interface ConstructionInspectOptions {
  isMaint?: boolean;
  targetFiles?: string[];
  allowedFiles?: string[];
  previousFiles?: Record<string, string>;
  allowModularExpansion?: boolean;
  activeDomain?: string;
}

export function inspectConstructionFiles(
  files: Record<string, string>,
  options?: ConstructionInspectOptions
): ConstructionInspectResult;
```

### Regler för kontrollerad `MODULÄR_EXPANSION`
- Normalisera nycklar i `options.previousFiles` med `normalizeVirtualPath` till en intern `Map<string, string>`.
- Beräkna `hasLinePressure` som `true` enbart när ALLA villkor är uppfyllda:
  1. `options?.allowModularExpansion === true` och `!options?.isMaint`
  2. `options?.activeDomain` är en icke-tom sträng och både `allowedSet` och `previousFiles` finns
  3. Minst en fil i `allowedSet` finns i `previousFiles` med radantal > 90 (om filnamnet slutar på `.tsx`) eller > 180 (övriga filer).
- En fil `normFile` utanför `allowedSet` godkänns som ny hjälpfil enbart när `hasLinePressure` är `true`, `!isTestFile(normFile)`, `normFile` börjar med `src/features/<activeDomain>/`, `normFile` slutar på `.ts`/`.tsx`/`.js`/`.jsx` och `normFile` INTE finns i `previousFiles`.
- Varje tillåten ny hjälpfil granskas fortsatt av samtliga kvalitetsgrindar (`LINE_LIMIT`, `EMPTY_CATCH`, `FORBIDDEN_IMPORT`, `FSD_BOUNDARY`, `TYPE_CHEAT`, `GLOBAL_MUTATION`).

**Mekanisk Acceptans:**
1. Triangulerad positiv `MODULÄR_EXPANSION` i `inspectConstructionFiles(files, options)`:
   - Fall A: En 200-raders målfil i domänen alpha ligger i `previousFiles` och `allowedFiles`; i `files` är målfilen nere på 120 rader och en ny 60-raders .ts-hjälpfil skapas i domänen alpha. Med `allowModularExpansion: true` och `activeDomain: 'alpha'` ska `violations` vara `[]` och `godkand: true`.
   - Fall B: En 100-raders .tsx-målfil i domänen beta ligger i `previousFiles` och `allowedFiles`; i `files` är målfilen 70 rader och en ny 40-raders .ts-hjälpfil skapas i domänen beta. Med `allowModularExpansion: true` och `activeDomain: 'beta'` ska `violations` vara `[]` och `godkand: true`.
2. Negativt Factory TDD-skydd mot kringgående utan radtryck eller utan flagga i `inspectConstructionFiles(files, options)`:
   - Fall A (inget radtryck): En 40-raders .ts-målfil i domänen alpha ligger i `previousFiles` och `allowedFiles`; i `files` läggs en ny hjälpfil till i domänen alpha trots `allowModularExpansion: true` och `activeDomain: 'alpha'`. Ska ge `godkand: false` och `SCOPE_VIOLATION` på den nya filen.
   - Fall B (flaggan av): Samma 200-raders målfil i `previousFiles` som i krav 1A, men `allowModularExpansion` utelämnad eller `false`. Ska ge `godkand: false` och `SCOPE_VIOLATION` på den nya hjälpfilen.
3. Negativt Factory TDD-skydd mot befintlig grannfil, korsdomän, testfil och MAINT-läge i `inspectConstructionFiles(files, options)`:
   - Utgå från 200-raders målfil i domänen alpha i `previousFiles` med `allowModularExpansion: true` och `activeDomain: 'alpha'`.
   - Separat ändring av en befintlig orörd grannfil i domänen alpha som redan finns i `previousFiles` (utanför `allowedFiles`) ska ge `SCOPE_VIOLATION`.
   - Ny fil i annan domän gamma, ny testfil under `__tests__` i domänen alpha, samt ny hjälpfil i domänen alpha med `isMaint: true` ska var för sig ge `godkand: false` och `SCOPE_VIOLATION`.
4. Oförminskade kvalitetsgrindar på tillåten ny hjälpfil i `inspectConstructionFiles(files, options)`:
   - Under giltig `MODULÄR_EXPANSION` i domänen alpha (200-raders målfil i `previousFiles`), när den nya hjälpfilen innehåller ett tomt catch-block och en as any-cast, ska resultatet sakna `SCOPE_VIOLATION` men ge `godkand: false` med både `EMPTY_CATCH` och `TYPE_CHEAT` på hjälpfilen.

## Destruktiva Handlingssteg
- Komprimera vid behov luftiga if-block beteendebevarande i målfilen så den håller god marginal under 250 rader (sikta på högst 235 rader).
- Ta aldrig bort eller försvaga befintliga AST-grindar (`EMPTY_CATCH`, `FORBIDDEN_IMPORT`, `FSD_BOUNDARY`, `LINE_LIMIT`, `SCOPE_VIOLATION`, `TYPE_CHEAT`, `GLOBAL_MUTATION`) och rör inga grannfiler.
