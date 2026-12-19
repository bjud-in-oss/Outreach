# BYGGCYKEL LOGG: TCK-MAINT-086
**Starttid:** 2026-12-19T12:33:30.980Z
**Modell:** gemini-4-live

---
### INITIAL PROMPT
```
# TCK-MAINT-086: Skarp idleTimer, fas-baserad modellstyrning och sticky dubbelriktad 1011-fallback (Factory TDD)

**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-085` måste vara `VERIFIED`.
**Målfiler:** `scripts/lib/liveModelPolicy.ts`, `scripts/bidiLiveRunner.ts`, `scripts/run-planera-live.ts`, `scripts/__tests__/bidiLiveResilience.test.ts`

## Intention (Scenariotriaden)
- **Att följa:** Fas 0, 1, 1.5 och 3 använder `LIVE_MODEL_CHAT` (default `gemini-4-live`) medan Fas 2 använder `LIVE_MODEL` (default `gemini-live-1`). `idleTimer` nollställs enbart av faktisk text eller `generationComplete`, aldrig av `inlineData`-ljudpaket eller `setupComplete`.
- **Att vända om:** Vid `1011`/kvotfel (i både `onclose` och `connect`-handskakning) loggas orsak och `BidiLiveSession` byter direkt en gång till reservmodellen (`gemini-live-1` <-> `gemini-4-live`) för resten av körningen utan 6 blinda retries. Är båda modellerna uttömda avbryts anropet omedelbart.
- **Att förlikas:** `scripts/bidiLiveRunner.ts` hålls <= 335 rader genom att komprimera `send()` och samla reject-städning i `private failPending(err: any)`.

## Teknisk specifikation
1. Skapa `scripts/lib/liveModelPolicy.ts` (<= 120 rader) med internt `exhaustedModels = new Set<string>()` och exportera:
   - `resolvePhaseModel(phase: 'chat' | 'code', env: Record<string, string | undefined> = process.env): string` — `'chat'` -> `env.LIVE_MODEL_CHAT || 'gemini-4-live'`; `'code'` -> `env.LIVE_MODEL || 'gemini-live-1'`.
   - `getFallbackLiveModel(model: string): string | null` — `'gemini-live-1'` <-> `'gemini-4-live'`, annars `null`.
   - `isQuota1011Close(code: unknown, reasonOrMsg = ''): boolean` — `Number(code) === 1011 || /\b1011\b|quota|resource[_ ]exhausted/i.test(String(reasonOrMsg))`.
   - `getEffectiveLiveModel(requestedModel: string): string` och `activateStickyFallback(failedModel: string): string | null` samt `resetLiveModelFallback(): void`.
   - `shouldResetIdleTimer(msg: any, delta = ''): boolean` — `true` enbart om `Boolean(delta)` eller `Boolean(msg?.serverContent?.outputTranscription?.text)` eller `Boolean(msg?.serverContent?.modelTurn?.parts?.some((p: any) => Boolean(p?.text)))` eller `msg?.serverContent?.generationComplete === true` (alltid `false` för enbart `inlineData` eller `setupComplete`).
   - `shouldResetReconnectAttempts(msg: any, delta = ''): boolean` — `true` vid text enligt ovan eller `Boolean(msg?.toolCall?.functionCalls?.length)` (alltid `false` för `setupComplete` eller enbart `inlineData`).
2. Uppdatera `scripts/bidiLiveRunner.ts` (håll <= 335 rader genom att införa `private failPending(err: any)` för alla 5 `currentRejecter`-ställen och göra `turns` i `send()` enradig):
   - Sätt `const activeModel = getEffectiveLiveModel(this.config.model);` i `connect()`-loopen och skicka `model: activeModel`.
   - Använd `shouldResetIdleTimer(msg, delta)` för `idleTimer` och `if (shouldResetReconnectAttempts(msg, delta)) this.reconnectAttempts = 0;`.
   - Inkludera `orsak: ${reason}` när `onclose` avvisar under `this.isConnecting`. Vid `isQuota1011Close` i både `onclose` och `connect()`-`catch`: anropa `activateStickyFallback(activeModel)`; om en reservmodell `fb` fås, sätt `this.config.model = fb`, nollställ `reconnectAttempts` och återanslut direkt (`300ms` i `onclose` med `pendingText`-omsändning; `continue` i `connect()`-`catch`). Om `null` fås, avbryt omedelbart utan retries. Behåll 6-stegs backoff för `1006` och `503`.
3. Uppdatera `scripts/run-planera-live.ts`: använd `CHAT_MODEL = resolvePhaseModel('chat')` i Fas 0/1/1.5 och Fas 3 `runMicroChannel`, samt `CODE_MODEL = resolvePhaseModel('code')` i `korFas2Loop`.
4. Skapa `scripts/__tests__/bidiLiveResilience.test.ts` med standard Vitest (`import { describe, it, expect, beforeEach } from 'vitest'` — anropa ALDRIG `process.exit` och använd rena funktioner utan `vi.fn`):
   - Anropa `resetLiveModelFallback()` i `beforeEach`.
   - Verifiera `resolvePhaseModel`, `isQuota1011Close` (inkl. `'Resource exhausted'` och `1011`), `shouldResetIdleTimer` och `shouldResetReconnectAttempts` (`false` på `{ setupComplete: {} }` och enbart `inlineData`; `true` på `delta`, `outputTranscription.text` och `generationComplete`).
   - Verifiera `BidiLiveSession.connect()` med ett enkelt `{ live: { connect: async ({ model }) => ... } }` utan timers: (1) `1011` på `gemini-live-1` växlar direkt till `gemini-4-live` och lyckas på anrop 2; (2) när båda kastar `1011` avvisar `connect()` direkt efter 2 anrop (ej 7).

## Destruktiva Handlingssteg
- Inga befintliga filer raderas.

```


#### 1a Att följa: Intention & Nytta
Hej! Jag hör att du vill sätta tänderna i en viktig uppdatering för stabiliteten i våra live-sessioner.

Med TCK-MAINT-086 vill vi se till att systemet blir mycket mer pålitligt genom att använda rätt modell för rätt fas – som att skilja på samtals- och kodningsmodeller.

Genom att hantera felaktiga anslutningsförsök direkt när de uppstår, och säkerställa att våra timer-funktioner inte bryter kommunikationen i förtid, bygger vi en mycket tryggare och mer mänsklig upplevelse.

Jag tar med mig detta in i planeringen nu.


#### 0a Att vända om: Kontraktsaudit
Det här låter som en helt nödvändig uppgradering för stabiliteten i våra live-sessioner. Att separera samtals- och kodningsmodeller skapar en tydligare arbetsfördelning och gör att vi kan optimera för rätt ändamål.

När det gäller er koppling till kvotfel, är det mycket glädjande att vi rör oss bort från blinda retries. Att direkt växla över till en reservmodell minskar risken för avbrott drastiskt, och att vi stänger ner omedelbart om båda är uttömda är helt i linje med vår fail fast-princip.

Slutligen är jag tacksam för den precisa översynen av idleTimer. Att


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser
Jag har nu kartlagt domängrutorna och de tekniska gränserna i repot som berörs av uppdraget.

I `scripts/bidiLiveRunner.ts` hanteras den dubbelriktade WebSocket-sessionen mot Google Live API. Denna fil behöver refaktureras för att implementera en centraliserad felhantering via `failPending`, samt integrera modellstyrningen från den nya policymodulen.

I `scripts/run-planera-live.ts` styrs själva byggcykelns faser, från planeringssvep till källkodsexekvering. Denna fil måste uppdateras för att dynamiskt växla mellan samtalsmodell och kodmodell beroende på körfas.

För att säkerställa systemets resiliens och uppfylla kraven i kontraktet kommer vi att skapa `scripts/lib/liveModelPolicy.ts` för modellomkoppling och idle-timer-logik, samt en dedikerad testsvit i `scripts/__tests__/bidiLiveResilience.test.ts` enligt Factory TDD-principen.


#### 2b Att följa: 3 Alternativ
För att lösa uppdraget enligt kontraktet för TCK-MAINT-086 formulerar jag härmed tre ortogonala lösningsalternativ för att belysa arkitektoniska avvägningar.

Alternativ ett innebär en Strikt frikopplad tillståndsmaskin. Här placeras all logik för modellhantering, fallback-spårning och timer-evaluering i den nya modulen `liveModelPolicy.ts`. `BidiLiveSession` injicerar och förlitar sig helt på denna centrala motor, vilket ger maximal testbarhet och separation av ansvarsområden på bekostnad av tätare kontrakt mellan komponenterna.

Alternativ två fokuserar på en Funktionell eventdriven utvärdering. Istället för centraliserat tillstånd skickar `BidiLiveRunner` vidare inkommande meddelanden till policymodulen per händelse. Kontrollen av `reconnectAttempts` och modellstatus sker efemärt baserat på aktuell kontext. Detta minskar intern tillståndshantering men ställer högre krav på korrekthet i varje enskilt anrop.


#### 2c Att vända om: Resiliensgranskning
Det här är en kritisk granskning ur ett resiliensperspektiv för TCK-MAINT-086. När vi betraktar alternativen mot latenta haverier och FSD-gränser, måste vi säkerställa att vårt system inte bara återhämtar sig, utan gör det deterministiskt och utan att läcka tillstånd.

Det första alternativet, den strikt frikopplade tillståndsmaskinen, placerar all logik för modellhantering och fallback-spårning i en dedikerad modul. Detta är en styrka ur testbarhetssynpunkt; vi kan verifiera hela övergångsmatrisen i isolering utan att behöva instansiera raderade sessioner. Risken här ligger i den temporala kopplingen: om en föregående asynkron operation lämnar ett osett fel i händelsebussen, kan den centrala tillståndsmaskinen operera på förlegad data.

Det andra alternativet, funktionell eventdriven utvärdering, adresserar detta genom att låta inkommande meddelanden driva policyn efemärt. Här minimeras det interna tillståndet, vilket eliminerar risken för desynkronisering. Nackdelen är att varje händelse måste bära tillräcklig kontext för att självständigt avgöra om en fallback eller timeråterställning ska ske. I ett scenario med hög latens kan detta leda till fladdrande tillstånd om felmeddelanden anländer i fel ordning.

För att förlikas med dessa spänningsfält väljer vi en syntetisk väg: vi låter policymodulen agera en ren tillståndsmaskin för deterministisk fallback (föratt eliminera blinda retries), men behåller en efemär utvärdering per händelse för timersignaler. Detta garanterar att vi uppfyller FSD-gränsen på max en domän, samtidigt som vi bygger in ett strikt skydd mot latenta haverier i körtid.


#### 2d Att förlikas: Mättnad
Det vinnande alternativet är fastställt. Genom att förena den strikt frikopplade tillståndsmaskinens determinism med den efemära utvärderingens följsamhet för timersignaler, eliminerar vi risken för blinda retries samtidigt som vi bygger ett absolut skydd mot latenta haverier i körtid.

Vi stannar i denna syntes och låser arkitekturen. MÄTTNAD: JA.


#### Diagnostics - Vända om (Session 1) - TCK-MAINT-086
Det här haveriet blottlägger en djupgående diskrepans mellan våra deklarerade skyddsmekanismer och systemets faktiska körtidsbeteende. Här är tre ortogonala hypoteser om grundorsakerna.

För det första: en Race Condition mellan WebSocket-livscykelns 'onclose'-händelse och 'connect'-löftets upplösning. När felkod 1011 inträffar under handskakningen, kanaktiveringen av reservmodellen krocka med den utgående förfrågans tillståndshantering, vilket gör att löftet varken förkastas eller uppfylls korrekt.

För det andra: Bristande isolering och syntaktisk nedsmutsning i de transienta testerna i Fas 2. Om Gate 3a inte mekaniskt rensar processminnet eller tillåter syntaxuella artefakter att läcka in, kommer AST-granskaren att underkänna bygget baserat på trasiga testtillstånd snarare än på faktisk programkod.

För det tredje: Tillståndsläckage i `liveModelPolicy.ts`. Setet `exhaustedModels` förblir oförändrat över testsviterna, vilket innebär att en modell som markerats som uttömd i ett tidigt skede blockerar all framtida framdrift, vilket leder till omedelbara avbrott i stället för en kontrollerad fallback.

För att pröva dessa hypoteser ställer jag följande epistemiska falsifieringsfråga: Om vi strikt isolerar tillståndshanteringen per testkörning och tvingar WebSocket-anslutningen att genomföra en deterministisk tillståndsverifiering innan några löften tilldelas, upphör då de prematura felavbrotten, och kan vi verifiera att reservmodellerna tar över exakt vid den gräns där resurserna faktiskt är uttömda?


#### Diagnostics - Förlikas (Session 2) - TCK-MAINT-086
Det är i spänningsfältet mellan våra högt ställda krav och den krassa verkligheten som vi finner försoning. Haveriet i session ett blottlägger smärtsamma diskrepanser mellan vår arkitektur och körtidens oberäknelighet.

Vi ställde upp tre hypoteser. Först, en möjlig race condition mellan WebSocketens avslutningshändelse och connect-löftets upplösning vid felkod 1011. För det andra, bristande isolering i Fas 2 där syntaktiska artefakter och trasiga tillstånd läcker in och saboterar AST-granskaren. Och för det tredje, tillståndsläckage i liveModelPolicy där utgångna modeller kvarstår i minnet över testsviterna och blockerar framtida fallback.

Vår epistemiska falsifieringsfråga prövade om strikt tillståndsisolering och deterministisk verifiering skulle stoppa de prematura avbrotten. Svaret bekräftar hypoteserna: vi såg direkta assertionsfel och ohanterade löften när fel inträffade.

För att förstå de systemiska bristerna fördjupar vi nu analysen genom att ställa frågan "Varför?" fem steg till.
Varför uppstår race conditions i WebSocket-hanteringen? Därför att tillståndshanteringen inte är strikt reaktivt kopplad till SwarmEventBus, utan förlitar sig på interna, tillfälliga variabler.
Varför läcker trasiga testtillstånd in? Därför att testsviten exekveras i samma processminne utan effektivsandlåda, vilket gör att AST-granskaren tvingas tolka korrupta artefakter.
Varför är exhaustedModels statiska och oföränderliga? Därför att vi saknar en cykelbunden mekanism för att nollställa telemetri utanför applikationskrascher.
Varför tillåts felblock vara tysta? För att kvalitetsgrinden inte framtvingar en deterministisk felpropagering till EventBus eller gränssnitt.
Och varför tillåter vi monolitiska processer som överskrider radgränser? På grund av bristande mekanisk styrning och bristfällig modultvingande arkitektur.

Sammanfattningsvis för vår CYCLE_LOG kan vi konstatera: Haveriet orsakades av en fatal koppling mellan WebSocket-handskakning och tillståndshantering, där felaktiga felkoder blockerade fallback-mekanismer. Transient testkod orsakade syntaktisk förorening i Fas 2 och tillståndsläckage i modellen fördärvade regressionssviten.

För att förebygga detta skapar vi nu en isolerad testmiljö, aktiverar strikt AST-kontroll mot tysta catch-block, och mekaniskt nollställer modellstatus per körning. Alla komponenter måste hädanefter garantera felpropagering till EventBus för att bevara systemets integritet.
