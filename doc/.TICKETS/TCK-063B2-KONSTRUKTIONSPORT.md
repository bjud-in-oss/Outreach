# TCK-063B2-KONSTRUKTIONSPORT: Synkron Zod-validering, RAM AST-inspektion och domänscopad typkontroll i Konstruktionsporten (Del 2/2)

**Måldomän:** path
**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/engine/konstruktionsport.ts`
**Förutsättning:** `TCK-078` (samt verifierade 080A2 och 063B1)

## Syfte
Fullborda Konstruktionsporten som 100 % webbläsarren kvalitetsgrind i RAM (utan Node-moduler, utan WebSocket och utan window): rensa oanvänd cirkulär import, validera options synkront med Zod, samt koppla in befintliga `inspectConstructionFiles` och domänscopad `runInMemoryTypeCheck` med full bakåtkompatibilitet för `matris` och `inspekterare`.

## Exakta Kontrakt
1. I `pathSchema.ts`: behåll alla befintliga scheman orörda och utöka `KonstruktionsportOptionsSchema` med sex valfria fält (härledd typ `KonstruktionsportOptions` via `z.infer` förblir SSOT):
```typescript
export const KonstruktionsportOptionsSchema = z.object({
  matris: z.array(FilKravSchema),
  inspekterare: CallableFnSchema,
  barrelVag: z.string().optional(),
  virtualFiles: z.record(z.string(), z.string()).optional(),
  targetFiles: z.array(z.string()).optional(),
  allowedFiles: z.array(z.string()).optional(),
  isMaint: z.boolean().optional(),
  allowedMissingModules: z.array(z.string()).optional(),
  checkUnusedLocals: z.boolean().optional(),
});
```
2. I `konstruktionsport.ts`:
- Ta bort oanvänd cirkulär import av `knackaPaPorten` och `skapaAvsiktsport`.
- Anropa `KonstruktionsportOptionsSchema.parse(options)` synkront direkt i `skapaKonstruktionsport(options)`.
- Behåll befintlig `matris`-loop och dess exakta `omvandelseKrav` (`SKAPA_FILER`, `MODULÄR_EXPANSION`, `UPPDATERA_INDEX`) oförändrad; när `options.virtualFiles` utelämnas är beteendet 100 % bakåtkompatibelt.
- När `options.virtualFiles` anges, kör i ordning efter `matris`:
  a. AST- och policykontroll via `inspectConstructionFiles(options.virtualFiles, { isMaint: options.isMaint, targetFiles: options.targetFiles, allowedFiles: options.allowedFiles })`. Vid `!astResult.godkand`, returnera `oppnad: false`, en `orsak` som formaterar varje brott ur `astResult.violations` med `rule`, `file`, ev. `line` och `message`, samt `omvandelseKrav`: `'ÅTGÄRDA_OMFÅNG'` om första brottet har `rule === 'SCOPE_VIOLATION'`, `'MODULÄR_EXPANSION'` om första brottet har `rule === 'LINE_LIMIT'`, annars `'ÅTGÄRDA_KONSTRUKTION'`.
  b. Domänscopad typkontroll i RAM via `runInMemoryTypeCheck(options.virtualFiles, { targetFiles: tsTargetFiles, allowedMissingModules: options.allowedMissingModules, checkUnusedLocals: options.checkUnusedLocals })`, där `tsTargetFiles` är normaliserade (via `normalizeVirtualPath`) produktions-`.ts`/`.tsx`-filer ur `options.targetFiles` (eller alla nycklar i `virtualFiles` om `targetFiles` saknas/är tom), exklusive testfiler (`/(^|\/)__tests__\/|\.(test|spec|legacy)\.[tj]sx?$/i`). Kör endast `runInMemoryTypeCheck` om `tsTargetFiles.length > 0`. Vid `!typeResult.valid`, returnera `oppnad: false`, `orsak` innehållande `[TS<code>]` + fil/rad/meddelande för felen, och `omvandelseKrav: 'ÅTGÄRDA_TYPFEL'`.
- I Steg 3a: skriv rena TypeScript-fixturer i `virtualFiles` (utan `console`/JSX-taggar eftersom `inMemoryTypeCheck` kör `noLib: true`). För synkront kast, använd exakt `expect(() => skapaKonstruktionsport({ matris: [], inspekterare: 'ej-fn' } as never)).toThrow()`.

## Destruktiva Handlingssteg
Den oanvända cirkulära importen av `knackaPaPorten` och `skapaAvsiktsport` i `konstruktionsport.ts` raderas helt. Inga andra befintliga exporter, scheman eller portar i domänen ändras.

**Mekanisk Acceptans:**
1. Synkron Zod-validering och bakåtkompatibilitet: verifiera att `skapaKonstruktionsport()` kastar synkront vid ogiltiga options (t.ex. icke-funktionell inspekterare), att nya valfria fält valideras och bevaras av `KonstruktionsportOptionsSchema`, samt att en port utan `virtualFiles` öppnar med oppnad true när matris-inspekteraren godkänner.
2. RAM AST- och policygrind före typkontroll: anropa `skapaKonstruktionsport()` med `virtualFiles` innehållande (a) en grannfil utanför `allowedFiles` vid isMaint false och verifiera oppnad false med omvandelseKrav ÅTGÄRDA_OMFÅNG samt SCOPE_VIOLATION i orsak, (b) en 126-raders produktionsfil med tsx-ändelse under src och verifiera omvandelseKrav MODULÄR_EXPANSION samt LINE_LIMIT i orsak, och (c) ett tomt catch-block eller otillåten import och verifiera omvandelseKrav ÅTGÄRDA_KONSTRUKTION samt regelnamn i orsak.
3. Domänscopad typkontroll i RAM även vid underhållsläge: anropa `skapaKonstruktionsport()` med `virtualFiles` innehållande en trasig vilande domänfil plus en ren målfil i src-roten med tsx-ändelse och targetFiles satt till målfilen med isMaint true, och verifiera att porten öppnar med oppnad true (vilande domänfil ignoreras); anropa sedan med ett odeklarerat variabelnamn i målfilen och verifiera oppnad false, omvandelseKrav ÅTGÄRDA_TYPFEL och TS2304 i orsak.
4. Oanvända lokaler och godkänd fullkedja: anropa `skapaKonstruktionsport()` med checkUnusedLocals true på en ren fil med en oanvänd lokal variabel och verifiera oppnad false, omvandelseKrav ÅTGÄRDA_TYPFEL och TS6133 i orsak; anropa sedan på ren typriktig kod utan oanvända variabler och verifiera att porten öppnar med oppnad true.
