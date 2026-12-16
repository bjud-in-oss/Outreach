# TCK-070B: Deterministisk snapshot-tidsstämpel i TransientRingBuffer (bota 1 ms-flaken i tck-070)

**Måldomän:** wal_logger
**Målfiler:** src/features/wal_logger/engine/transientRingBuffer.ts
**Mekanisk Acceptans:**
1. `src/features/wal_logger/engine/transientRingBuffer.ts` (under 100 rader, ändras via `apply_patch`):
   - Lägger till privat fält `lastUpdatedAt: string` som initieras till aktuell ISO-tidsstämpel i konstruktorn.
   - Uppdaterar `push(entry)` så att `this.lastUpdatedAt` sätts till `entry.timestamp` när värdet innehåller icke-blanka tecken, annars aktuell ISO-tidsstämpel.
   - Uppdaterar `flush()` så att `this.lastUpdatedAt` sätts till aktuell ISO-tidsstämpel.
   - Uppdaterar `snapshot(overrideTimestamp)` så att:
     * Om `overrideTimestamp` anges men bara består av tom sträng eller blanksteg kastas ett kontrollerat `Error`.
     * Returnerad `timestamp` blir `overrideTimestamp ?? this.lastUpdatedAt` i stället för en nyskapad klockslagstid vid varje läsning.
   - Uppdaterar `serializeCrashDump(overrideTimestamp)` och `writeCrashDump(_customDir, overrideTimestamp)` så att `overrideTimestamp` skickas vidare till `snapshot` utan filsystems-I/O.
2. Permanent regressionstest i `src/features/wal_logger/__tests__/tck-070.test.ts` och `tck-058.test.ts` ska fortsätta vara 100 % gröna utan att ändras.

## Destruktiva Handlingssteg
- Tar bort nyskapandet av klockslagstid inne i `snapshot` i `src/features/wal_logger/engine/transientRingBuffer.ts` så att läsoperationer inte muterar kraschdumpens tidsstämpel mellan anrop.

## Scenariotriad (ADR-033)
- **Scenario: ATT FÖLJA (Deterministisk läsning i normalfallet)**
  Givet att en giltig `TransientDiagnosticEntry` (med fälten `id`, `type`, `timestamp` och `data` enligt `walSchema.ts`) lagts in med `push` i `TransientRingBuffer`,
  När `snapshot`, `serializeCrashDump` och `writeCrashDump` anropas med verklig asynkron fördröjning (minst 15 ms) utan nya mutationer,
  Så returnerar anropen exakt samma `timestamp` och identisk JSON-sträng, och efter `flush` töms bufferten med uppdaterad `lastUpdatedAt`.
- **Scenario: ATT VÄNDA OM (Kontrollerat fel vid ogiltig tidsstämpel)**
  Givet att anroparen skickar en tom sträng eller bara blanksteg som `overrideTimestamp` till `snapshot`, `serializeCrashDump` eller `writeCrashDump`,
  När metoden körs,
  Så kastas ett kontrollerat `Error` utan tysta `catch`-block.
- **Scenario: ATT FÖRLIKAS (Orört omfång och FSD-gräns)**
  Givet att endast `transientRingBuffer.ts` behöver bli deterministisk,
  När ändringen appliceras via `apply_patch`,
  Så förblir `walSchema.ts`, befintliga testfiler och övriga domäner helt orörda och webbläsarrena utan `node:fs`.

## Misstagsäkring & Systemiska Invarianter
- **Ändra befintlig fil med `apply_patch`:** Endast 1 befintlig målfil (`src/features/wal_logger/engine/transientRingBuffer.ts`).
- **Gate 3a & Gate 2c:** Kör skarpa metodanrop (`push`, `snapshot`, `serializeCrashDump`, `writeCrashDump`, `flush`) i minnet med verklig asynkron väntan — inga `vi.fn`, `vi.spyOn`, `fs.readFileSync` eller tomma `catch`-block.
