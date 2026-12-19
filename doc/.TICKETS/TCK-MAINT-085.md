# TCK-MAINT-085: Omedelbar kortslutning av ADR-019-dödläge i fas2Loop.ts (Factory TDD)

**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-084` måste vara `VERIFIED`.
**Målfiler:** `scripts/lib/fas2Loop.ts`, `scripts/__tests__/fas2Adr019Deadlock.test.ts`

## Intention (Scenariotriaden)
- **Att följa:** När självrättningen i Fas 2 patchar tillåten källkod (`apply_patch` eller `save_code`) fortsätter återhämtningsloopen normalt även om ett tidigare verktygsanrop i samma runda avvisades av ADR-019.
- **Att vända om:** Om en självrättningsvända i `korFas2Loop` får ett `ADR-019`-avslag mot en skrivskyddad testfil och avslutas med 0 lyckade kodmutationer, kastas omedelbart ett fel med `ADR-019_DEADLOCK` så att loopen aldrig bränner 30+ Live-sessioner och hela dygnskvoten.
- **Att förlikas:** Radtaket (250 rader i `scripts/lib/fas2Loop.ts`) respekteras och `resetRound` nollställer spårningen rent mellan rundor utan bieffekter på övriga skript.

## Teknisk specifikation
1. Exportera `createAdr019DeadlockTracker(executeTool: (name: string, args: any) => string)` i `scripts/lib/fas2Loop.ts` som returnerar `{ wrappedExecuteTool, resetRound, assertNoDeadlock }`:
   - `wrappedExecuteTool`: anropar `executeTool`; om undantag kastas vars meddelande innehåller `ADR-019`, markera `adr019Rejected = true` och kasta alltid vidare ursprungsfelet (inget tyst catch). Om `name` är `apply_patch` eller `save_code` och anropet lyckas, markera `codeMutated = true`.
   - `resetRound`: nollställer båda flaggorna till `false`.
   - `assertNoDeadlock`: kastar `Error` med texten `ADR-019_DEADLOCK` om `adr019Rejected && !codeMutated`.
2. Koppla trackern runt `hanteraFas2TestFel` i `korFas2Loop` i `scripts/lib/fas2Loop.ts` (`resetRound` före anrop, skicka `wrappedExecuteTool`, och anropa `assertNoDeadlock` direkt efter).
3. Skapa `scripts/__tests__/fas2Adr019Deadlock.test.ts` med tre tester: (a) negativt test där ADR-019-fel + 0 mutationer får `assertNoDeadlock` att kasta `/ADR-019_DEADLOCK/`, (b) positivt test där ADR-019 följt av lyckad `apply_patch` inte kastar, (c) `resetRound` rensar tidigare ADR-019-status.

## Destruktiva Handlingssteg
- Inga befintliga filer raderas.
