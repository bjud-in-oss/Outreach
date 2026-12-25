# Processförbättringar & Systemvård (v10.5)

Detta dokument är motorns aktiva liggare för processlärdomar, identifierad friktion och genomförda systemjusteringar. Varje registrerad processbrist ska leda till en motsvarande `TCK-MAINT`-biljett för att förankras mekaniskt i källkoden eller orkestreringsskripten.

---

## 1. Aktiva Processregler & Erfarenhetsbank

- **[2026-11-14] Max 2 befintliga målfiler vid kirurgisk apply_patch (max 4 totalt vid nya filer):** Biljetter som enbart patchar befintliga filer begränsas till högst 2 målfiler så att `planContextBatches` håller Fas 2-startankaret kompakt (< 12 000 tecken) och slutförs på 1–2 vändor.
*Här listas regler som upptäckts under byggcykler och som laddas JIT under Fas 0 och Fas 1.*

- **[2026-11-14] Två-prompters 5-Varför-tratt med 3 ortogonala hypoteser vid rotpunkten:** Vid självrättning i Fas 2 och yttre omvändelse delas 5-Varför-tratten vid förgreningspunkten över **två fristående efemära sessioner** (max 2 diagnos-sessioner): (1) `Att vända om` zoomar ut mot FSD-/kontraktsintegritet och Väg 2 (`modular-expansion`), spårar enbart de inledande mekaniska faktafrågorna (**normalt `Varför 1–3`**, eller `Varför 1–2` vid tidig tvetydighet), fäller ut **3 ortogonala felhypoteser** utan rangordning, ställer den **Epistemiska Falsifieringsfrågan** och bedömer hur många djupfrågor utöver de två sista (`minst 2`, dvs. `Varför 4–5+`) som återstår; (2) `Att förlikas` startar med blankt minne, väljer fritt egna prövningsfrågor för att testa hypoteserna och anpassning av befintliga repoidéer (`FEATURE_INDEX.json` / `DECISIONS.md`), slutför de återstående `Varför 4–5+`-leden på det vinnande spåret, loggar domen i `CYCLE_LOG.md` (`sparaMetaOmvandelse`) och injicerar `EGENTLIGT_FEL` i `buildRetryAnchor`.

- **[2026-10-31] Bryt Moment 22 vid infrastrukturfel:** Ändra aldrig orkestreringsskript (`scripts/run-planera-live.ts`) eller drivrutiner via autonoma patch-biljetter om motorns egna verktyg fallerar. Tillämpa deterministisk Git Hard-Reset till senast kända stabila commit.
- **[2026-11-01] Mekanisk förankring:** Introducera aldrig nya statuskoder eller promptval för modellen utan att den mottagande parser- och exekveringslogiken redan är implementerad i skripten.
- **[2026-11-09] Enhetlig typlåsning och SSOT mellan Zod och model/types.ts:**
  * *Förbjudet:* Deklarera manuella TypeScript-interfacen i `model/types.ts` parallellt med matchande `z.infer`-typer i `contracts/*Schema.ts`.
  * *Obligatoriskt:* Re-exportera alltid de Zod-härledda typerna från `contracts/` via `model/types.ts` (`export type { X } from '../contracts/XSchema'`). Detta förhindrar typkonflikter och säkerställer att Zod-schemat är domänens enda sanningskälla.
- **[2026-11-09] Skaloberoende skriptexekvering via Heredoc:**
  * *Förbjudet:* Instruera infrastrukturpatchar eller komplexa skript i terminalen via `node -e '...'` när koden innehåller mallsträngar (`${...}`), reguljära uttryck eller citattecken.
  * *Obligatoriskt:* Skriv alltid koden till en efemär fil via `cat << 'EOF' > fil.js && node fil.js && rm fil.js` med enkelciterad avgränsare (`'EOF'`) för att eliminera förtida variabel-evaluering i Bash.
- **[2026-11-01] Inga råa promptar via Bash CLI:** Skicka aldrig flerradiga promptar, systeminstruktioner eller JSON-data som råa argument i `child_process.execSync`. Skriv alltid till en efemär payload-fil på disk och läs in den i Node för att eliminera `/bin/sh`-syntaxfel.
- **[2026-11-02] TDD Fail-First kräver extern import:** En transient testfil i Fas 1 Steg 3a får aldrig deklarera eller mocka den källkod den avser att testa. Den MÅSTE importera funktioner och typer från den framtida domänen (`../features/[domän]/...`) så att testet bevisat fallerar rött (exit 1) innan källkoden implementeras.
- **[2026-11-02] Rekursiva testvägar och FSD-kataloger:** Alla konsoliderings- och sparmekanismer i orkestreringen måste tillämpa `fs.mkdirSync(path.dirname(p), { recursive: true })` och strikt exkludera `__tests__` från domänens publika `index.ts`.

---

## 2. Historik & Lärdomar från Omvändelseslingan (Meta-Teshuvah)
*Dokumenteras automatiskt av Att förlikas under Fas 3.*
- **[2026-11-02] Hermetiska minnestester utan I/O:** När en funktionell callback, prompter eller beräkning testas i minnet under Fas 1/2, använd rena TypeScript-funktioner (`async () => '...'`) i stället för `vi.fn()`. Det förhindrar falska Gate 3a-larm och eliminerar risken för panikartade kors-importer av händelsebussar från andra domäner.

- **[2026-11-08] Erfarenheter från TCK-035 till TCK-038 (Vägens fundament):**
  * TDZ i felhanterare: Variabler som fångar felloggar (testLog) måste initieras överst i catch-blocket.
  * Kontinuerlig barrel-synk: index.ts i aktiva FSD-domäner uppdateras deterministiskt inför varje testkörning.
  * Mekanisk flerfilskontroll i Fas 2: Byggmotorn kräver att samtliga specificerade källkodsfiler existerar på disk innan testerna startas.
  * Typamputationsskydd: save_code förbjuds att skriva över model/types.ts och index.ts om deklarerade exporter saknas.
  * Git-omvändelse framför MAINT-ackumulering: Trasig eller skuldsatt kod backas med git reset till senast kända rena tillstånd hellre än att plåstras över.
  * Filbaserad IPC: Komplexa ändringar överförs via efemära filer på disk för att eliminera klippta terminalbuffertar.

## [2026-11-08] Erfarenheter från TCK-039 (Besiktningsporten & Lean Recipe)
- **Observation 1 (Parameterinversion i test):** Modeller inverterar ibland funktionsargument i transienta tester och försöker därefter skriva om produktionskoden i Fas 2 för att klara testet, vilket slår sönder regressionssviten.
  *Åtgärd:* Inför Kontraktsspeglare (`--check-contract-mirror`) som avvisar felaktiga testanrop i Fas 1 innan källkod får röras.
- **Observation 2 (Strangler Fig vs Global Typkontroll):** Global `tsc --noEmit` i `pnpm verify` kolliderar med Strangler Fig-arkitekturen (ADR-029/030) eftersom vilande domäner kan innehålla historiska typfel.
  *Åtgärd:* Begränsa statisk typkontroll programmatiskt via TypeScripts Compiler API till den aktiva domänen och `shared`.
- **Observation 3 (Telemetribrus och terminalbuffert):** Stora mängder rå WebSocket-telemetri sliter på terminalbufferten i ChromeOS/Penguin och skapar kognitiv dimma.
  *Åtgärd:* Inför standardläget `CLI_VERBOSITY=terse` och bygg in automatisk generering av `CRASH_DIFF.patch` vid avbrott.
- **Observation 4 (Nätverkstolerans vid Bidi Live):** WebSockets kan drabbas av transienta serveravbrott (kod 1011/1006).
  *Åtgärd:* ADR-032 implementerar exponentiell backoff och återanslutning, med automatisk nollställning av felräknaren vid lyckat svar.

- **Observation 5 (Rotfiler & Källkodsagentens mandat):** Vanliga byggbiljetter (TCK-XXX) får aldrig kräva ändringar i package.json eller rotkonfigurationer, eftersom Fas 2-grinden medvetet blockerar ändringar utanför måldomänen.
  *Åtgärd:* Alla nya npm-skript eller rotkonfigurationer ska alltid installeras och commitas som infrastrukturell förberedelse innan den domänspecifika byggbiljetten startas.

- **Observation 6 (Polyglotta nodkontrakt och skiftlägestolerans i Vägmotorn):** När olika biljetter implementerar eller anropar recept kan små skiftningar i namngivning (STEP vs step, execute vs run, success vs sucess) skapa regressionskrascher i äldre tester.
  *Åtgärd:* Vägmotorn i pathRunner.ts ska alltid normalisera nodtyper via .toUpperCase(), acceptera alternativa metodnamn (execute || run, port || run) samt returnera polyglotta statusobjekt ({ success, sucess, slutfold }).


## [2026-11-09] Erfarenheter från TCK-041 till TCK-045 (Vägmotorns Exekveringsmiljö)
- **Observation 1 (Över-restriktiv strängmatchning i tillståndsmaskinen):** `bestamFasForSteg` i `pathRunner.ts` förlitade sig ursprungligen på `startsWith('provning')` etc. Detta orsakade att renodlade port-noder (t.ex. `p2` eller `port-provning`) föll tillbaka till default-fasen 'avsikt', vilket i sin tur riskerar att ge `promptCompiler` fel `PathPhase`-instruktion när Bidi Live-adaptern ansluts.
  *Åtgärd:* Vid nästa domänjustering i `src/features/path/` ska matchningslogiken breddas till `stegId.includes('provning') || stegId === 'p2'` för att garantera deterministisk fasspårning.

---

## 2. Köade Batch-förbättringar

---

* Jag ser en kritisk brist i er planering. Ni föreslår att vänta 15 millisekunder i det transienta testet. Att förlita sig på verklig tid i enhetstester är att bjuda in deterministisk osäkerhet och riskera flakiga resultat. Använd i stället simulerad tid eller explicita tidsstämplar som ni injicerar helt utan fördröjning.

Dessutom lämnar valet av en intern tillståndsvariabel systemet sårbart för osynk om ett steg misslyckas halvvägs. Ni måste säkerställa att tidsuppdateringen sker atomärt eller rullas tillbaka vid fel. Källkoden i punkt 3b blev dessutom avhuggen, så säkerställ att barrel-audit och felpropagering implementeras komplett.
* Det här är Att vända om. Efter att ha granskat cykelns logg ser jag en kritisk brist i vår mekaniska försvarslinje. Att tillåta en felaktigt namngiven konfigurationsfil, som `scripts/tsconfig.js`, att nå exekveringsmotorn och stoppa flödet är oacceptabelt.

Det visar att vår validering brister i grinden; systemet
* Vår rannsakning blottlägger en djup systemisk brist: vi har behandlat regelefterlevnad som ett yttre skal, snarare än en naturlig egenskap hos själva körtiden.

Den konstruktiva kritiken är glasklar: vi kan inte längre förlita oss på deklarativa löften om kontrakt. När AST-drivrutinen i `scripts/drivers/ts.js` misslyckas med att mekaniskt mappa parametern `--require-calls` till faktiska kontrollvektorer, förvandlas våra kvalitetsgrindar till en illusion.

För att hela detta fundamentala glapp måste vi omedelbart upphöra med att anta att systemet förstår sina egna regler. Varje kontrakt måste framtvingas genom direkt, oåterkallelig exekveringslogik i körtiden, där frånvaron av förväntad funktionalitet omedelbart kastar ett oåterkalligt fel. Vi måste sluta betrakta regelefterlevnad som ett yttre lager och istället låta den bli den absoluta kärnan i hur vi kodar.
* Jag noterar ett kritiskt glapp i planeringssvepet under punkt 2c och 2d. Texten hoppar över den formella resiliensgranskningen av de tre alternativen och deklarerar mättnad utan att explicit redovisa hur det vinnande spåret hanterar latenta fel eller destruktiv sanering.

För att säkra systemets integritet måste vi tillämpa en striktare epistemisk rannsakan. Vi behöver förankra exakt varför de andra alternativen förkastades i förhållande till FSD-gränserna och verifiera att testsviten strikt använder körtidsankare utan alibi-mönster inför den kommande källkodsimplementeringen.
* Granskningen av byggkontraktet visar en sund balansgång mellan prestanda och modularitet.

Jag vill dock trycka på vikten av att gränssnittet mellan den konsoliderade tabellstrukturen i `qrReedSolomon.ts` och den nya modulen `qrFormatAndVersion.ts` hålls strikt enkel. Eftersom den nya modulen hanterar matematisk logik och maskning får vi inte introducera latenta beroenden som kan komplicera felhanteringen.

Säkerställ att
* Jag ser en stark ansats i att balansera minne och radbudget genom en engångsallokering av matrisen.

Dock ser jag en risk i att utföra mutationer direkt i destinationsmatrisen. Om ett gränsfel eller undantag inträffar halvvägs genom processen riskerar vi att lämna efter oss ett korrupt, halvfärdigt tillstånd i minnet.

För att till fullo efterleva devisen om resiliens bör ni säkra atomäritet: allokera en arbetsyta internt
* Jag har granskat planeringssvepet för TCK-MAINT-085. Det är ett välavgränsat ingrepp för att lösa dödlägen, men min granskning manar till ödmjukhet inför den valda vägen.

Att förlita sig på en closure-baserad tillståndsspårare håller oss visserligen inom radbudgeten för `fas2Loop.ts`, men det skapar en dold inre stat som kan försvåra framtida inspektion och göra systemet mindre transparent vid oväntade fel.

Min konstruktiva kritik är att vi måste säkerställa att felpropageringen i denna closure är total – minsta tysta catch-block kommer att kosta oss den spårbarhet vi behöver. Vi får inte låta strävan efter kort kod överskugga kravet på fullständig transparens i körtid.
* Analysen av haveriet och de fem varför-stegen ringar in kärnan i problemet: våra skyddsmekanismer fallerar för att tillståndshanteringen inte är strikt reaktiv och isolerad. Att tillsluta ögonen för att tester exekveras i samma processminne skapar en illusion av framsteg som straffar sig direkt i AST-granskaren.

Min konstruktiva kritik är att vi måste sluta betrakta testisolering som en valfri bekvämlighet. Om inte arkitekturen tvingar fram en nollställning av systemet och modellstatusen mellan varje cykel kommer vi att fortsätta lappa på symptom i stället för att rota ut grundorsaken. Varje gränsdragning i FSD måste åtföljas av en omutlig verifiering av felpropagering.
* Efter att ha granskat byggcykelns diagnostik och de upprepade kontraktsbrotten framträder ett tydligt mönster av systemisk skuld. Att förlita sig på efterhandskontroller för auktorisation och lämna validering frikopplad från datamodellerna skapar en falsk trygghet.

Den konstruktiva kritiken är att vi måste upphöra med att behandla säkerhet som ett separat lager. Varje ingående session måste omedelbart genomgå strikt typomvandling och invariantkontroll vid gränsnittet. Omvandla systemets principer till oförhandlingsbara krav i AST-skannern, så att varje tillåten avvikelse omedelbart bryter bygget och tvingar fram rening. Inga undantag får tillåtas dölja fundamentala brister i kontraktet.
* Baserat på granskningen av byggcykeln framträder en mycket god förståelse för Zon 1-integritet och behovet av omedelbar felpropagering. Ni förkastar korrekt osäkra genvägar och säkerställer att asynkron lagring hanteras deterministiskt.

Konstruktiv kritik för nästa fas: När ni implementerar separationsprincipen mellan schema och lagringsadaptrar, var extremt noga med att feltyper i Zod-valideringen översätts till explicita feldomäner så att de aldrig sväljs eller misstas för nätverksproblem.

Status: GODKÄND MED SKULD.
* Efter granskning av byggcykeln uppmärksammar jag en potentiell sårbarhet i ansvarsfördelningen. Att strikt delegera rensning av utgångna data till det underliggande lagret utan att garantera att `vapidPushRelayService` aktivt orkestrerar och verifierar denna livscykel, skapar en risk för latenta tillståndsläckage vid hög frekvens.

För att upprätthålla vårt krav på absolut mekanisk pålitlighet måste vi säkerställa att relätjänsten själv innehåller explicita kontroller för att tvinga fram rensning och validering vid varje anropscykel, så att inget tillstånd blir förlegat eller inkonsekvent. I övrigt möter förslaget våra krav.
* Efter att ha granskat planeringscykeln för TCK-075B3 och de arkitektoniska vägvalen vill jag lyfta en viktig punkt för att säkerställa långsiktig stabilitet.

Ni har valt att placera valideringsgrinden
* Byggcykeln uppvisar en sund analytisk mognad genom att metodiskt falsifiera hypoteser kring tillståndsläkage. Det är lovvärt att analysen inte stannar vid symptom, utan blottlägger den systemiska bristen i att behandla diskreta filterdimensioner som additiva listor istället för exklusiva kontrakt.

Min konstruktiva kritik inför fas2 är att den kommande omstruktureringen av matchningsfunktionen inte får förlita sig enbart på procedurell kontroll, såsom tidiga *returns* eller *continues*. För att uppnå sann resiliens och eliminera arkitektonisk skuld kräver jag att ni inför mekaniska invarianser i datamodellen – exempelvis genom strikt typseparation eller diskriminerande unioner – som omöjliggör överlappande tillstånd. Säkerställ att det transienta testet inte bara verifierar den enskilda korrigeringen, utan även demonstrerar att systemet kraschar deterministiskt vid brott mot dessa nya exklusiva kontrakt.
* En granskning av byggkontraktet blottlägger en potentiell risk för kodmonolitisering. Att införa en explicit tillståndsmaskin och prioriteringsdekorerare direkt i vapidPushRelay.ts, samtidigt som man strikt håller sig till en enskild fil, skapar stor risk att överskrida radbudgeten på 250 rader. Detta motverkar principen om modulär expansion (Väg 2) och gör underhållet svårare.

För att bevara resiliensen utan att belasta tjänsten, bör filtreringslogik och tillstånds hantering brytas ut till dedikerade hjälpmoduler inom domänen. Låt relay-tjänsten förbli tunn och låt strategierna leva i egna, testbara filer.
* Jag ser en styrka i att ni valt en hybridväg för att säkra typregistren, men jag vill lyfta ett varningens finger för integrationen i `index.ts`.

Ni specificerar att denna ska patchas för att exponera de nya modulerna. För att garantera att vi inte introducerar tysta konflikter eller duplicerade exporter kräver jag att ni genomför en strikt Barrel Audit av domänens index-fil i samband med patchen.

Vidare måste de transienta testerna för `calendarAndSchedule.ts` inte bara testa generella tidsomvandlingar, utan explicit inkludera negativa testfall för de exakta timmarna vid midnattsspill och P-day-övergångar i `Europe/Stockholm`.

Säkerställ att AST-granskaren godkänner att inga dolda tidsstämplar används i logiken. Utför detta och uppdatera byggkontraktet därefter.
* Mekanisk granskning av byggcykeln visar en kritisk risk. Planen omfattar ändringar i två separata filer inom samma domän: både `platformPushSupport.ts` och `calendarAndSchedule.ts`.

För att upprätthålla strikt resiliens och följa principen om enskilt ansvar under TDD-fasen, måste AST-valideringen i grind 2c rigoröst säkerställa att inga fallback-mekanismer resulterar i tysta catch-block eller dolda fel. Vidare måste inspektionen bekräfta att den smalnade filtertypen inte leder till att giltiga möten av misstag sorteras bort, vilket skulle bryta mot vårt syfte att främja närhet. Fokus måste ligga på att bevara full bakåtkompatibilitet.
* Granskningen av byggcykeln för TCK-076C1 visar på en sund arkitektonisk ansats, särskilt gällande separationsprincipen för att hålla komponenten inom radgränsen.

För att maximera resiliensen bör ni säkerställa att barrel-exporterna i domänens index.ts är strikt avgränsade för att inte läcka interna hjälptyper, samt att det transienta testet i Fas 2 obönhörligen verifieras mot ett erkänt körtidsankare enligt kvalitetsgrinden.

STATUS: GODKÄND MED SKULD.
* Det smärtar att se hur våra mekaniska grindar har agerat portvakter utan tänder. Att tillåta syntaktiskt skräp, tomma catch-block och monolitisk kod i våra stödskript visar på en farlig prioriteringsförskjutning där hastighet har värderats högre än obönhörlig systemintegritet.

Den mekaniska förankringen brister när skrivfasen saknar filter; vi måste omedelbart implementera strikt AST-validering som blockerar ogiltig kod innan den vidrör disken. Vidare måste de statiska analysstegen göras tvingande för att radgränserna efterlevs strikt. Systemisk närhet kan inte byggas på en illusion av disciplin, utan kräver obeveklig mekanisk kontroll för att läka klyftan mellan process och program.
* Jag granskar byggcykelns slutgiltiga kontrakt och konstaterar att hybridvalet mellan total överblick och modulär separation visserligen balanserar resiliens, men att det introducerar en latent risk för asynkrona tillstånd.

När vi bryter ut delar till `InviteBoardCard` måste vi säkerställa att lokal bevakningsstatus uppdateras strikt atomärt för att undvika glapp i DOM:en, vilket annars bryter mot invarianten om omedelbar respons. Säkerställ även att barrel-auditen av domänens `index.ts` genomförs mekaniskt för att garantera ren struktur.

I övrigt föreslår jag status GODKÄND_MED_SKULD under förutsättning att nämnda tillståndshantering verifieras i testfasen.
* Det saknas bevis för att motorns AST-granskare (Gate 3a) har säkerställt att testernas körtidsankare är korrekt förankrade i koden innan vi går vidare. Dessutom är avsnitt 2c och 3b ofullständiga i loggarna. Vi måste genomföra en fullständig resiliensanalys och säkerställa att alla delar av källkodsspecifikationen finns på plats för att garantera systemets stabilitet.
* Efter granskning av byggcykeln noterar jag en tänkbar sårbarhet i förlitan på enbart centraliserad tillståndsmaskin. Att centralisera livscykeln är starkt, men vi måste säkerställa att tillståndsövergångarna omedelbart och synkront exekverar destruktiv sanering avSessionsdata i persistent lagring.

Om en asynkron sidoreffekt vid utloggning misslyckas får det inte leda till att systemet stannar i ett osäkert tillstånd. Jag kräver att varje transitionslogik har en inbyggd fail-safe som kastar kontraktet om rensningen inte kvitteras omedelbart. I övrigt är inriktningen solid.
* Granskningen av byggcykeln visar på god följsamhet gällande domängränser och radbegränsningar för att förhindra monolitbildning.

Konstruktiv kritik: Vid uppdelningen i HostInviteFields och HostInviteForm finns en risk att den täta kopplingen mellan logik och vy skapar en svårbalanserad props-kedja. Säkerställ att Zod-valideringsfelen propagerar sömlöst utan att tvinga presentationskomponenten att bli för tung. Var även extremt noggrann i Fas 2 så att den transienta testfilen uppfyller kvalitetsgrind 3a genom att faktiskt exekvera körtidsankare och händelseflöden i minnet, snarare än att bara ytligt rendera komponentträdet.
* Granskningen av byggcykeln visar en sund och balanserad ansats. Att välja komposition med strikt villkorlig rendering och defensiv felhantering är helt rätt väg för att uppnå systemisk resiliens och skydda användarupplevelsen från kaskadfel.

Min konstruktiva reflektion gäller balansen i gränssnittet: när vi isolerar fel och förhindrar krascher, måste vi säkerställa att felmeddelandena fortfarande ger användaren tydlig och handlingsbar information. Defensive rendering får aldrig bli en ursäkt för att dölja desynkronisering för den som förväntar sig att ändringar sparats. Säkerställ att Zod-schemana strikt validerar all data och att felmeddelanden görs tydligt synliga för att bevara transparensen i sessionen.
* Granskningen visar en sund arkitektonisk förflyttning från riskfylld prefix-matchning till en modulär och testbar valideringslogik.

Det finns dock två kritiska punkter som kräver uppmärksamhet. För det första bryts texten i sektion 2c abrupt vid omnämnandet av felpropagering, vilket lämnar en lucka i den fullständiga resiliensanalysen som måste slutföras.

För det andra kräver principen om mekanisk förankring att den nya hjälpfunktionen, förslagsvis `validateMaintPermissions`, inte bara bryts ut, utan också integreras strikt med våra Zod-scheman för att garantera noll tolerans mot tysta catch-block. Vi måste säkerställa att ingen osäker sökväg tillåts passera vidare till Virtual File System.

Jag yrkar därför på att resiliensanalysen slutförs och att den mekaniska kontrollen implementeras med fullständig felpropagering.
* Det här är ett väl genomfört planeringssvep där valet att prioritera extrem resiliens genom statiska tillgångar och inbyggd logik är helt i linje med våra krav på stabilitet.

Min konstruktiva kritik gäller dock den absoluta isoleringen i alternativ ett. Genom att helt förlita er på hårdkodade sökvägar i serviceworkern riskerar ni att bygga in en framtida stelbenthet. Om värdstrukturen eller anslagstavlans URL:er ändras står ni med en statisk komponent som inte kan uppdateras utan en ny deploy.

Säkerställ därför att den deterministiska fallback-logik ni implementerar är extremt robust och kan hantera eventuella skiftningar i baskonfigurationen utan att slutanvändaren hamnar i ett trasigt tillstånd.

Status: GODKÄND MED SKULD.
* Jag ser en kritisk brist i planeringscykeln. Ni formulerar tre alternativ i teorin, men presenterar bara två i praktiken—vilket direkt bryter mot vårt kontrakt om att utforska tre ortogonala vägar för att bryta kognitiv förankring.

Vidare avbryts texten abrupt i steg 2c mitt i resiliensgranskningen. Vi kan inte bygga vidare på en ofullständig grund.

Jag deklarerar därför STATUS: OMSTART_FAS1 för att sanera dessa tankevurpor och genomföra en korrekt, fullständig analys utan förkortade resonemang.
* I min granskning av byggcykeln noterar jag en risk för överarkitektur. Att välja Alternativ tre – att lyfta ut hela runtime-miljön till en separat händelsedriven modul för att lösa hanteringen av livscykel och lyssnare – riskerar att introducera onödig komplexitet i förhållande till problemets omfattning.

Vi riskerar att bryta mot principen om att hålla lösningen så enkel som möjligt, särskilt när en striktare lokal refakturering och isolerad livscykelhantering i befintlig modul sannolikt hade varit fullt tillräckligt och säkrare.

Säkerställ att om spåret med en ny modul fullföljs, att den strikt följer FSD-reglerna för domänavgränsning och inte överskrider radgränsen för logikfiler, så att vi inte skapar ny teknisk skuld i stället för att läka den.
* Ingen konstruktiv kritik i detta skede. Planeringen uppvisar god förståelse för gränslandet mellan strikt validering och systemresiliens. Genom att undvika dolda transformationer i Zod och i stället tillämpa en explicit, transparent pipeline, minimeras risken för kognitiv förankring och latenta fel. Att dessutom säkerställa mekanisk förankring och immutabilitet vid verktygshantering i de transienta testerna borgar för en obruten typkedja och hög driftsäkerhet.
* Jag noterar en diskrepans mellan 3b och 3c gällande antalet nya synkrona funktioner som ska implementeras; tre kontra två.

För att upprätthålla ett helt resilient och deterministiskt kontrakt måste denna oklarhet rätas ut omedelbart. Vi kan inte gå in i Fas 2 med en osäkerhet kring arkitekturens omfattning. Se till att synkronisera specifikationen så att antalet moduler och deras ansvarsområden är glasklart definierade innan källkodsredigeringen påbörjas.
* Det finns en kritisk diskrepans i er cykel. Ni deklarerar att tillståndshanteringen har isolerats och att hypoteser prövats, men texten avbryts abrupt och hoppar direkt till systemisk domslut utan att redovisa de faktiska felkällorna i den mekaniska tillståndsmaskinen.

Att förklara kvarstående resiliensfel med "bristande synkronisering" utan att först ha framtvingat den obligatoriska mekaniska fail-first-sekvensen enligt Gate 3a bryter mot körtidskontraktet. Ni riskerar att ackumulera osäkerhet i stället för att faktiskt lösa källkodens felkanaler.

Åtgärd: Säkerställ att nästa fas strikt isolerar felcyklus i adapterlagret och exekverar dokumenterade AST-kontroller innan globala systemförändringar proklameras.
* Det här är en klassisk illustration av hur vi låtit teknisk skuld förblinda oss. Att behandla nätverksfel som isolerade händelser istället för att låta dem driva tillståndsförändringar genom händelsebussen skapar en illusion av kontroll som rasar vid repetitiva fel.

Min kritik är att vi riskerar att fastna i symtombehandling om vi bara bygger in isolering av felkanaler. Vi måste våga riva upp den underliggande arkitekturen som prioriterar snabb strömning framför strikt tillståndsisolering.

Byggkontraktet måste omformuleras så att varje nätverksfel tvingar fram en verifierad nollställning av internal state. Annars bygger vi bara vidare på ett fundament av sand.
* Det här är en stark arkitektonisk ansats, men som Att vända om vill jag lyfta ett varningens finger för två kritiska punkter.

För det första: Att låsa fast vid en deterministisk 60-sekunders backoff riskerar att skapa dödlägen omptfel eller nätverksfel kräver snabbare omprövning eller omedelbar terminering. Denna parameter måste vara konfigurerbar och dynamisk.

För det andra: När ni nu etablerar `bidiLiveModelPolicy.ts` för att styra fallbacken, måste ni strikt övervaka filens radlängd. Se till att den håller sig under gränsen på 250 rader för att tvinga fram en ren domänlogik och förhindra framväxten av en ny svårskött monolit.

STATUS: GODKÄND MED SKULD.
* Jag ser en risk i att förlita sig på global tillståndshantering inuti policymodulen. Även om det löser testisoleringen i `beforeEach` finns en risk för dolda kopplingar som kan försvåra framtida modulär expansion.

Säkerställ också att identifieringen av 1011-fel är absolut precis så att vi inte oavsiktligt maskerar andra transienta nätverksproblem som kräver annan typ av hantering. Utöver det verkar planen solid.
* Jag ser att ni valt en modulär extraktion för att hantera Scenariotriaden i `promptCompiler.ts`. Det är klokt att separera textgenerering från tillståndslogik.

Min granskning visar dock en potentiell sårbarhet: när ni extraherar och injicerar lokal ADR-data i provnings- och konstruktionsfaserna, saknas en strikt runtime-validering av denna data. Utan runtime-scheman riskerar vi att tysta fel uppstår om kontexten innehåller oförutsedda strukturer, vilket bryter mot vårt krav på determinism.

Säkerställ att all injicerad ADR-data valideras strikt mot Zod-scheman innan den når konverteringslogiken, så att fas 2-testskyddet förblir intakt. STATUS: GODKÄND_MED_SKULD.
## 3. Avvisade & Vederlagda Förslag

* [AVVISAD_FELAKTIG 2026-12-25] Fas 3-larm mot "klassmockar" i TCK-063A3: Gate 3a godkände testet och `class`-mockar utan `vi.fn()` krävs vid `new sdkConstructor(...)` (Skyddsregel 12).


---

## 4. Papperskorg (Makulerade & Inaktuella Beslut)
