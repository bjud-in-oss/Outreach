# TCK-063B3-KONSTRUKTIONSPORT: Strikt TS/TSX-målfiltrering och fullständig assertion-täckning i Konstruktionsporten

**Måldomän:** path
**Målfiler:** `src/features/path/engine/konstruktionsport.ts`
**Förutsättning:** `TCK-078` (samt verifierade 080A2, 063B1 och 063B2)

## Syfte
Skärp typkontrollens målfilsfiltrering i `konstruktionsport.ts` så att enbart produktions-`.ts`/`.tsx`-filer skickas till `runInMemoryTypeCheck` (aldrig `.js`/`.jsx` eller testfiler), och lås in fullständiga assertions för samtliga `omvandelseKrav`, felkoder och positiva utfall i Konstruktionsporten.

## Exakta Kontrakt
1. Exportera följande rena hjälpfunktion från `konstruktionsport.ts` och använd den inuti `skapaKonstruktionsport`:
```typescript
export function filterTypeCheckTargetFiles(
  virtualFiles: Record<string, string>,
  targetFiles?: string[]
): string[];
```
Regler för `filterTypeCheckTargetFiles`:
- Utgå från `targetFiles` när listan är icke-tom, annars `Object.keys(virtualFiles)`.
- Normalisera varje sökväg med `normalizeVirtualPath`, deduplicera, och behåll ENBART filer som matchar `/\.tsx?$/i` och INTE matchar testfilsmönstret `/(^|\/)__tests__\/|\.(test|spec|legacy)\.[tj]sx?$/i`.
- Filer med `.js`/`.jsx` (t.ex. `public/sw.js`) ska aldrig inkluderas i returlistan och därmed aldrig typkontrolleras av `runInMemoryTypeCheck`.
2. I `skapaKonstruktionsport`: ersätt den tidigare inline-filtreringen (`/\.[tj]sx?$/i`) med `filterTypeCheckTargetFiles(options.virtualFiles, options.targetFiles)`. Behåll befintliga `matris`-, AST- (`ÅTGÄRDA_OMFÅNG`, `MODULÄR_EXPANSION`, `ÅTGÄRDA_KONSTRUKTION`) och typkontrollsregler (`ÅTGÄRDA_TYPFEL` med `[TS<code>]`) oförändrade.
3. I Steg 3a: skriv ren TypeScript utan JSX-taggar eller `console` inuti `virtualFiles` (eftersom `inMemoryTypeCheck` kör `noLib: true`). Importera direkt från bladfilen `'../features/path/engine/konstruktionsport'`. Använd `expect(res.omvandelseKrav).toBe(...)` och `expect(res.orsak).toContain(...)` för varje negativt fall.

## Destruktiva Handlingssteg
Den för breda inline-regexen för typkontrollmål i `konstruktionsport.ts` ersätts av `filterTypeCheckTargetFiles`. Inga andra moduler, scheman eller exporter ändras.

**Mekanisk Acceptans:**
1. Strikt produktions-TS/TSX-filtrering: anropa `filterTypeCheckTargetFiles()` och verifiera att sökvägar normaliseras, att produktionsfiler med ts- och tsx-ändelse behålls medan js-filer, jsx-filer och testfiler filtreras bort; anropa sedan `skapaKonstruktionsport()` med virtualFiles innehållande en giltig js-fil med en odeklarerad global referens och verifiera att porten öppnar med oppnad true.
2. Exakta omvandelseKrav och orsak från RAM AST-grinden: anropa `skapaKonstruktionsport()` i tre separata fall och verifiera att (a) en grannfil utanför allowedFiles vid isMaint false ger oppnad false, omvandelseKrav ÅTGÄRDA_OMFÅNG samt SCOPE_VIOLATION i orsak, (b) en 126-raders produktionsfil med tsx-ändelse under src ger oppnad false, omvandelseKrav MODULÄR_EXPANSION samt LINE_LIMIT i orsak, och (c) ett tomt catch-block ger oppnad false, omvandelseKrav ÅTGÄRDA_KONSTRUKTION samt EMPTY_CATCH i orsak.
3. Domänscopad typkontroll i RAM även vid underhållsläge: anropa `skapaKonstruktionsport()` med virtualFiles innehållande en typfelaktig vilande fil plus en ren målfil och targetFiles satt till målfilen med isMaint true, och verifiera oppnad true; anropa sedan med ett odeklarerat variabelnamn i målfilen och verifiera oppnad false, omvandelseKrav ÅTGÄRDA_TYPFEL samt TS2304 i orsak.
4. Oanvända lokaler och godkänd fullkedja: anropa `skapaKonstruktionsport()` med checkUnusedLocals true på en fil med en oanvänd lokal variabel och verifiera oppnad false, omvandelseKrav ÅTGÄRDA_TYPFEL samt TS6133 i orsak; anropa sedan på ren typriktig kod utan oanvända variabler och verifiera att porten öppnar med oppnad true.
