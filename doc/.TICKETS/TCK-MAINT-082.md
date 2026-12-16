# TCK-MAINT-082: Grönfältsspärr i fas2Loop.ts via ren __tests__-katalogkoll

**Måldomän:** scripts
**Målfiler:** scripts/lib/fas2Loop.ts, scripts/__tests__/fas2LoopGreenfield.test.ts
**Mekanisk Acceptans:**
1. `scripts/lib/fas2Loop.ts` (< 170 rader) exporterar funktionen `shouldRunDomainRegression(rootDir: string, targetDomain: string): boolean` som returnerar `fs.existsSync(path.join(rootDir, 'src', 'features', targetDomain, '__tests__'))`.
2. Inuti `korFas2Loop` (rad 137) omsluts `execCaptured(\`npx vitest run src/features/${targetDomain}/__tests__/\`)` av `if (shouldRunDomainRegression(process.cwd(), targetDomain)) { ... } else { console.log(\`ℹ️ [FAS 2]: Hoppar över domänregression för grönfältsdomän (src/features/${targetDomain}/__tests__/ saknas ännu).\`); }`.
3. `scripts/__tests__/fas2LoopGreenfield.test.ts` (< 55 rader, nytt fokuserat enhetstest enligt Factory TDD / ADR-035) verifierar i `os.tmpdir()` (med `finally`-städning och utan `vi.fn()`/`vi.spyOn()`) att `shouldRunDomainRegression` returnerar:
   - `false` när `src/features/<domän>/__tests__` saknas (grönfält),
   - `true` när `src/features/<domän>/__tests__` existerar men är tom (så en tömd testmapp aldrig tystas bort),
   - `true` när `src/features/<domän>/__tests__` innehåller en `*.test.ts`-fil.
4. `pnpm verify` och `npx tsc -p scripts/tsconfig.json --noEmit` passerar med exit 0.

## Destruktiva Handlingssteg
- Inga befintliga filer raderas. Det ovillkorliga Vitest-anropet mot en obefintlig domäntestkatalog på rad 137 i `scripts/lib/fas2Loop.ts` ersätts av den villkorade `shouldRunDomainRegression`-kontrollen.

## Scenariotriad (ADR-033)
- **Scenario: ATT FÖLJA (Grönfältsdomän passerar Fas 2 rent)**
  Givet en ny FSD-domän (som `motesbryggan_invite`) där katalogen `src/features/[domän]/__tests__` ännu inte existerar,
  När `korFas2Loop` passerat Gate 2c och sitt gröna transient-test,
  Så returnerar `shouldRunDomainRegression` `false` och körningen går vidare till Fas 3-konsolidering utan falsk krasch.
- **Scenario: ATT VÄNDA OM (Befintlig och tömd testkatalog skyddas 100 %)**
  Givet en etablerad domän där katalogen `src/features/[domän]/__tests__` existerar (med testfiler eller oavsiktligt tömd),
  När `shouldRunDomainRegression` anropas,
  Så returnerar den `true` och Vitest körs och slår larm vid fel eller förlorade tester.
- **Scenario: ATT FÖRLIKAS (Minimal livlinelagning under ADR-034)**
  Givet att `scripts/` är vår verifierade backup-motor under finess-stopp,
  När `TCK-MAINT-082` verifieras,
  Så rörs enbart `scripts/lib/fas2Loop.ts` och `scripts/__tests__/fas2LoopGreenfield.test.ts`.

## Misstagsäkring & Systemiska Invarianter
- Använd `apply_patch` på den befintliga filen `scripts/lib/fas2Loop.ts` och `save_code` på den nya testfilen `scripts/__tests__/fas2LoopGreenfield.test.ts`.
- Håll `scripts/lib/fas2Loop.ts` under 170 rader och `scripts/__tests__/fas2LoopGreenfield.test.ts` under 55 rader.
- Inga tomma `catch`-block och inga `vi.fn()`/`vi.spyOn()`.
