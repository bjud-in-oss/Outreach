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

* Efter granskning av byggcykeln noterar jag att strategin för biljettparsning följer uppsatta arkitekturprinciper och ADR-034 för webbläsarren exekvering. Uppdelningen i sektionsbaserad tokenisering och riktade RegEx balanserar precision väl mot
* Granskningen av byggkontraktet för `ticketParser.ts` blottlägger en potentiell risk. Att samla all logik, inklusive tillståndsmaskin och utökad exportextrahering, i en enda fil riskerar att bryta mot våra strikta radgränser och förhindra den modulära expansion vi eftersträvar.

För att garantera resiliens och respektera FSD-isolering bör ni utvärdera om delar av logiken kan brytas ut till separata hjälpfiler.

Vidare måste testspecifikationen strips granskas mot kvalitetsgrinden för Gate 3a: säkerställ att inga syntetiska spioner används i minnestesterna och att faktiska körtidsankare aktiveras för att verifiera asynkrona kontrakt i körtid.
* Det här är en väl genomförd reflektion och planering, men jag vill ändå flagga för en viktig punkt att bära med in i Fas 2.

I planeringsfasen (2d) fattas beslutet att välja en lättare modell framför den mer isolerade och komplexa `CompilerHost`-strukturen i Alternativ 2, för att undvika arkitektonisk skuld. Men i källkodsspecifikationen (3b) nämns det ändå att vi ska injicera en anpassad `CompilerHost` som simulerar en virtuell rot.

Här finns en uppenbar risk för begreppsförvirring eller att vi smyger in komplexiteten vi nyss valde bort. Säkerställ att den faktiska implementationen förblir strikt i linje med det lätta kontraktet och att ingen logik som förutsätter en fullskalig fysisk miljö läcker in i VFS-körtiden. Inga andra hinder identifierade.
* Jag har granskat byggcykelns dokumentation och vill lyfta ett viktigt ordförande- och försoningsperspektiv gällande övergången till Fas 2.

I steg 3c spikas kontraktet för ett "trestegsfilter i RAM" i `provningsport`. Här ser jag en latent risk för att vi bryter mot våra radgränser och FSD-principer om denna logik byggs monolitiskt. Eftersom vi i 2d valde "Modulär separation", måste filtrets tre steg strikt fördelas ut i dedikerade hjälpfunktioner eller moduler snarare än att samlas i `provningsport`.

Vidare saknas en explicit garanti i 3b för att vår AST-skanner kommer att exekveras mot dess nya underliggande moduler och inte enbart mot huvudporten. För att upprätthålla total transparens i felkanalerna kräver jag att implementeringen i Fas 2 strikt validerar att varje steg i filtret kastar och propagerar sina fel oavkortat till händelsebussen, utan att förlita sig på tysta generiska feltyper.
## 3. Avvisade & Vederlagda Förslag
* [AVVISAD_FELAKTIG 2026-12-25] Fas 3-larm i TCK-078 om saknad Zod-validering av lokal_adr: PromptCompileInputSchema.parse() körs redan på rad 5 i promptCompiler.ts.

* [AVVISAD_FELAKTIG 2026-12-25] Fas 3-larm mot "klassmockar" i TCK-063A3: Gate 3a godkände testet och `class`-mockar utan `vi.fn()` krävs vid `new sdkConstructor(...)` (Skyddsregel 12).


---

## 4. Papperskorg (Makulerade & Inaktuella Beslut)
