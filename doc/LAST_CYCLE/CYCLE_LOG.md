# BYGGCYKEL LOGG: TCK-072
**Starttid:** 2026-12-16T23:01:06.689Z
**Modell:** gemini-live-1

---
### INITIAL PROMPT
```
# TCK-072: Uppgradera Vägmotorns BidiLiveAdapter till gemini-live-1 (v1beta & thinkingLevel)

**id:** TCK-072
**doman:** path
**Målfiler:** `src/features/path/contracts/pathSchema.ts`, `src/features/path/engine/bidiLiveAdapter.ts`

## Scenariotriad (ADR-033)

- **Scenario: ATT FÖLJA (Närhet i normalfallet):**
  När `skapaBidiLiveAdapter` anropas utan explicit modell ansluter den mot `gemini-live-1` via `{ apiKey, httpOptions: { apiVersion: 'v1beta' } }`, skickar `systemInstruction` samt `outputAudioTranscription: {}` vid `AUDIO`. I `MINIMAL`-läge avslutas turen vid `turnComplete`, medan `LOW`/`MEDIUM`/`HIGH` aktiverar `thinkingConfig`, sätter `behavior: 'NON_BLOCKING'` på alla `functionDeclarations` och samlar in svar (inkl. `outputTranscription.text`) fram till `interactionStatus === 'IDLE'`.
- **Scenario: ATT VÄNDA OM (Uppriktighet vid brott):**
  Om API-nyckel saknas eller om WebSocket-anslutningen fallerar bortom `maxReconnectAttempts`, propageras felet ärligt till `eventBus` utan tysta `catch`-block.
- **Scenario: ATT FÖRLIKAS (Helhet och frid):**
  Sessionen stängs alltid i `finally`, och `BidiLiveAdapterConfig` härleds uteslutande via `z.infer` i `pathSchema.ts` (Zod SSOT) så att samtliga befintliga `path`-tester förblir gröna.

## Kontrakt (Zod SSOT)

```typescript
export function skapaBidiLiveAdapter(
  config: Partial<BidiLiveAdapterConfig> & { clientFactory?: any; sdkConstructor?: any },
  explicitClientFactory?: any
): SessionAdapter
```

## Destruktiva Handlingssteg & Systemiska Invarianter
- Ta bort legacy-default `'gemini-3.8-live'` i `pathSchema.ts` och `bidiLiveAdapter.ts`.
- Ersätt `{ apiKey, apiVersion: 'v1alpha' }` med `{ apiKey, httpOptions: { apiVersion: 'v1beta' } }`.
- Skriv hermetiska enhetstester med rena klasser/lambdor utan `vi.fn()` eller `vi.spyOn()` (Gate 3a) och håll varje fil under 250 rader (`sizeGate.js`).

```


#### 1a Att följa: Intention & Nytta
Hörru, vi kikar på det här direkt. Det handlar ju om att din vägmotor i stunden ska bli ännu mer lyhörd och ärlig.

Genom att lyfta över `BidiLiveAdapter` till `gemini-live-1` och använda `v1beta` ger vi systemet rätt verktyg för att både tänka djupt när det behövs och svara blixtsnabbt när det krävs.

Låt mig stämma av så att vi är helt synkade i vår intention:

Det första är närhet i normalfallet – när allt flyter på vill vi ha en sömlös koppling. Vi kopplar på modellen, aktiverar transkribering för tal, och ser till att snabbläget är effektivt medan djupare tänkande faktiskt väntar in reflektionen.

Det andra är uppriktighet vid brott – vi klipper bort legacy-defaulten. Om något skit sig – antingen tappad anslutning eller saknad nyckel – så ska vi inte dölja det utan skicka ut felet rakt i händelsebussen så att systemet kan agera ärligt.

Det tredje är helhet och frid – vi låter Zod styra kontraktet, garanterar att sessionen alltid städas i `finally`, och skriver ärliga tester utan syntetiska spioner.

Känns det här som rätt väg in i planeringen? Svara gärna om vi har fångat kärnan rätt innan jag låser arkitekturen.


#### 0a Att vända om: Kontraktsaudit
Jag ser precis vart vi är på väg och det stämmer.

Genom att lyfta över till `gemini-live-1` med `v1beta` sanerar vi bort den gamla skulden.

Det absolut viktigaste i den här saneringen är att inga fel döljs. När API-nycklar saknas eller anslutningar bryts ska händelsebussen få det ofiltrerat – det är vår garanti för ärlighet.

Kontraktet i `pathSchema.ts` stramas åt med Zod SSOT, och vi håller oss strikt under gränsen på 250 rader för att motverka monoliter.

Slutligen kastar vi ut de syntetiska spionerna i våra tester. Vi ställer om till hermetisk funktions exekvering i minnet så att koden tvingas leva ut sin resiliens på riktigt.

Vi har auditerat kontraktet. Nu sätter vi planen i verket.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser
Jag har kartlagt domängränserna för `src/features/path` via filinventering och läsning av konfigurationer. Vi har två primära målfiler i domänen: kontraktsschemat `pathSchema.ts` där `BidiLiveAdapterConfig` definieras via Zod, samt adaptermotorn `bidiLiveAdapter.ts` som hanterar anslutningar till Gemini Live. Båda filerna innehåller referenser till den föråldrade modellen `gemini-3.8-live` samt parametern `apiVersion: 'v1alpha'`, vilka nu behöver uppgraderas enligt kontraktet. Jag är redo att gå vidare i planeringsprocessen.


#### 2b Att följa: 3 Alternativ
För att följa vårt kontrakt och driva motorn närmare en äkta, stabil hantering av gemini-live-1 utan att bygga in teknisk skuld eller dolda katastrofer, har jag tagit fram tre ortogonala arkitektoniska alternativ för lösningen:

Alternativ ett: Kontraktet som enda drivkraft (Minimalistiskt direktutförande). Här låter vi Zod-schemat i `pathSchema.ts` agera absolut sanning genom `z.infer`. I `bidiLiveAdapter.ts` implementeras anslutningen rakt, där legacy-strängarna byts ut direkt. Logiken för thinkingConfig och non-blocking-funktioner skrivs inkapslat i anslutningsflödet. Fördel: minimal abstraktion. Nackdel: kräver extrem disciplin för att inte överskrida radbudgeten på 250 rader.

Alternativ två: Strategistyrt konfigurationsmönster (Separation av ansvar). Här frikopplar vi konfigurationen från själva nätverkskopplingen. En dedicerad hjälpfunktion i domänen översätter applikationslogik till SDK-specifika strukturer, hanterar httpOptions för v1beta automatiskt och aktiverar thinkingConfig baserat på konfiguration. Adaptorn anropar denna hjälpfunktion och skickar vidare det färdiga parametret. Fördel: modulär, testbar utan mockar, håller ner radantalet i bidiLiveAdapter. Nackdel: kräver ett litet tilläggssteg i rörledningen.

Alternativ tre: Händelsestyrd tillståndsmaskin (Reaktiv arkitektur). Vi modellerar hela sessionen från anslutning till stängning som en state machine över eventBus. Svaren och thinkingConfig hanteras reaktivt baserat på inkommande händelseströmmar som turnComplete och interactionStatus, vilket garanterar att vi samlar allt fram till IDLE och aldrig sväljer fel i dolda block. Fördel: högsta resiliens och spårbarhet, perfekt matchning för eventBus. Nackdel: högre initial komplexitet.

Detta ger oss ett tydligt spänningsfält att värdera. Vägningen innebär alltså att vi väger extrem enkelhet mot händelsesträckbarhet. Jag är redo att granska och säkra dessa alternativ mot latenta haverier (Steg 2c).


#### 2c Att vända om: Resiliensgranskning
Vi har tre tydliga arkitektoniska spår för att lösa det här uppdraget utan att bygga in dolda katastrofer. Som *Att vända om* granskar jag nu alternativen mot våra kvalitetsgränder – särskilt risken för tysta fel och radbudgeten.

**Kritik av Alternativ ett (Det minimalistiska):** Att bygga in all logik direkt i adaptern skapar en överhängande risk att vi överskrider radgränsen på 250 rader, särskilt när vi ska hantera `thinkingConfig` för olika nivåer (MINIMAL vs LOW till HIGH). Om felhanteringen inte är hermetisk här, löper vi stor risk att svälja fel tyst, vilket bryter mot vårt krav på uppriktighet.

**Kritik av Alternativ tre (Tillståndsmaskinen):** Att styra hela sessionen reaktivt över EventBus ger visserligen spårbarhet, men risken är hög att det leder till överdriven komplexitet eller att vi bryter ner koden i för många filer, vilket strider mot våra FSD-principer.

**Styrkan i Alternativ


#### 2d Att förlikas: Mättnad
Jag ser avvägningen tydligt. För att behålla en ren arkitektur och respektera radbudgeten fastställer jag Alternativ två – Modulär Expansion.

Genom att bryta ut logiken för `thinkingConfig` till en isolerad hjälpmodul håller vi huvudadaptern slimmad under gränsen, samtidigt som vi undviker överdriven EventBus-komplexitet.

Vi låter huvudadaptern leda, medan all transformering och felhantering sker i rena, testbara funktioner. Eventuella fel valideras via Zod och propageras omedelbart, vilket garanterar full uppriktighet.

Detta bevarar FSD-modulens renhet och håller radbudgeten, så vi kan gå vidare i trygghet.

MÄTTNAD: JA.


#### 3a Att följa: Transient Testspecifikation
Vi bygger testsviten enligt steel-thread genom att instansiera adaptern i minnet med en ren WebSocket-mock kopplad till händelsebussen.

Vi verifierar att konfigurationen valideras strikt mot schemat vid start och stänger sessionen deterministiskt.

Testet exekverar den utökade tänkande logiken och säkerställer att svarströmmar samlas till vila utan tysta undantag.

Vid saknad behörighet eller nätverksfel kontrollerar vi att felet propageras direkt till händelsebussen.

Detta garanterar en okränkbar och uppriktig körtidskontroll.


#### 3b Att följa: Källkodsspecifikation
Vi uppgraderar BidiLiveAdapter i path-domänen genom att låta konfigurationen styras strikt av Zod-schemat i `pathSchema.ts` för att säkra typkontraktet.

I `bidiLiveAdapter.ts` ersätter vi den tidigare klientinstansieringen med det uppdaterade API-kontraktet och implementerar deterministisk sessionsavslutning i `finally`-block.

Adaptorns inre tillståndshantering utökas för att sömlöst samla svar från asynkrona tänkande-lager och funktionsanrop ända till fullständig vila. Vi verifierar arkitekturen genom ett transient enhetstest utformat enligt *steel-thread*, vilket garanterar att undantag vid nätverksbrott propagerar ärligt. Denna struktur skyddar systemets integritet och säkerställer en stabil, avbrottsfri användarupplevelse.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Byggkontraktet för TCK-072 är godkänt. Vi ersätter legacy-konfigurationen i pathSchema och bidiLiveAdapter med gemini-live-1 under API-version v1beta. Sessionen säkras genom finally-avslut, och all felhantering kopplas direkt till eventBus för full transparens. Vi verifierar arkitekturen med rena, hermetiska enhetstester innan källkodsändringarna låses.
