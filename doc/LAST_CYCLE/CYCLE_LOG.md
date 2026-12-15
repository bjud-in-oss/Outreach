# BYGGCYKEL LOGG: TCK-MAINT-070A
**Starttid:** 2026-12-15T09:50:50.857Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
# TCK-MAINT-070A: Bryt ut Gate 2c (--domain & 0-filsspärr) till gate2cGuard.js

**ID:** TCK-MAINT-070A
**Måldomän:** scripts (Infrastrukturunderhåll – Etapp 0)
**Målfiler:** `scripts/lib/gate2cGuard.js`, `scripts/drivers/ts.js`, `scripts/__tests__/gate2cGuard.test.ts`
**Mekanisk Acceptans:**
1. Ny modul `scripts/lib/gate2cGuard.js` (`save_code`, < 120 rader, **100 % ren ES-modul JavaScript utan TS-typer**) exporterar `runGate2cCheck(rootDir, args = [])`:
   - Parsar `--domain <domän>` och `--domain=<domän>` mot `path.join(rootDir, 'src', 'features', domän)` (positionella sökvägar om `--domain` saknas, annars `path.join(rootDir, 'src')`).
   - Returnerar `1` vid saknad/ogiltig domän, okänd flagga, obefintlig sökväg, `scannedFiles === 0` (räknar bara produktionsfiler `.ts`/`.tsx` utanför `__tests__`, `.test.*`, `.spec.*`, `.legacy.`), tomt `catch`-block (Kontroll 6 inkl. felrad) eller `isTestMode`/`generateDeterministicFallback` (Kontroll 7).
   - Returnerar `0` endast när `scannedFiles > 0` och 0 överträdelser hittats.
2. `scripts/drivers/ts.js` (`apply_patch`, < 185 rader, ren JavaScript) importerar `runGate2cCheck` från `../lib/gate2cGuard.js` och ersätter hela `--check-catch-blocks`-blocket med `if (args.includes('--check-catch-blocks')) { process.exit(runGate2cCheck(ROOT_DIR, args)); }`. Gate 3a (`--check-alibi`) lämnas helt orörd.
3. Ny negativ testfil `scripts/__tests__/gate2cGuard.test.ts` (`save_code`, < 90 rader, utan `vi.fn()`/`vi.spyOn()`, med `os.tmpdir()` som städas i `afterEach`) bevisar att `runGate2cCheck` returnerar `1` för okänd `--domain`, `1` för tom domänkatalog (även om den innehåller en fil i `__tests__/`), `1` för tomt `catch (e) {}` och `0` för `['--check-catch-blocks', '--domain', 'path']` mot `process.cwd()`.
4. `maintValidation.ts` och `pnpm verify` passerar med exit 0.

## Scenariotriad (ADR-033)
- **ATT FÖLJA:** `--check-catch-blocks --domain path` skannar alla produktionsfiler i `src/features/path/` och returnerar `0`.
- **ATT VÄNDA OM:** Saknad domän, tom katalog (0 produktionsfiler) eller tomt `catch`-block returnerar omedelbart `1`.
- **ATT FÖRLIKAS:** Gate 3a i `ts.js` förblir orörd, tillfälliga testmappar städas i `afterEach` och `pnpm verify` passerar grönt.

## Destruktiva Handlingssteg
- Radera det inbäddade `--check-catch-blocks`-blocket i `scripts/drivers/ts.js` (ersätt med 1 rads delegering till `runGate2cCheck`).

## Misstagsäkring
- Ren JavaScript i `gate2cGuard.js` och `ts.js` (inga TS-typer). Rör endast de 3 listade målfilerna.

```


#### 1a Att följa: Intention & Nytta
Hej! Jag har förstått uppdraget helt och hållet. Vi ska snygga till strukturen genom att bryta ut Gate 2c-kontrollen till en egen modul för att hålla våra skript mer resurssnåla och modulära. Jag ser till att allt körs i ren JavaScript och att testerna täcker alla scenarier för att förebygga fel. Kan vi köra igång?


#### 0a Att vända om: Kontraktsaudit
Kontrollerna i kontraktet för TCK-MAINT-070A har granskats och stämmer överens med våra krav. Vi har en ren JavaScriptmodul för Gate 2c, en exakt patch av drivrutinen och testkrav som täcker negativa scenarier enligt planen. Jag bekräftar att allt är redo.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ
Vi modellerar tre ortogonala alternativ för att lösa TCK-MAINT-070A och uppfylla kraven på ren JavaScript.

Alternativ 1 fokuserar på direkt exekvering genom en funktionell modul som parsar argumenten i samma körning, itererar över sökvägarna och kör valideringarna sekventiellt i en slinga.

Alternativ 2 separerar istället argumentparsningen helt från valideringslogiken, vilket gör modulens kontroller lättare att testa isolerat utan beroende av yttre konfiguration.

Alternativ 3 bygger på ett strikt schema för argumenten och använder asynkron filanalys för att nå felgränserna snabbast möjligt.


#### 2c Att vända om: Resiliensgranskning
<TALA kraft="vända-om">Granskningen visar att Alternativ 2 är starkast. Genom att separera argumentparsning från valideringslogik undviker vi dolda beroenden och gör modulens kontroller lättare att testa isolerat. Eftersom inga syntetiska spioner får användas i testsviten, ger denna renodlade struktur störst motståndskraft mot källkodsändringar. Dessutom skyddas Felhanteringen från att blockeras av för komplexa asynkrona flöden. Vi går därför vidare med Alternativ 2.


#### 2d Att förlikas: Mättnad
Jag instämmer i den bedömningen. Alternativ 2 ger oss den renhet och isolering som krävs för en robust teststrategi utan syntetiska spioner. Efter en noggrann avvägning slår jag nu fast att detta är det vinnande kontraktet och deklarerar MÄTTNAD: JA.
