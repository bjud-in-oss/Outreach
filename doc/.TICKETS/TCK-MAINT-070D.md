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
