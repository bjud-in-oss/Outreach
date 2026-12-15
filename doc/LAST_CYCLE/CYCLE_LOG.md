# BYGGCYKEL LOGG: TCK-MAINT-070D
**Starttid:** 2026-12-15T10:10:41.010Z
**Modell:** gemini-3.8-live

---
### INITIAL PROMPT
```
# TCK-MAINT-070D: Slutför ts.js-delegeringen till gate2cGuard.js med CLI-test

**ID:** TCK-MAINT-070D
**Måldomän:** scripts (Infrastrukturunderhåll – Etapp 0)
**Målfiler:** `scripts/drivers/ts.js`, `scripts/__tests__/gate2cGuard.test.ts`
**Mekanisk Acceptans:**
1. `scripts/drivers/ts.js` (`apply_patch`, < 185 rader, ren JS) ersätter hela det gamla `--check-catch-blocks`-blocket (rad 17–86) med `if (args.includes('--check-catch-blocks')) { process.exit(runGate2cCheck(ROOT_DIR, args)); }`. Behåll rad 12 (`import { runGate2cCheck }`) och hela Gate 3a (`--check-alibi`) orörda.
2. `scripts/__tests__/gate2cGuard.test.ts` (`apply_patch`, < 110 rader) lägger till `import { execFileSync } from 'child_process';` och 2 CLI-tester som bevisar att:
   - `expect(() => execFileSync('node', ['scripts/drivers/ts.js', '--check-catch-blocks', '--domain', 'finns_ej_alls'], { stdio: 'pipe' })).toThrow()`
   - `expect(() => execFileSync('node', ['scripts/drivers/ts.js', '--check-catch-blocks', '--domain', 'path'], { stdio: 'pipe' })).not.toThrow()`
3. `maintValidation.ts` och `pnpm verify` passerar med exit 0.

## Scenariotriad (ADR-033)
- **ATT FÖLJA:** `node scripts/drivers/ts.js --check-catch-blocks --domain path` delegerar till `gate2cGuard.js` och passerar (exit 0).
- **ATT VÄNDA OM:** Okänd `--domain` via CLI returnerar exit 1.
- **ATT FÖRLIKAS:** Gate 3a i `ts.js` förblir orörd och hela `pnpm verify` passerar grönt.

## Destruktiva Handlingssteg
- Radera det gamla 70-raders `--check-catch-blocks`-blocket i `scripts/drivers/ts.js`.

```


#### 1a Att följa: Intention & Nytta
Jag förstår verkligen intentionen här! Det här handlar om att städa i orkestreringsskriptet genom att delegera kontrollerna för catch-block helt till `gate2cGuard.js`, samtidigt som vi säkrar kvaliteten med robusta CLI-tester. Genom att göra detta ser vi till att systemet reagerar blixtsnabbt om dolda fel introduceras.


#### 0a Att vända om: Kontraktsaudit
Jag har granskat kontraktet för TCK-MAINT-070D och kan bekräfta att alla krav är uppfyllda. Vi genomför en destruktiv sanering av `ts.js` genom att ersätta det gamla blocket, samtidigt som Gate 3a hålls intakt. Vi är redo att gå vidare.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser



#### 2b Att följa: 3 Alternativ
I have evaluated the contract and formulated three orthogonal alternatives for this delegation.

Alternative 1 follows the contract exactly: replacing the block in `ts.js` and asserting CLI exit behavior using `toThrow()` and `not.toThrow()`.

Alternative 2 implements the same patch, but refines the test logic by catching the error and validating specific exit codes in `gate2cGuard.test.ts` for more explicit error status verification.

Alternative 3 isolates the CLI invocation into a helper function within the test, reducing boilerplate and simplifying the test definitions for future CLI checks.


#### 2c Att vända om: Resiliensgranskning
Alternative 1 är det mest resilienta valet eftersom det exakt uppfyller de mekaniska acceptanskriterierna utan att införa nya abstraktioner eller beroenden i testmiljön.


#### 2d Att förlikas: Mättnad
Jag bekräftar härmed att Alternativ 1 är det vinnande valet. Vi har nått fullständig mognad i vår vägvägning och försoning av perspektiven. MÄTTNAD: JA.
