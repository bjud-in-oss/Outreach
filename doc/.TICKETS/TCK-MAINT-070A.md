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
