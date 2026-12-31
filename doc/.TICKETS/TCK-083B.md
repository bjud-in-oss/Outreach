# TCK-083B: Härdning av vfsCycleSnapshot (aktiv RAM-snapshot, tsx/jsx-testfilter och locale-oberoende sortering)

**Måldomän:** src/features/google_drive_sync/
**Förutsättning:** TCK-083
**Status:** READY
**Målfiler:** `src/features/google_drive_sync/model/vfsCycleSnapshot.ts`
**Skördad Legacy:** `src/features/google_drive_sync/__tests__/vfsCycleSnapshot.test.ts`

## Syfte
Härda den React- och Node-fria in-memory VFS-butiken i `vfsCycleSnapshot.ts` så att enbart aktiv cykels snapshot hålls i RAM, `excludeTests` även exkluderar `.tsx`/`.jsx`-testfiler och `hamtaCykelDiff` använder exakt samma locale-oberoende UTF-16-sortering som `listFiles`, samt ersätt den gamla testfilen med en typren och fullständig testsvit.

## Defensiva Antaganden (Vad bevaras)
- Samtliga publika exporter, Zod-scheman (`CycleIdSchema`, `CykelDiffOptionsSchema`, `CykelDiffStatusSchema`, `CykelDiffFilSchema`, `CykelDiffResultatSchema`), `normalizeVfsPath`, `isProtectedTicketPath` och `VfsCycleSnapshotStore`-gränssnittet bevaras bakåtkompatibelt.
- Övriga moduler i `google_drive_sync` (driveStore, driveClient, driveAuthLifeline, driveWorkspaceHelper, index) förblir helt orörda.

## Destruktiva Handlingssteg
- Den växande `snapshots`-mappen i `vfsCycleSnapshot.ts` tas bort och ersätts av ett enda `activeSnapshot`-fält.
- Den tidigare testfilen med TS2339-stavfel rensas bort via Skördad Legacy efter godkänd Fas 3 när den nya konsoliderade testsviten är verifierad.

## Exakta Kontrakt
- **Bladfilsimport i Steg 3a:** Importera direkt från `../features/google_drive_sync/model/vfsCycleSnapshot`.
- **Enbart aktiv snapshot i RAM:** Ersätt `const snapshots = new Map<string, Map<string, string>>()` med `let activeSnapshot: Map<string, string> | null = null;`. När `skapaSnapshot(cycleId)` anropas med giltigt `cycleId` (trimmat via `CycleIdSchema`) skrivs `activeSnapshot = new Map(currentFiles)` och `activeCycleId = validId` över, så föregående cykels snapshot släpps ur minnet. `aterstallSnapshot` och `hamtaCykelDiff` kastar `new Error('OGILTIG_CYKEL_ROLLBACK')` om `activeSnapshot === null || activeCycleId === null || validId !== activeCycleId`.
- **Biljettskyddets exakta innebörd vid rollback:** Under en aktiv cykel får filer under `doc/.TICKETS/` både skapas och uppdateras via `setFile`. När `aterstallSnapshot` körs får den aldrig radera nyskapade eller skriva tillbaka uppdaterade filer under `doc/.TICKETS/`; deras senaste innehåll som sattes med `setFile` ska därför kvarstå oförändrat efter rollback.
- **Breddat testfilter i `hamtaCykelDiff`:** När `options?.excludeTests === true` ska filer som matchar `/(^|\/)__tests__\/|\.(?:test|spec)\.[tj]sx?$/i` exkluderas ur både `andradeFiler` och `diffText`, medan produktionsfiler som `app/ui/Panel.tsx` och `app/demo/a.ts` behålls.
- **Locale-oberoende sortering i `hamtaCykelDiff`:** Sortera `andradeFiler` med UTF-16-kodpunktsjämförelse (`a.filVag < b.filVag ? -1 : a.filVag > b.filVag ? 1 : 0`) i stället för `localeCompare`, så att sorteringsordningen alltid är identisk med `listFiles()` (t.ex. `'app/B.ts'` före `'app/a.ts'`).
- **Exakt kast-assertion i tester:** Använd alltid `expect(() => fn(bad as never)).toThrow('OGILTIG_CYKEL_ROLLBACK')` respektive `expect(() => fn(bad as never)).toThrow('OGILTIG_VFS_SOKVAG')`.

**Mekanisk Acceptans:**
1. **Isolerad VFS-butik, samtliga Zod-scheman och sökvägsnormalisering (100 % ren minneslogik i RAM utan React, window eller WebSocket):** Anropa `createVfsCycleSnapshotStore(` för två separata instanser med blandade sökvägar (`./app/demo/a.ts` och `app\demo\sub\..\b.ts`), verifiera isolering, sorterad `listFiles`-retur `['app/demo/a.ts', 'app/demo/b.ts']`, oberoende kopia från `getAllFiles`, att `CycleIdSchema`, `CykelDiffOptionsSchema`, `CykelDiffStatusSchema`, `CykelDiffFilSchema` och `CykelDiffResultatSchema` godkänner giltiga värden och avvisar ogiltiga värden passerade som unknown, samt att `normalizeVfsPath(` kastar `OGILTIG_VFS_SOKVAG` på tom sträng och `../hemlig.txt`.
2. **Enbart aktiv cykel-snapshot, upprepad rollback och verifierat biljettskydd:** Skapa snapshot på `cykel-alfa`, ändra `app/demo/a.ts`, radera `app/demo/b.ts`, skapa `app/demo/ny.ts` och `app/__tests__/transient_demo.test.ts`, samt uppdatera `doc/.TICKETS/TCK-083.md` till `'# TCK-083 uppdaterad'` och skapa `doc/.TICKETS/TCK-084A.md` med `'# TCK-084A ny biljett'`. Verifiera efter `aterstallSnapshot` att `app/demo/a.ts` och `app/demo/b.ts` återställts, att `app/demo/ny.ts` och `app/__tests__/transient_demo.test.ts` raderats samt att `getFile` fortfarande returnerar `'# TCK-083 uppdaterad'` respektive `'# TCK-084A ny biljett'`. Verifiera en andra rollback på `cykel-alfa`, byt sedan till `cykel-beta` och därefter `cykel-gamma` och bevisa att både `cykel-alfa` och `cykel-beta` kastar `OGILTIG_CYKEL_ROLLBACK` i `aterstallSnapshot` och `hamtaCykelDiff` utan att mutera VFS.
3. **Locale-oberoende UTF-16-sortering i `hamtaCykelDiff` matchar `listFiles`:** Skapa snapshot på `cykel-sort` över tom butik och lägg till `app/m.ts`, `app/Z.ts`, `app/a.ts` och `app/B.ts`. Verifiera att både `listFiles` och `andradeFiler`-sökvägarna från `hamtaCykelDiff` returnerar exakt ordningen `['app/B.ts', 'app/Z.ts', 'app/a.ts', 'app/m.ts']` (versaler före gemener), samt att oförändrad cykel efter rollback ger tom lista och tom `diffText`.
4. **Breddad testfiltrering (.ts, .tsx, .jsx och __tests__) samt full status- och diffText-verifiering:** Skapa snapshot på `cykel-diff` med `app/demo/a.ts` (`'rad 1\nrad 2'`) och `app/demo/b.ts` (`'gammal'`). Ändra `app/demo/a.ts` till `'rad 1\nny rad 2'`, radera `app/demo/b.ts`, och lägg till `app/ui/Panel.tsx` (`'export const P = 1;'`), `app/ui/Panel.test.tsx`, `app/ui/Card.spec.jsx` och `app/__tests__/transient_demo.test.ts`. Verifiera att `hamtaCykelDiff` med `excludeTests: false` returnerar alla 6 filer med exakta `status`-värden (`ANDRAD`, `RADERAD`, `SKAPAD`) och förväntade rader i `diffText` (`--- app/demo/a.ts (ANDRAD)`, `- rad 2`, `+ ny rad 2`, `--- app/demo/b.ts (RADERAD)`, `- gammal`, `--- app/ui/Panel.tsx (SKAPAD)`, `+ export const P = 1;`), medan `excludeTests: true` returnerar exakt de 3 produktionsfilerna (`app/demo/a.ts`, `app/demo/b.ts`, `app/ui/Panel.tsx`) och utesluter alla 3 testfiler ur både `andradeFiler` och `diffText`.
