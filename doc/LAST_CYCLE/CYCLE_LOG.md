# BYGGCYKEL LOGG: TCK-MAINT-070E
**Starttid:** 2026-12-15T10:29:19.483Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
# TCK-MAINT-070E: Lås Fas 2-skrivräckvidden i fas2Tooling.ts via fas2ScopeGuard.js

**ID:** TCK-MAINT-070E
**Måldomän:** scripts (Infrastrukturunderhåll – Etapp 0)
**Målfiler:** `scripts/lib/fas2ScopeGuard.js`, `scripts/lib/fas2Tooling.ts`, `scripts/__tests__/fas2ScopeGuard.test.ts`
**Mekanisk Acceptans:**
1. Ny `scripts/lib/fas2ScopeGuard.js` (`save_code`, < 95 rader, ren ES-modul JS utan TS-typer) exporterar `assertFas2WriteScope(filePath, isMaint, targetDomain, ticketPath, allowPreFailFirstTransient = false, rootDir = process.cwd())`:
   - Normaliserar sökväg till `/`-separerad `normRel` mot `rootDir`; kastar `Error` vid tom sökväg, `..`/utanför `rootDir` eller segment i `.git`, `node_modules`, `.agents`, `.env`, `.env.*`.
   - `!isMaint`: tillåter `src/__tests__/transient_${ticketId}.test.ts` (eller `.tsx`) endast när `allowPreFailFirstTransient === true`; kastar annars `ADR-019`-fel för testfiler (`__tests__`, `*.test.*`, `*.spec.*`, `*.legacy.*`) och kräver strikt prefix `src/features/${targetDomain}/`.
   - `isMaint`: avvisar `src/features/` och `src/__tests__/`; tillåter endast `scripts/`, `doc/`, `src/shared/`, `package.json`, `vite.config.ts`, `src/App.tsx`; om `ticketPath` finns med `**Målfiler:**` avvisas filer utanför listan. Returnerar `normRel`.
2. `scripts/lib/fas2Tooling.ts` (`apply_patch`, < 235 rader): importerar & re-exporterar `assertFas2WriteScope` från `./fas2ScopeGuard.js`, lägger till `rootDir = ROOT_DIR` som 8:e parameter i `createFas2ToolExecutor`, anropar före `save_code`/`apply_patch` `const viaTestOnly = Boolean((new Error().stack || '').includes('executeTestOnlyTools')); const rel = assertFas2WriteScope(args?.file_path, isMaint, targetDomain, ticketPath, viaTestOnly, rootDir); const full = path.resolve(rootDir, rel);` och använder `rootDir` för `domainDir`.
3. Ny negativ testfil `scripts/__tests__/fas2ScopeGuard.test.ts` (`save_code` **SIST**, < 110 rader, utan `vi.fn()`/`vi.spyOn()`, med `os.tmpdir()` städat i `afterEach`) bevisar:
   - `execFileSync('node', ['scripts/drivers/ts.js', '--check-catch-blocks', '--domain', 'finns_ej_alls'], { stdio: 'pipe' })` kastar, medan `--domain path` passerar.
   - `createFas2ToolExecutor(..., tempDir)` kastar vid `!isMaint` mot `../escape.ts`, `.git/config`, `scripts/drivers/ts.js`, `src/features/path_evil/x.ts` och `src/features/path/__tests__/t.test.ts`; tillåter `src/__tests__/transient_TCK-069A.test.ts` endast inuti `function executeTestOnlyTools()` men kastar `/ADR-019/` vid direkt `apply_patch`; skapar `src/features/path/engine/ok.ts` inne i `tempDir`; samt kastar vid `isMaint` mot `src/features/path/index.ts` och skript utanför biljettens `**Målfiler:**`.
4. `maintValidation.ts` och `pnpm verify` passerar med exit 0.

## Scenariotriad (ADR-033)
- **ATT FÖLJA:** `createFas2ToolExecutor` skriver giltiga målfiler i sin rot och `ts.js --domain path` passerar.
- **ATT VÄNDA OM:** Territoriebrott, ADR-019-brott och odeklarerade MAINT-målfiler kastar `Error` före diskskrivning.
- **ATT FÖRLIKAS:** `executeTestOnlyTools` behåller Fail-First-vägen, `os.tmpdir()` städas i `afterEach` och `pnpm verify` passerar grönt.

## Ordning i Fas 2
1. Skapa `scripts/lib/fas2ScopeGuard.js`.
2. Slutför alla patchar i `scripts/lib/fas2Tooling.ts`.
3. Skapa `scripts/__tests__/fas2ScopeGuard.test.ts` **allra sist**.

```


#### 1a Att följa: Intention & Nytta
Det här uppdraget handlar verkligen om att stärka systemets stabilitet genom att bygga in strikta gränser för var kod får skrivas. Det förhindrar att vi oavsiktligt ändrar filer utanför rätt domän. Har jag förstått det rätt att vi fokuserar på skyddet av Fas 2-skrivräckvidden nu?


#### 0a Att vända om: Kontraktsaudit
Jag bekräftar härmed att kontraktet är auditierat och gränserna är korrekt satta. Planen för låsning av Fas 2-skrivräckvidd följer er Triad och är redo att exekveras.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ
Här är de tre ortogonala alternativen för lösningen:

Alternativ 1 är ett centraliserat väktarmodul-angreppssätt med absolut sökvägsnormalisering och strikt matchning av listor för att rigorsk kontrollera varje ändring mot definierade regler.

Alternativ 2 använder körtidsstack-analys för att dynamiskt fastställa om operationen utförs genom en säker väg, vilket separerar behörighetskontrollen från de faktiska exekveringspunkterna.

Alternativ 3 bygger deklarativa gränskontrakt genom predikatbaserad validering där reglerna för maintain- läget och feature-läget hårdkodas som separata, oberoende kontrakt.


#### 2c Att vända om: Resiliensgranskning
Vid en resiliensgranskning av alternativen ser vi att Alternativ 1 är mest robust för statiska territoriekontrakt. Alternativ 2 innebär stora risker då körtidsstackar är spröda och kan förändras vid bygg och optimering. Alternativ 3 ger bäst isolering men kräver rigorös testning av varje kontraktspredikat. Vi siktar på en hybrid som kombinerar strikt normalisering med deklarativa regler för maximal säkerhet.


#### 2d Att förlikas: Mättnad
Som kraften Att förlikas slår jag fast att vi landar i hybridalternativet, vilket kombinerar strikt normalisering med deklarativa regler. Härmed deklarerar jag MÄTTNAD: JA.
