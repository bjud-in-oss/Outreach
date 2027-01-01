### Outreach – Levande Färdplan (v10.5)
<!-- AKTUELLT_LAGE_START -->
#### AKTUELLT_LÄGE_NU
* **Uppdaterad:** 2027-01-01 (Etapp 2 — Brosteg C)
* **Senaste gröna biljett:** TCK-084A (162f996, VERIFIED — mcp_bridge/tools/vfsOutlineHelper.ts + vfsReadAndSearchTools.ts) + 5 Spår 2 Factory TDD-skydd (gate3a-klyvning, prod-TESTBUGG/1:1-ombygge, Pre-Lock index.ts/TS2430 & .prototype, 4-mönsters FIXTURE-FAKTA, Fas 3-frikännande & klassmetoder i GRANNKONTRAKT)
* **Baslinje:** 163/163 testfiler (622/622 tester), 129 FSD-filer, 52 Factory TDD-testfiler (ADR-034 fryst till Brosteg D)
* **Nästa biljett:** TCK-084B (mcp_bridge/tools/codePatchTools.ts + contracts/mcpSchema.ts) -> därefter Brosteg D
* **ADR-läge:** 0 nya ADR:er (senast ADR-037)
<!-- AKTUELLT_LAGE_END -->

---

#### 1. Notebook-hygien och mättnadsregel
Varje notebook har exakt en roll för att hålla kontexten ren:
1. **Levande färdplan för outreach (denna bok – SSOT för planer):** Endast gällande helhetsplan, låsta vägval samt aktiv etapp- och biljettstatus (1 samlad huvudkälla).
2. **Outreach – Repo Docs:** Samlad stabil repo-dokumentation (`01-docs-och-konfig.md` via inkrementell `scripts/export-repomix.js`). Uppdateras bara när ADR:er, `SI_v10.5.md`, `AGENTS.md` eller etappstatus ändras på riktigt — aktiv domänkällkod (`andrade/feature-*.xml`) laddas upp 100 % direkt i chatten.
3. **Outreach – Biljettarkiv (TCK):** Endast biljettarkivet och biljettdeltan. Laddas tillsammans med källkodsfilerna (eftersom `01-docs-och-konfig.md` exkluderar `doc/.TICKETS/**`). Noll chattbrus.
4. **Outreach – Chattarkiv:** Råa historiska chattar. Laddas bara när ett äldre resonemang behöver slås upp.
5. **Idé- och förstudieböcker:** Avgränsade utredningar och UX-skördar — däribland **UX-skörd för Mötesbryggan**, **Outreach Förslag: Att lita på AI-kodagenter** och **Outreach Förslag: Gemini Live 1, Duplex 1 & Modellmigrering**.
6. **körning.md (ren engångslogg):** Endast färsk, ANSI-fri och nyckelmaskerad `korning.md` (sparas automatiskt till sidomappen `../outreach-live-repomix/korning.md` via `scripts/bygg-med-logg.js`). **Inga planer, beslut, råa kraschdiffar eller färdplaner lagras här** — korta systemlärdomar skrivs in direkt i denna färdplan.

**Mättnadsregel mot fabriksfällan:** Under en pågående etapp får nya utifrån-tips bara ändra ett redan låst vägval om de *bevisligen falsifierar* en säkerhets- eller arkitekturgaranti. Alla andra bra idéer parkeras till nästa mellanetapp.

---

#### 2. De sju låsta vägvalen

##### Vägval 1: Byggnadsställningen (`scripts/`) kontra det riktiga huset (`src/features/path/`) — *Spår A låst*
* **Finess-stopp i `scripts/`:** Vi lagar bara det akuta säkerhetsbältet i `scripts/` under Etapp 0 samt bevisade kvot-/tidsstopp (såsom `TCK-MAINT-082–084` och den avgränsade ROI-mellanlandningen i Bilaga 5.2). Inga nya funktioner byggs där.
* **Allt nytt i `src/features/path/`:** Gemensam deterministisk Vägmotor för både terminalen (`scripts/run-path.ts` + tunn `pathNodePorts.ts`), webbläsaren/AI Studio (Steg 1, 100 % webbläsarren utan Node/OS-binärer) samt framtida lokal Windows-dator (Steg 2).
* **Skrivskyddad dörrvakt:** Kvalitetsgrindar och kontrollanter ligger alltid *utanför* AI-agentens skrivräckvidd (VFS-värden i Steg 1; Go-dörrvakten `.exe` och enkel CI i Steg 2).

##### Vägval 2: Avsiktsporten och mänskligt handslag — *Spår C med valbart läge låst*
* **Klarspråk utan `.feature`-tvång:** Människan slipper Gherkin-filer, men varje löfte i Scenariotriaden måste i bakgrunden täckas av minst ett skarpt, körbart test.
* **Två valbara lägen:** **Snabbspår** (kör direkt) och **Samrådsläge** (`IntentClarificationCard`) med 0 tvångsfrågor när avsikten redan är tydlig.
* **Synlig Scenariotriad före aktivt godkännande:** *Att följa* (normalfallet), *Att vända om* (fel/kantfall) och *Att förlikas* (orört omfång + exakta svenska ordval på skärmen).
* **Inget tyst Enter:** Tomt Enter i `avsiktsport.ts` godkänner aldrig.
* **Symmetrisk `IntentReviewCard`:** Speglar efter gröna grindar vilka tre scenariolöften som bevisats (*Godkänn*, *Justera* eller *Ångra*).

##### Vägval 3: AI-modeller och protokoll — *Spår B + ADR-036 låst (uppdaterat 2026-12-19)*
* **Grindar före modellbyte:** Etapp 0 tätades först som omutlig måttstock.
* **Fas-baserad modellstyrning (`gemini-4-live` + `gemini-live-1`) med dubbelriktad sömlös `1011`-fallback på `@google/genai 3.9.0` (`v1beta`):**
  * **100 % protokollkompatibilitet:** Både `gemini-live-1` och `gemini-4-live` kör samma SDK (`3.9.0`), samma `v1beta`-endpoint, samma `BidiGenerateContent`-WebSocket och samma `MINIMAL` + `BLOCKING`-verktygskontrakt, vilket möjliggör säker modellväxling mellan efemära fassessioner.
  * **Under Etapp 1–2 (`scripts/` på Free Tier, efter ROI-mellanlandningen):** Låt `gemini-4-live` ta de ~10 pratsessionerna i **Fas 0, Fas 1, Fas 1.5 och Fas 3**, och reservera starkare **`gemini-live-1`** för **Fas 2 (kodning och testskrivning)** (utan `LIVE_THINKING_LEVEL`, så `MINIMAL` + `BLOCKING` bevaras). Vid kvotstopp (`1011` / `exceeded your current quota`, nollställs kl. 09:00 CET) växlar motorn automatiskt och sömlöst över till den andra modellen för resten av körningen utan blinda retries — alltid parat med **skarp `idleTimer`** (endast på text/verktyg) och **`ADR-019`-dödlägeskortslutning** så en omöjlig loop aldrig tömmer båda kvoterna.
  * **I Etapp 2 (`src/features/path/`):** Samma fas-styrda modellprofil (`model` + `fallbackModel`) och dubbelriktade sömlösa `1011`-fallback byggs in rent i `bidiLiveAdapter.ts` och `pathSchema.ts` (`TCK-072`, `TCK-073`, `TCK-063`), tillsammans med fas-styrd `thinkingLevel` (med engångs-nedväxling till `MINIMAL` + `BLOCKING` om `HIGH`/`NON_BLOCKING` ger 0 `toolCall`), korrekt avslutning (`turnComplete` vs `interactionStatus: 'IDLE'`) och cache-stabilt prefix för 95 % implicit context caching.
* **`gemini-live-duplex-1` avvaktas** för produktions- och kodbygge (primärt optimerad för engelska och saknar `BidiGenerateContent`).
* **Villkorad REST-sidoventil för `gemini-decision-2` / `gemini-decision-1`:** Enbart för slutna Ja/Nej-kontroller och *först om ett offline-prov på 5–10 gamla körloggar visar tydlig vinst* (med kövakt för 50K TPM).
* **Specialmodeller tillåtna i slutanvändarappar:** T.ex. `gemini-4-live-translate` och `gemini-transcribe-live-1`.

##### Vägval 4: Minne, lagring och PGlite — *Spår A + tretrappa i appar låst*
* **I byggverkstaden nu:** Enkla WAL + VFS/IndexedDB + Google Drive + `FEATURE_INDEX.json`. `node:fs` är bortstädat ur `wal_logger`, `parent_seq`/`portRelation` är förberedda, 1 ms-flaken är permanent botad (`TCK-070B`) och Drive-manifestet hålls rent. PGlite i byggmotorn parkeras som framtida RAM-turbo.
* **Cykelbunden VFS-snapshot-garanti (designinvariant inför VFS-kärnan i `src/features/path/`):** En rollback får *endast* återställa en ögonblicksbild som skapats inom *samma* aktiva byggcykel (bunden till körningens `cycleId` i RAM/VFS) — aldrig en kvarliggande backup-kopia från en tidigare körning. En avbruten eller nekad cykel rensar alltid cykelns egna ospårade `transient_*.test.ts` och halvskapade källkodsfiler men rör aldrig användarens biljettfiler under `doc/.TICKETS/`. *(Under den tillfälliga `scripts/`-ställningen gäller rutinregeln att committa `doc/` före `TCK-MAINT` och vid avbrott köra `git checkout -- scripts/ && git clean -fd scripts/`.)*
* **Tretrappa för lagring i slutanvändarappar:**
  1. *Zon 1 – Kyrko- och missionsappar (Mötesbryggan):* **0 % deltagar- och medlemsdata.** Tunn, självraderande relä-databas (Firebase) *enbart för själva aktiviteten* och anonyma Web Push-nycklar, där arrangörens egen SMS-verifierade kontaktväg lagras med aktivt samtycke och raderas automatiskt 1 timme efter starttid / vid sluttid. Alla svar går direkt människa-till-människa via vanlig `sms:` / `tel:`.
  2. *Zon 2 – Privata familje- och enmansappar (utanför kyrkan):* **PGlite** lokalt i enheten (IndexedDB + valfri egen Drive-backup) under hushållsundantaget. Tester körs alltid mot äkta, självrensande PGlite i RAM med AST-spärr mot strängkonkatenerad SQL.
  3. *Delade flerspelarappar utanför kyrkans medlemsdata:* Firebase Firestore eller Cloud SQL när realtidsdelning krävs utanför Zon 1.

##### Vägval 5: Grundlagens gränser (ADR-034 och reviderad ADR-035) — *Spår A låst*
* **ADR-034 (Tvåstegstrappan):** 100 % webbläsarren kärna i `src/features/path/` utan Git/OS-binärer (Steg 1); skrivskyddat ytterlager på Windows-dator med Go-dörrvakt och CI (Steg 2).
* **ADR-035 (Två dataskyddszoner, EES-klargörande & Factory TDD — reviderad 2026-12-14):**
  * *Zon 1 – Kyrko- och missionszonen (alltid standardläge):* **0 % deltagar- och medlemsdata** — absolut förbud mot deltagarlistor eller personregister både på server och lokalt i enheten. Tillåter en tunn, självraderande relä-databas enbart för aktivitetskort och anonyma Web Push-prenumerationer, där arrangören aldrig är anonym (egen SMS-verifierad kontaktuppgift med aktivt samtycke, kryssruta mot tredje parts uppgifter/hemadresser, endast ungefärligt område och automatisk radering efter sluttid). Anonyma lokala UI-val på besökarens egen enhet (språk, högkontrast, lokalt bevakade aktivitets-ID:n) är tillåtna.
  * *Zon 2 – Privata familje- och enmansappar (kräver alltid aktivt val):* Varaktig lokal lagring (PGlite/IndexedDB + egen Drive) under GDPR:s hushållsundantag. AI:n får aldrig växla från Zon 1 till Zon 2 på egen hand.
  * *EES-klargörande:* Google Free Tier inom Sverige/EES omfattas av samma skydd mot modellträning som betalnivån (teknisk kvotfråga inom EES; varning behålls utanför EES).
  * *Factory TDD:* Varje ny eller ändrad grind kräver ett permanent negativt enhetstest i en egen fokuserad testfil ("Grind först, Skill sedan").

##### Vägval 6: Tvåfilsspärren och 250-raderstaket — *Spår A låst (med mätbar omprövning på `gemini-live-1`)*
* **Permanent arkitekturhygien:** Max 250 rader för logik/skript, max 125 rader för `.tsx`-komponenter och 1 FSD-domän per biljett. Väx i sidled med små moduler och egna fokuserade, negativa testfiler.
* **Tidsbunden modellbroms:** Högst **2 befintliga målfiler** per biljett (max 4 filer totalt inkl. nya filer) för att undvika `apply_patch`-krascher och TPM-spikar.
* **Mätbar omprövning:** Efter 3–5 gröna produktkörningar utvärderas spärren med riktiga kördata för att avgöra om gränsen för befintliga målfiler tryggt kan höjas till 3–4 igen.

##### Vägval 7: Första slutanvändarspår och Kaizen-oscillation — *Spår A låst (fältjusterad 2026-12-21)*
* **Mötesbryggan Skiva 1 (`motesbryggan_invite`)** byggs utifrån **UX-skörd för Mötesbryggan** med omvänd, grupptrycksfri **kalender/tidslinje som huvudaxel** (*Idag / Imorgon / Kommande dagar*), *Telefon (5 min varsel)* som förstaval, handboksanpassning för missionärernas regler (*P-day måndag* 18:00–21:00, tis–sön 10:00–21:00 med hemkomst 21:00/21:30, enkelt sällskapskrav enligt 2.3.3 & 2.4.5/3.5.1: `'alla'` / `'kvinnor_eller_par'` / `'man_eller_par'`), de **13 församlingsområdena som diskret platsbricka & frivilligt sidofilter** (t.ex. för träffar/middagsbjudning i vänners närområde utan att några vänners namn/adresser lagras — 14-polygons SVG-gränskartan utgår), SMS-kodupplåsning (60 dagar på egen mobil, **"Delad dator / FamilySearch-centret"**-sessionsläge utan kvarliggande inloggning eftersom missionärernas tjänstemobiler har spärrad webbläsare men tar emot SMS och öppnar webben i FamilySearch-centret), 5 språk + högkontrast, 1-klicks notisprenumeration, **återanvänd beprövad iPhone-guide ur `~/Samordning`**, lokal SVG-QR, mjuk push-bevakning vid `sms:`-svar samt **egen lättvikts-PWA (`motesbryggan.html`)** skild från byggmotorns `src/App.tsx`.

---

#### 3. Gyllene regeln för grindar kontra Skills
**Grind med negativt test först, kort mall i Skill sedan:** Binära regler (skrivräckvidd, filstorlek, syntaxfel i RAM, domänscopad TypeScript-typkontroll, `.skip`/`.only`, `eval`/`execSync`, Node-inbyggda importer i webbläsarkod, `require()` i ESM-tester, oanvända importer/SUT-funktioner, utfasade modell-/API-strängar, okända paketimporter och utgående BYOK-nycklar) vaktas av deterministiska kodgrindar med negativa tester — medan `SKILL.md` och `WAYFINDER_PROMPT.md` enbart bär omdöme, empati, hjärtslagskvittens och positiva designmönster.

---

#### 4. Genomförande och exakta biljetter i fem etapper
*Äldre biljetter i `doc/TICKETS.md`: `TCK-062`, `TCK-064`, `TCK-065` och `TCK-068` är `VERIFIED`. Gamla `TCK-MAINT-070.md` är raderad och väntande `TCK-MAINT-080`, `TCK-063`, `TCK-066` och `TCK-067` är sanerade från global `pnpm lint` till `npx tsc -p scripts/tsconfig.json --noEmit`.*

##### Etapp 0: Våning 0 — Täta säkerhetsbältet, nollställ TS-fel och synka grundlagen — *100 % KLAR & PUSHAD (baslinje `last-known-green`: 55/55 testfiler, 157/157 tester)*
1. **`TCK-MAINT-070B` (KLAR & VERIFIED):** Rättade de 2 typfelen i `scripts/samrad.ts` och `scripts/run-path.ts` samt tillät `.ts`-importer i `scripts/tsconfig.json`.
2. **`TCK-MAINT-070A`, `TCK-MAINT-070D` & `TCK-MAINT-070E` (KLARA & VERIFIED):** `gate2cGuard.js` (`--domain` + 0-filsspärr) delegerad i `scripts/drivers/ts.js` med negativt CLI-test, och Fas 2-skrivräckvidden låst i `scripts/lib/fas2Tooling.ts` via `scripts/lib/fas2ScopeGuard.js` + `scripts/__tests__/fas2ScopeGuard.test.ts`.
3. **Steg 2 – Sekventiella 2-filsbiljetter i `path` och `wal_logger` (KLARA & VERIFIED):**
   * **`TCK-069A`, `TCK-069A2`, `TCK-069A3` (`path`):** Enhetlig Zod SSOT (`z.infer`) och anropsbara funktionssignaturer i `contracts/pathSchema.ts` + `model/types.ts`.
   * **`TCK-069B` & `TCK-069B-BESIKTNINGSPORT` (`path`):** Rättade `konstextMinne` → `kontextMinne` i `engine/promptCompiler.ts` och sanerade `TS2308`-dubblettexporter.
   * **`TCK-069C` (`path`):** Harmoniserade `skapaStegExekverare` i `engine/runtimeAdapter.ts` och `korPathCykel`/`skapaPathOrkestrerare` i `engine/pathOrchestrator.ts`.
   * **`TCK-069D-AVSIKTSPORT` (`path`):** Avvisar tomt Enter i `engine/avsiktsport.ts` enligt Vägval 2.
   * **`TCK-070` & `TCK-070B` (`wal_logger`, pushad `f904977`):** Städade bort `node:fs`/`node:path` ur `engine/transientRingBuffer.ts`, införde Zod SSOT för `TransientDiagnosticEntry`, lade till valfria `parent_seq` + `portRelation` i `contracts/walSchema.ts` samt botade 1 ms-tidsstämpelflaken permanent med deterministisk `lastUpdatedAt` (`tck-070b.test.ts`).
4. **`TCK-MAINT-070C1` & `TCK-MAINT-070C2` (KLARA & VERIFIED):** Ofiltrerad `npx tsc -p scripts/tsconfig.json --noEmit` + `extractErrorSignature` aktiv i `scripts/lib/maintValidation.ts`; `scripts/lib/critiqueTriage.ts` synkad mot verkliga rubriker, bevarar historik/sektion 3, tömmer `## 4. Papperskorg` först och verifierad med `scripts/__tests__/critiqueTriage.test.ts`.
5. **Synkat dokument- och Skill-svep (KLAR & PUSHAD, `a0c6de6` + `ADR-036` 2026-12-16):** Uppdaterat `doc/SI_v10.5.md`, `AGENTS.md`, `doc/DECISIONS.md` (ADR-027, reviderad ADR-033, ADR-034, reviderad ADR-035, ADR-036), städat `doc/PROCESS_IMPROVEMENTS.md`, synkat `doc/TICKETS.md` samt bekräftat hjärtslagskvittens i `outreach-wayfinder`-skillen.
6. **`TCK-MAINT-082` (KLAR & PUSHAD, `063addd`):** Grönfältsspärr (`shouldRunDomainRegression`) i `scripts/lib/fas2Loop.ts` med eget test `scripts/__tests__/fas2LoopGreenfield.test.ts`.
7. **Live-stabilisering & `TCK-MAINT-083` (KLAR & VERIFIED):** `@google/genai 3.9.0`, `v1beta`, `MINIMAL` + synkrona `BLOCKING`-verktyg i `scripts/bidiLiveRunner.ts` (robust `idleTimer`, 300 s-marginal) samt kortare muntlig Fas 1.5 (Steg 3a–3c) i `scripts/lib/fas1Sweep.ts`. Aktiv `.env`: `LIVE_MODEL=gemini-live-1` (med `LIVE_MODEL=gemini-4-live` som kvotreserv).
8. **`TCK-MAINT-084` (KLAR & VERIFIED, 2026-12-17):** Dubbel syntaxspärr för TS/JS före skrivning i `scripts/lib/fas2Tooling.ts` och i Gate 3a (`scripts/drivers/ts.js`) via ren ESM-hjälpare `scripts/lib/gate3aSyntaxGuard.js` (`ts.transpileModule`, toppnivå `reportDiagnostics: true`, enbart `{ target, module, allowJs: true, jsx }`, `Boolean(d.file)`-filter) och Factory TDD-test `scripts/__tests__/gate3aSyntaxGuard.test.ts`. Baslinje: **55/55 testfiler (157/157 tester), 0 TS-fel, 82 FSD-filer godkända**.

##### Förberedelse före Etapp 1: UX-skörd av `~/Samordning` — *GENOMFÖRD & LÅST*
* Låst i **UX-skörd för Mötesbryggan** (inklusive `iphone_guide_och_plattformsst_d_skiva_1.md` och `omraden_granskarta_och_snabbsvar_skiva_1.md` med de 13 exakta församlingsområdena samt 5 svenska snabbsvarsfraser; 14-polygons SVG-gränskartan parkerad efter fältavstämning 2026-12-21).

##### Etapp 1: Första riktiga appen — Mötesbryggan Skiva 1 (`motesbryggan_invite`) — *AKTIV ETAPP*
*Byggs i små, fokuserade produktbiljetter under 4-filstaket, 250 rader per `.ts`, 125 rader per `.tsx` och 0 nya tredjepartsberoenden. (Notera numreringen: `TCK-072` och `TCK-073` är reserverade och parkerade i `doc/.TICKETS/` för `src/features/path/` i Etapp 2, så Mötesbryggan fortsätter på `TCK-074`–`TCK-077`.)*
1. **Produktbiljett 1A (`TCK-071` – *KLAR, VERIFIED & PUSHAD `f2cc1bf`* – Zod-kontrakt, TTL & `sms:`/`tel:`/`.ics`-hjälpare):** Aktivitetskontrakt (3 syften, *Telefon (5 min varsel)* / Video / På plats, de 13 församlingsområdena, 1-timmes självradering, Zon 1-spärr), iOS/Android-säker `sms:`-byggare med push-rad och 5 svenska snabbsvar, `tel:`-byggare och spårningsfri `.ics`-hjälpare. Konsoliderad med 10 skarpa tester i `src/features/motesbryggan_invite/__tests__/inviteSchema.test.ts` (baslinje: **56/56 testfiler, 167/167 tester, 85 FSD-filer**).
2. **Produktbiljett 1B (`TCK-074` – *100 % KLAR, VERIFIED & MOBILKAMERA-PROVSKANNAD* – Äkta lokal ISO/IEC 18004 SVG-QR-motor utan externa paket):**
   * **`TCK-074A` (KLAR & VERIFIED):** Äkta GF(256) Reed-Solomon, Version 1–20 och flerblocks-interfoliering i `utils/qrReedSolomon.ts`.
   * **`TCK-074B1` (KLAR & VERIFIED, `a1a94c9`):** Gemensam ISO-kodordstabell (`TOTAL_CODEWORDS` för L/M, korta block före långa) samt BCH(15,5)-formatbitar, BCH(18,6)-versionsbitar, alignment-tabell och ISO-masker 0–7 i `utils/qrFormatAndVersion.ts`.
   * **`TCK-074B2` (KLAR & VERIFIED):** Grundläggande ISO/IEC 18004-matrisbygge i `utils/qrMatrix.ts`.
   * **`TCK-074C1` (KLAR & VERIFIED):** Slutpolerad `utils/qrMatrix.ts` (timing-gräns `8..size-9`, parvis 2-kolumners sicksack med kolumnskift vid kolumn 6 samt automatiskt maskval 0–7).
   * **`TCK-074C2` (KLAR, VERIFIED & MOBILKAMERA-PROVSKANNAD):** Lokal Zod-validerad SVG-renderare i `utils/localQrSvg.ts` (minst 4 modulers tyst zon, heltals-`viewBox="0 0 N N"`, högkontrastläge, URI-spärr). Alla tre QR-typerna (delningslänk, svensk `sms:`-länk och högkontrastläge) skannade rent med mobilkamera!
3. **Kort ROI-mellanlandning — *100 % KLAR, VERIFIED & PUSHAD (`e43ef54`, `48a52a0`, `d2cacf5`)*:**
   - **Steg A (`e43ef54`):** Vitest 5 `test.projects` i `vite.config.ts` (`node` för `.test.ts`/`.test.js`, `happy-dom` för `.test.tsx` — ~8,4 s totalt, ~2,0 s för `scripts/__tests__/`).
   - **Steg B (`TCK-MAINT-085`, `48a52a0`, `TCK-MAINT-086` `d2cacf5`):** `createAdr019DeadlockTracker` i `fas2Loop.ts`, scopad Fas 3-diff + `n`-val (`src/ scripts/`) i `fas3Consolidation.ts`, `liveModelPolicy.ts` + `bidiLiveRunner.ts` (327/345 rader, `onopen`-vakt, `setupComplete`-säker räknare, skarp `idleTimer`, `LIVE_MODEL_CHAT`/`LIVE_MODEL`, sticky `1011`-fallback) + `.gitignore` (`doc/LAST_CYCLE/`) & mellan-flush av `korning.md` vid `❓ [`.
4. **Produktbiljett 2 (`TCK-075A`–`TCK-075C2` — *100 % KLAR, VERIFIED & PUSHAD `69fc2d8`* — 0 nya npm-beroenden, `ADR-037`):**
   - **`TCK-075A` (KLAR, VERIFIED & PUSHAD, `4dc477c`):** `contracts/relayAndAuthSchema.ts` + `services/firebaseInviteRelay.ts` (60-dagars SMS-upplåsning, `https://`-validerad Firebase REST-relä, självradering 1 h efter `startsAtMs`, *Ändra tid/plats*, *Sällskap hittat — ta bort lappen*; 3 skarpa tester i `relayAndAuthSchema.test.ts`).
   - **`TCK-075B` (SUPERSEDED / reverterad från `8efb76c`):** Kluven efter källkodskoll (synkront test under ADR-019 ledde till stympad REST-adapter med 6 `throw`-stubbar + `'sub-dummy'`-alibi).
   - **`TCK-075B1` (KLAR, VERIFIED & PUSHAD, `fd55ac2`):** `contracts/vapidPushSchema.ts` + `services/firebasePushStore.ts` + `index.ts` (ren `urlBase64ToUint8Array`, strikta Zon 1-scheman för 13 områden + *"Alla telefonträffar i hela stan"* + `watchedInviteIds` + `reminderOptIn`, samt 100 % `Promise`-baserad `PushSubscriptionStore` i RAM och över HTTPS Firebase REST; 12 tester i `vapidPushSchema.test.ts`).
   - **`TCK-075B2` & `TCK-075B3` (KLARA, VERIFIED & PUSHADE, `81c6e22` & `915ee76` — 67/67 filer, 223/223 tester, 94 FSD-filer, 0 TS-fel i `vapidPushRelay.ts`):** `services/vapidPushRelay.ts` + `index.ts` (100 % asynkron relätjänst med orsaksstyrd `reason`-matchning, anonyma läskvitton, väckarklocke-/snooze-påminnelser som tystnar omedelbart vid `sallskap_hittat`, strikt Zod-`.parse()` före lagring och fysisk självradering; 4 + 3 tester i `vapidPushRelay.test.ts` + `tck-075b3.test.ts`).
   - **`TCK-075C1` & `TCK-075C2` (KLARA, VERIFIED & PUSHADE, `2412e5b` & `69fc2d8` — 69/69 filer, 228/228 tester, 94 FSD-filer):** Handboksanpassning av sällskapskrav (2.3.3 & 2.4.5/3.5.1): bakåtkompatibelt `audience` (`'alla'` [default] / `'kvinnor_eller_par'` / `'man_eller_par'`) i `inviteSchema.ts`, anonymt `audienceFilter` (`'alla'` / `'kvinnor'` / `'man'`) i `inviteSchema.ts` + `vapidPushSchema.ts`, samt ren inkoppling i `registerSubscription` och `matchSubscribersForInvite` i `services/vapidPushRelay.ts` (där `'alla'`-kort alltid matchar och `watchedInviteIds` har företräde; 4 + 1 tester i `tck-075c1.test.ts` & `tck-075c2.test.ts`).
5. **Produktbiljett 3 (*PÅGÅENDE — `TCK-076A`, `TCK-076B`, `TCK-076A2` KLARA; NÄSTA: `TCK-076C`* — klyvs under 125-raderstaket för `.tsx`, kalenderfokus utan SVG-karta):** `TCK-076A` 5-språkig ordbok + kalendergruppering (*Idag / Imorgon / Kommande dagar*) + missionärernas schemaregler (P-day måndag 18:00–21:00, tis–sön 10:00–21:00, hemkomst 21:00/21:30); `TCK-076B` iOS/standalone-detektion + skördad `IosPushGuide.tsx`; `TCK-076C` kalenderdriven öppen anslagstavla (Mosiah 2:17, högkontrast, *"Mina bevakade aktiviteter"*) + 1-klicks notisprenumeration & frivilligt publik-/områdesfilter (sällskapskrav + diskreta stadsdelsbrickor över 13 områden + *"Alla telefonträffar i hela stan"*).
6. **Produktbiljett 4 (`TCK-077A`–`TCK-077B` — klyvs under 125-raderstaket för `.tsx`):** `TCK-077A` detaljkort/svarsvy (mjuk push-bevakning, 5 snabbsvar, `sms:`/`tel:`, lokal `.ics`, SVG-QR, utgångslås, diskret integritetsnotis vid hembesök/middagsbjudning med vänner); `TCK-077B` 1-minutsformulär för FamilySearch-centret & församlingsmissionsledare (*Telefon (5 min varsel)*, handboksval för sällskap 2.3.3/2.4.5, måndag P-day-påminnelse, **"Delad dator / FamilySearch-centret"**-sessionsläge med *"Logga ut nu"*, samtyckeslås, *Ändra tid/plats*, *Sällskap hittat — ta bort lappen*) + avslutande `TCK-MAINT` för egen lättvikts-PWA (`motesbryggan.html`, `src/motesbryggan-main.tsx`, `public/manifest.webmanifest`, `public/sw.js` + `'public/'` i `fas2ScopeGuard.js`; byggmotorns `src/App.tsx` lämnas orörd). *(Framtida fälttillval i Skiva 2 om behov uppstår: lätt Google Sheet-brygga för missionärernas mobiler.)*

##### Etapp 2: Kärnskifte till `src/features/path/`, Live 1-paritet (`TCK-072`/`TCK-073`/`TCK-063`), Korg 1-skydd & källkodsverifierad motorhygien

###### Bryggkarta: Från Byggnadsställningen (`scripts/`) till Vägen (`src/features/path/`) — *100 % källkodsverifierad*
*Arkitekturprincip: **En gemensam 100 % webbläsarren hjärna (`src/features/path/`) + två tunna kroppar** — Terminal-adaptern (`scripts/run-path.ts` + `scripts/lib/pathNodePorts.ts`) för Linux/Penguin och senare Windows/.exe, samt Webbläsar-adaptern (Etapp 3 / AI Studio) mot `google_drive_sync` + `a2ui`. Vägen ger halverad kvotåtgång även i terminalen via `path-lean` (4 portar), 10 ms RAM-tester och 0 % dubbelbygge. Byggnadsställningen (`scripts/run-planera-live.ts`) ligger kvar som orörd backup tills `pnpm bygg:path --live` passerat 2–3 skarpa produktbiljetter i rad.*
* **Brosteg A — Skarp Live 1-motor & Promptkompilator (`src/features/path/`):** Byt ut `v1alpha`/`gemini-3.8-live`/`session.receiveStream()` i `bidiLiveAdapter.ts` mot `@google/genai 3.9.0` (`httpOptions: { apiVersion: 'v1beta' }`, `callbacks.onmessage`, `systemInstruction`, `gemini-live-1`, fas-styrd modellprofil `model` + `fallbackModel`, `thinkingLevel`, `turnComplete` vs `IDLE`, engångs-nedväxling vid 0 `toolCall`, `\btimeout\b`-retry, `idleTimer` bara på text/verktyg och **dubbelriktad sömlös engångs-fallback vid kvotstopp `1011`** utan blinda retries) samt vässa `promptCompiler.ts` (Scenariotriad i stället för Gherkin, 95 % cache-prefix, >72 % radbudgetvarning, ren minneslogik-regel och tidsstämpelinvariant).
* **Brosteg B — Webbläsarrena AST- & Typgrindar i RAM (`src/features/path/`):** Flytta över den beprövade AST-logiken från `scripts/drivers/ts.js`, `gate2cGuard.js` och `gate3aSyntaxGuard.js` till ren RAM-kod i `alibiInspector.ts` (ersätter dagens 45-raders regex), `provningsport.ts` (ANSI-tvättad Fail-First + `KRÄV_RÖTT_TEST`) och `konstruktionsport.ts` (domänscopad in-memory `tsc`, Node-importspärr, oanvända importer, `export { x }` dubbletter, ADR-017 >60 %-spärr, utfasade `v1alpha`/`gemini-3.8-live`, destruktiva mönster, sanera cirkulär självimport).
* **Brosteg C — FSD-ren Verktygs-, VFS- & Omvändelseloop (återanvänder befintliga `shared/` + `google_drive_sync/` + `mcp_bridge/`):**
  * *Utöka befintligt delat kontrakt i `src/shared/contracts/mcpToolContracts.ts`:* `IMcpDriveStore` har idag bara `applyPatch` — utöka kontraktet (eller lägg till `IWorkspaceVfs`) med `readFile` (inkl. `.js`→`.ts`/`.tsx`-fallback), `listFiles`, `createFile`, `applyPatch`, `snapshotCycle(cycleId)` och `restoreCycle(cycleId)` så att `path/` aldrig kors-importerar grandomäner.
  * *Återanvänd befintlig VFS & MCP-patchning utan dubbelbygge:* `src/features/google_drive_sync/model/driveStore.ts` har redan `vfsFiles` (`getVfsFile`, `setVfsFile`, `hasVfsFile`, `listVfsFiles`, `deleteVfsFile`, `applyPatch`) — komplettera med cykelbundna snapshots + ADR-017-spärr (och bryt loss ren VFS från React-hooken `useDriveStore` så Node-CLI kan importera utan React). `src/features/mcp_bridge/tools/codePatchTools.ts` + `mcpSchema.ts` kompletteras med `read_file`/`list_files`/`save_code`, bevarad exakt felkod (`FILE_NOT_FOUND`/`AMBIGUOUS_SEARCH_BLOCK`/`SEARCH_BLOCK_NOT_FOUND`) och flexibel `BLOCKING`/`NON_BLOCKING` i `BidiGenerateContentToolResponseSchema` (idag låst till `z.literal('NON_BLOCKING')`). *(Bonusfynd ur källkoden: harmonisera 1-arguments `bus.publish(envelope)` i `driveAuthLifeline.ts` och `mcpSwarmBridge.ts` med 2-arguments `SwarmEventBus.publish(type, payload)` i `src/shared/bus/swarmEventBus.ts` samt åtgärda tom `.catch(() => {})` i `driveAuthLifeline.ts:104`.)*
  * *Koppla ihop `path/`-hjärnan:* Låt `runtimeAdapter.ts` anropa `kompileraPrompt` + verktygsloop, laga `bestamFasForSteg` i `pathRunner.ts` (`port-provning`/`port-besiktning`), skicka vidare `config.maxYttreOmvandelseForsok` i `pathOrchestrator.ts` med cykelbunden rollback + 2-sessioners 5-Varför (`DOMÄN:` i Session 2), och härda `besiktningsport.ts` (filtrera bort `doc/LAST_CYCLE/**` och godkänd negativtest-`stderr`, tvinga `verify` → försegling → synk).
* **Brosteg D — Riktig Terminal-adapter & Skifte (`scripts/lib/pathNodePorts.ts`):** Ersätt dagens hårdkodade stubbar i `pathNodePorts.ts` (`{ existerar: true, antalRader: 50 }`, `{ godkand: true }`) med en tunn Node-implementation av det delade filkontraktet (lokal disk, `fas2ScopeGuard.js`, `Vitest`, `Git`), provkör 2–3 riktiga biljetter med `pnpm bygg:path --live` och peka därefter om `pnpm bygg` och pensionera `scripts/run-planera-live.ts` + `scripts/probe-live-codegen.ts`.

###### Detaljerad Etapp 2-checklista (biljetter & tekniska delkrav)
1. **Samordnad `path/`-synk till `gemini-live-1` (`ADR-036`), Live-resiliens & `.agents/skills/`:**
   * **Synka lokal Live-skill:** Kör `npx skills add google-gemini/gemini-skills --skill gemini-live-api-dev` vid etappstart så `.agents/skills/` matchar `gemini-live-1`.
   * **`TCK-072` (parkerad i `READY`):** Uppdatera `pathSchema.ts` och `bidiLiveAdapter.ts` från utfasad `gemini-3.8-live` + toppnivå `apiVersion: 'v1alpha'` + icke-existerande `session.receiveStream()` till `@google/genai 3.9.0` (`httpOptions: { apiVersion: 'v1beta' }`, `callbacks.onmessage`, `systemInstruction`, `responseModalities`, `gemini-live-1`, `fallbackModel: 'gemini-4-live'`, fas-styrd modellprofil, `thinkingLevel`), korrekt avslutningsförgrening (`turnComplete` i `MINIMAL`, `interactionStatus: 'IDLE'` i `LOW`/`MEDIUM`/`HIGH` så att `scripts/probe-live-codegen.ts` ersätts av `run-path.ts --live --dry-run`) samt automatisk engångs-nedväxling i ny ren session till `MINIMAL` + `BLOCKING` om en verktygskrävande `HIGH`/`NON_BLOCKING`-vända returnerar 0 `toolCall` (bevisat med negativt test). *(Komplettera biljetten med explicita delta-krav under **Mekanisk Acceptans:** före körning.)*
   * **`TCK-073` (parkerad i `READY`):** Uppdatera `promptCompiler.ts` (ta bort gammal Gherkin-text i `avsikt` mot ADR-033-Scenariotriaden) och `pathSchema.ts` med fas-styrd `thinkingLevel`, cache-stabilt prefix (95 % implicit context caching), 1-radig radbudgetvarning för befintliga målfiler >72 % av radtaket (>180/250 eller >90/125, motsvarande `getNearLimitWarnings`), tydlig regel att ren minneslogik inte kräver `WebSocket`/`window`-ankare samt 1-rads tidsstämpelinvariant (ej strikt `.toBe()` mellan två levande `new Date()`-anrop).
   * **`TCK-063`:** Höj default `maxRetries` i `bidiLiveAdapter.ts` från 5 till 6 (60 s + jitter på 6:e försöket), lägg till: (a) **direkt loggning av `event.reason` och automatisk dubbelriktad sömlös engångs-fallback till `fallbackModel` vid `1011` / `exceeded your current quota` i stället för 6 retries (avbryt direkt om även fallbacken slår i kvottak)**, (b) `\btimeout\b` i `isTransientLiveError` med garanterad `session.close()` i `finally` (aldrig retry på kvotfel), (c) `idleTimer` endast på ny text eller verktygsanrop (aldrig på tomma `~`-ljudpaket), samt sanera oanvänd cirkulär självimport (`from '../../path'`) och lägg till AST-/omfångsspärrar i `konstruktionsport.ts`.
      - *Handskakning & `ADR-019`-kompatibilitet:* Invänta `callbacks.onopen` (fallback utan `onopen`), nollställ `reconnectAttempts` bara vid textdelta/`toolCall` (ej `setupComplete`; negativt `1006`-test), behåll `receiveStream()`-gren för `tck-059`/`tck-061` och byt modell på `1011` när `fallbackModel` finns eller orsaken matchar kvotfel.
   * Kör offline-provet för `gemini-decision-2` / `gemini-decision-1` samt utvärdera efter 3–5 gröna produktkörningar om den tidsbundna modellbromsen (max 2 befintliga målfiler) ska behållas eller höjas till 3–4.
2. **Sanerade väntande biljetter & skarp inkoppling i `path/`:**
   * Städa 2 döda stubbar i `fas1Sweep.ts` → **`TCK-MAINT-080`**, **`TCK-066`** (rätta `let nyPapperskorg = [...papperskorg]` till `[]` i `metaReflection.ts`) och **`TCK-067`** (vid flytt av MAINT-besiktning till `pathOrchestrator.ts`: injicera delad `SessionAdapter` utan lokal hårdkodad `'gemini-4-live'` eller `process.env`-läsning).
   * **Källkodsverifierade glapp i `path/`-kärnan:** Laga `bestamFasForSteg` i `pathRunner.ts` så att `port-avsikt`, `port-provning` och `port-besiktning` mappas rätt (inte faller tillbaka på `'avsikt'`), skicka vidare `config.maxYttreOmvandelseForsok` från `pathOrchestrator.ts` till `exekveraRecept` (idag fast på default `1`), och koppla `skapaStegExekverare` i `runtimeAdapter.ts` mot `kompileraPrompt`.
3. **Korg 1-skydd & domänscopad typkontroll (Factory TDD med negativa tester i `src/features/path/`):**
   * **Domänscopad TypeScript-typkontroll i `konstruktionsport.ts`:** Kör in-memory `getPreEmitDiagnostics` strikt avgränsad till aktiv måldomän + `src/shared/` (utan `node:fs`/`execSync`, bevarar Strangler Fig) så att tysta `TS2304`/`TS2349`/`TS2353`-fel aldrig kan passera grönt till push.
   * **AST-spärrar i `konstruktionsport.ts`:** Spärra Node-inbyggda importer (`fs`, `path`, `module`, `child_process`, `url`, `node:*`) under `src/features/**`, oanvända importer i ändrade filer (undantaget FSD-barrels `export *`/`export { ... }`), dubblettexporter via `export { x }` (`ts.isExportDeclaration`), ADR-017-amputationsspärr (>60 % krympning), utfasade modell-/API-strängar (`gemini-3.8-live`, `v1alpha` i aktiv kod/styrfiler exkl. historiska ADR:er/loggar), samt in-memory-kontroll mot utfasade mönster deklarerade under *Destruktiva Handlingssteg* (stoppar 1-rads import-alibin och halvfärdiga patchar).
      - *Domänscopning, `process.exit`/0-test & lokal ADR:* Scopa `v1alpha`/`gemini-3.8-live`/`node:*`-spärren i `konstruktionsport.ts` till aktiv måldomän + `src/shared/` (Strangler Fig); spärra `process.exit()` och `0 test`-filer i `alibiInspector.ts` (2 negativa tester); injicera lokal `src/features/<domän>/doc/DECISIONS.md` i `promptCompiler.ts` (`ADR-004`).
      - *Grannfilsspärr även för `!isMaint`:* Blockera `apply_patch` på befintliga grannfiler utanför `**Målfiler:**` (utom domänens `index.ts`) samtidigt som `save_code` för nya hjälpfiler (Väg 2) tillåts — bevisas med negativt Factory TDD-test (fångar oplanerad sidoändring som i `TCK-075A`).
      - *Skydd mot kodstympning, `throw`-stubbar & testkomprimering (skörd 2026-12-20 ur `TCK-075B`):* (a) Avvisa `save_code` mekaniskt om filen redan finns i VFS/på disk — även om den skapades tidigare i samma byggcykel — så all självrättning tvingas gå via `apply_patch` (negativt test); (b) Utöka `ALIBI_STUBB` (`TCK-063`) så produktionsfunktioner/-metoder vars enda kroppssats är ett ovillkorligt `ThrowStatement` utan föregående villkor avvisas (tillåt villkorliga `if (...) throw`, exkludera test-fixtures; negativt test); (c) Behåll strikt max 250 rader `.ts`/125 `.tsx` för produktionskod men tillåt upp till 350 rader för testfiler (`*.test.ts`/`*.test.tsx`) så Steg 3a aldrig stryker acceptansfall (negativt test: prod 260 nekas, test 280 godkänns, test 360 nekas).
  - *Systemskörd 2026-12-22 (ur TCK-075A–TCK-076A, alla med negativa Factory TDD-tester i `src/features/path/`):*
    - Scopa både `getRequiredFiles()` och `.test.ts`/`.test.tsx`-valet i `pathRunner.ts`/`provningsport.ts` strikt till `**Målfiler:**`-raden (aldrig brödtext eller *Destruktiva Handlingssteg*).
    - Fas 0-spärr i `avsiktsport.ts`: neka `!isMaint`-biljetter om `**Målfiler:**` listar testfiler (`__tests__/` eller `.test/.spec`).
    - AST-spärr i `alibiInspector.ts` mot `as any`/`<any>` i nya transienta tester (Strangler Fig; använd `unknown` mot Zod).
    - AST-spärrar i `konstruktionsport.ts` mot global `.prototype`-mutering (`X.prototype.y = ...`, `Object.setPrototypeOf`/`defineProperty` på `.prototype`) och `===`/`!==` mot hårdkodade Unix-ms-tidsstämplar (`>= 1_500_000_000_000`) i produktionsvillkor.
    - Skärpt `besiktningsport.ts`: pausa alltid i `IntentReviewCard` vid borttagna/omskrivna element i exporterade `as const`-arrayer eller `z.enum([...])` efter självrättning, samt sätt `FÖRHÖJD RISK` deterministiskt i kod för alla kärnfiler oavsett diff-trunkering.
    - Härdad `bidiLiveAdapter.ts`: ensam ägare för `1011`-växlingen (exakt 2 anslutningsförsök vid handskaknings-`1011`, aldrig 3) samt avvisning av `toolCall` som innehåller råa `/<ctrl\d+>/`-kontrolltokens.
    - Handskaknings- och `ErrorEvent`-skydd i `bidiLiveAdapter.ts` (`TCK-063`, skörd `TCK-077B2`): `onerror` (`ErrorEvent`, t.ex. `getaddrinfo EAI_AGAIN`) och `onclose` (`1006`) delar en enda avslutningsvakt (`settled`) med garanterad rensning i `finally` så tillfälligt DNS-/socketfel aldrig utlöser `UnhandledPromiseRejection` innan återanslutningarna körs klart (negativt Factory TDD-test).
    - Fail-First-spärr mot externa paket i `provningsport.ts`: underkänn `Failed to resolve import` / `Cannot find package` för externa bare-specifiers direkt i Steg 3a, medan saknade lokala målmoduler under `../features/<domän>/` fortsatt godkänns som rött Fail-First (negativt Factory TDD-test).
   * **Uppgraderad `alibiInspector.ts` (från 45-raders regex till ren AST) & `provningsport.ts`:** AST-baserat portfabriksundantag knutet till biljettens målfiler och receptanrop (ersätter skör filnamnsmatchning `isDirectFactoryTest`), spärr mot `vi.spyOn` och importerade icke-typ-funktioner från `../features/` som aldrig anropas i `it()`/`test()` (fångar lokala simuleringar), spärr mot CommonJS `require(...)` i ESM-tester, ANSI-tvättad Fail-First-spärr mot `Transform failed`/`SyntaxError` och ohanterade `TypeError`/`ReferenceError` före `forvantatFel`-matchning (utan att störa legitima `expect(...).toThrow()`), återöppnad Prövningsport (`KRÄV_RÖTT_TEST`, max 2 försök) vid grönt Fail-First, samt facitregel om minst 1–2 oberoende facitvärden utifrån mot speglade rundtur-buggar.
   * **Övrigt Korg 1-skydd:** Utgående BYOK-nyckelspärr (Git + Drive), villkorlig `astMutator.js` på ändrade logikfiler, `vite build`-vakt och Factory TDD-krav även för underhållsbiljetter.
4. **Peka om `pnpm bygg`** till `src/features/path/` och pensionera `scripts/run-planera-live.ts` (samt `scripts/probe-live-codegen.ts`).
5. **Orkestrerings-, rollback-, VFS-, Vitest- och logghygien i `src/features/path/`:**
   * **Cykelbunden rollback & garanterad kraschstädning i `pathOrchestrator.ts`:** En avbruten, kraschad eller nekad cykel kasserar alltid sina egna registrerade `transient_*.test.ts` och halvskapade domänfiler i `finally`/felhanteraren (så nästa körning aldrig ärver gammalt skräp), men rör **aldrig** biljettfiler under `doc/.TICKETS/` eller användarens övriga ospårade filer.
   * **Ingen förtida stängning av konstruktionsloopen:** Stäng inte steget på första patchen (`modifiedFiles.includes(f)`) utan låt agenten avsluta turen naturligt; kortslut `ACTION LOOP` omedelbart vid `STATUS: OMSTART_FAS1` / `HAVERERAT_KONTRAKT` eller 0 verktygsanrop efter `ADR-019`-avslag, och lös felaktiga tester i VFS via karantän av produktionsfiler + återöppnad Prövningsport.
   * **Strikt transaktionsordning (`verify` → försegling/commit → synk):** I `besiktningsport.ts` och `driveWorkspaceHelper.ts` (samt vid eventuell ersättning av `scripts/synka.ts`) får inget manifest eller ingen commit skrivas förrän verifieringen passerat grönt.
   * **Ren besiktningsdiff (exkludera `doc/LAST_CYCLE/**`) & signaturskydd före auto-push:** Filtrera alltid bort `doc/LAST_CYCLE/**`, kraschdumpar och körloggar i `besiktningsport.ts` innan granskningsunderlaget skickas till människan/`IntentReviewCard` (men bevara alltid ändringar i `src/`, `scripts/` och styrdokument i `doc/`). Om Fas 2 genomgått självrättning och en exporterad funktionssignatur ändrats (t.ex. `Promise<T>` → `T`), pausa i `IntentReviewCard` i stället för tyst auto-push (negativt Factory TDD-test).
   * **Bevisbaserad & villkorlig Fas 3-kritik på väg mot autonom Wayfinder (`besiktningsport.ts` + `metaReflection.ts` / `TCK-066`):** Utlös Fas 3-kritik endast vid faktisk friktion (självrättning, omvändelse, AST-avslag, avbruten port eller explicit `meta`-läge), mata den med ett kompakt 4-komponents bevispaket (biljettens `**Mekanisk Acceptans:**`/`**Målfiler:**`, filtrerad domändiff + exporterade signaturer, komprimerad Fas 2-friktionslogg samt skördefilter ur `HARVEST_PROMPT_OF_SYSTEM_ERRORS.md`), och sortera bevislös retorik utan konkret fil-/symbol-/felbevis direkt till `Papperskorg` i `metaReflection.ts` (negativt Factory TDD-test).
   * **Deterministisk ESM-fallback (`.js` → `.ts`/`.tsx`) i VFS `read_file`:** Slå upp `.ts`/`.tsx` automatiskt när en agent läser en TypeScript-importväg med `.js`-ändelse (strikt inom tillåten läsräckvidd, aldrig `.env`/`.git`).
   * **Biljett-ID, målfiler, positiv funktionsparsning & 5-Varför-kontext:** Normalisera nya/aktiva biljett-ID till versaler i `pathSchema.ts` (undviker Linux-skiftlägeskrock på gemena suffix), matcha `**Målfiler:**` med ordgräns (`\b`) och `**Förutsättning:**` med bokstavssuffix (`TCK-(?:MAINT-)?\d+[A-Z0-9-]*`), parsa enbart positiva domänexporter för `--require-calls` (aldrig `.strict()`, JS-nyckelord `if`/`for`/`while`, `require` eller förbudssatser i backticks), och skicka alltid med `DOMÄN:` i 5-Varför Session 2 så att `FEATURE_INDEX.json` hålls komprimerad.
   * **Biljett-, SI- och dokumenthygien:** Sortera `## PRODUKT-BACKLOGG (TCK / Våning 2)` överst och `## KAIZEN-BACKLOGG (TCK-MAINT / Våning 1)` därunder med 1-rads Kaizen/Produkt-kvot (oförändrat `[x] **TCK-...** (VERIFIED)`-radformat), städa bort kvarliggande `(READY)` vid `VERIFIED`-markering, bevara `(SUPERSEDED)`-status så att biljettsynken aldrig skriver om `[x] **TCK-...** (SUPERSEDED)` till `(VERIFIED)` (skörd `TCK-075B1`, negativt Factory TDD-test), och låt SI-versionskontrollen även skanna rotfilerna (`README.md`, `AGENTS.md`).
      - *Statussynk & ADR-hygien:* Synka konsoliderade biljetter (`TCK-044`–`TCK-061`) till `[x] (VERIFIED)` i `doc/TICKETS.md`, håll `doc/LAST_CYCLE/` i `.gitignore` och gör `scripts/compress-adrs.js` dynamisk över `src/features/*/doc/DECISIONS.md`.
   * **Tvåkanals-loggning & ren fel-extraktion:** Kompakt terminalöverblick (~50 rader) + otrunkerad nyckelmaskerad svart låda (`doc/LAST_CYCLE/FULL_TRACE.log`); filtrera bort godkända negativtesters `stderr`-rader (`✓`) ur fel-extraktorn i `besiktningsport.ts` och `pathOrchestrator.ts` (men bevara alltid oklassificerad `stderr` om ingen explicit `FAIL`-sektion finns), samt gör en samlad städning av tillfälliga Fas 3-poster i `doc/PROCESS_IMPROVEMENTS.md` inför Etapp 2.
      - *Ping-pong-historik & `[HH:MM:SS]`-tidsstämplar:* Bifoga en 3-raders komprimerad felloggshistorik över tidigare självrättningsförsök i retry-ankaret (mot oscillation mellan två tester) samt `[HH:MM:SS]`-tidsstämplar i `FULL_TRACE.log` så datorvila direkt skiljs från API-hängning.

##### Etapp 3: Webb-provbänk och nästa slutanvändarspår
1. Svensk, kodfri provbänk i webbläsaren (`IntentClarificationCard`, `IntentReviewCard`, `path-seed`, cykelbundna VFS-snapshots och Single-Writer mot Drive).
   - *`ADR-036`-migrering av `gemini_live_swarm`:* Byt ut `v1alpha` / `gemini-3.8-live-extended-thinking` / `thinkingBudget` / `eval('require')('node:...')` i `geminiLiveSession.ts`, `sessionIntentAudio.ts` och `audioWorker.ts` mot `gemini-live-1` + `httpOptions: { apiVersion: 'v1beta' }` före webb-provbänken.
2. Nästa slutanvändarskiva efter verkligt behov: **Pappas (~80 år) alltid-redo samtalsstöd** (Zon 2 med lokal PGlite) *eller* **Mötesbryggan Skiva 2** (alla som arrangörer med lika lapp-moderering + frikopplad live-översättning).

##### Etapp 4: Steg 2-skalet på Windows-datorn och Korg 2 (vid fleranvändardrift)
1. Skrivskyddad Go-dörrvakt (`.exe`) på Windows-hemmadatorn med Google Drive-brevlåda.
2. **Korg 2-skydd:** Lättviktig GitHub Actions CI, Git pre-push-hook, 3-gångers omkörning mot skakiga tester och spärr mot krympande testantal (Korg 3 som ESLint/Semgrep/Stryker förblir avvisad).

---

#### 5. Bilaga / Reservplan: Byggnadsställningens kända gränser & prioriterad reparationsplan (`scripts/` + `vite.config.ts`)
*Notera om AI Studio: Byggnadsställningen (`scripts/`) bygger på Node/Linux (`fs`, `child_process`, `git`) och fungerar inte inuti webbläsaren i AI Studio — där är **Vägen (`src/features/path/`)** överlägsen (100 % webbläsarren enligt `ADR-034`). Denna sektion samlar både vår praktiska körhandbok och den prioriterade reparationsplanen (där **Nivå 1 och Nivå 2 körs som en kort ROI-mellanlandning allra först i nya chatten, före `TCK-075`**).*

##### 5.1 Byggnadsställningens 14 kända gränser (Körhandbok för biljetter & prompter idag)
1. **Inga förbudsord eller JS-nyckelord med `()` i backticks under `**Mekanisk Acceptans:**`:** Regexen i `scripts/lib/fas2Loop.ts` plockar annars upp t.ex. `if` eller `require` som krävda funktionsanrop i Gate 3a.
2. **Ange alltid exakta returtyper och tillåtna indata-/enum-värden i biljetten:** Eftersom `read_file` saknar `.js`→`.ts`-fallback och `ADR-019` låser ett feltest omedelbart (som `expected 250 >= 260` i `TCK-074C2`), minskar 1 rad med exakta värden/exempel feltest-risken drastiskt.
3. **Brownfield-biljetter måste alltid ha `**Mekanisk Acceptans:**` med minst 1 rött kontraktsdelta:** Annars blir transient-testet grönt mot befintlig kod och stoppas i Fail-First.
4. **En sak per biljett — särskilt när en målfil närmar sig 250 rader:** `scripts/` varnar inte i förväg (`getNearLimitWarnings` är oinkopplad) och `isFas2Complete()` stänger ibland loopen efter första lilla patchen.
5. **Strikt versala biljett-ID i filnamn (`TCK-074C2.md`) och enbart rena siffer-ID under `**Förutsättning:**`:** `run-planera-live.ts` kör `.toUpperCase()` på Linux och `ticketAndAnchor.ts` skannar hela `**Förutsättning:**`-raden efter `TCK-\d+` (även inom parentes) — nämn därför delbiljetter med bokstavssuffix utan `TCK-`-prefix på den raden (t.ex. `del 075B1`, aldrig `TCK-075B`).
6. **Städa `src/` med `git clean` efter varje avbrutet `!isMaint`-bygge:** Annars återanvänder `fas2Loop.ts` en kvarliggande trasig `transient_*.test.ts` vid nästa körning.
7. **Committa `doc/`, `AGENTS.md` och `.agents/` efter grön `pnpm verify` innan `pnpm bygg TCK-MAINT-*`:** Annars raderar `n`-valets globala `git clean -fd` ocommittade dokument och biljetter.
8. **Gör alltid snabb källkods-/typkoll efter grön `TCK-*`-biljett:** `pnpm verify` typkontrollerar inte enskilda `src/features/`-domäner och stoppar inte oanvända Node-importer i webbläsarkod.
9. **Håll Heredoc-block under ~1 KB (`>` sedan `>>`), aldrig `&& pnpm bygg` i samma långa inklistring, `~~~~bash` vid inre kodstaket:** Skyddar mot ChromeOS/Penguin-terminalens inklistringsbuffert.
10. **Fas-styrda modeller & sticky `1011`-reserv:** `.env` kör `LIVE_MODEL=gemini-live-1` (Fas 2) och `LIVE_MODEL_CHAT=gemini-4-live` (Fas 0/1/1.5/3) med sticky `1011`-växling.
11. **Nya modulvägar i transient-testet:** Importera direkt från `../features/<domän>/<mapp>/<fil>` (undvik `React`/`.tsx` i rena logikbiljetter) så Fail-First ger importfel i snabb `node`-miljö.
12. **Explicita `async`/`await`-signaturer & tunn filbudget per ny `.ts`-fil (skörd `TCK-075B`):** Skriv alltid ut `async`/`await`, `Promise<...>` och fulla argumentlistor direkt i `**Mekanisk Acceptans:**`, och skilj lagringsadapter (`firebase*Store.ts`) från affärs-/relätjänst (`*Relay.ts`) (max 1 adapter eller 1 tjänst ~4–7 metoder per 250-radersfil).
13. **Fast tidsankare, exakta importvägar & aldrig befintliga testfiler i `!isMaint`-målfiler (skörd `TCK-075C2`):** Ange alltid ett enda fast `baseNowMs`-ankare (blanda aldrig med `Date.now()` eller små heltal), exakt importväg och giltiga enum-värden (t.ex. `'Hisingen'`, aldrig `'Centrum'`) i `**Mekanisk Acceptans:**` — och lägg aldrig befintliga `__tests__/*.test.ts` som målfil i en vanlig `TCK-*`-biljett (`ADR-019` spärrar direkt skrivning dit).
14. **UI-testpaket & isolerad miljö (skörd `TCK-076B`):** Kontrollera alltid `package.json` före `.tsx`-biljetter — använd enbart `@testing-library/react` (`render`, `screen`, `fireEvent`) och inbyggda Vitest-assertions (aldrig `@testing-library/user-event` eller `@testing-library/jest-dom`), och ge webbläsarmiljöläsare en valfri `env = globalThis`-parameter så tester aldrig muterar `global.window`.

##### 5.2 Prioriterad reparationsplan för byggnadsställningen (efter ROI — *kräver inläsning av `02-scripts-del1/2.xml` före ändring*)
*Status 2026-12-19: Nivå 1 och Nivå 2 är **100 % KLARA & PUSHADE (`e43ef54`, `48a52a0`, `d2cacf5`)**.*
* **Nivå 1 — Körs ALLRA FÖRST i nya chatten, 0 Moment 22-risk (rör INTE `scripts/`, gäller även Etapp 2–3):**
  1. **Scopa `happy-dom` i `vite.config.ts`:** Sätt `environment: 'node'` som standard och ge bara `.tsx`-UI-tester `happy-dom` (tar bort ~67–69 % test-overhead och botar 5 000 ms-timeouten i `scripts/__tests__/`).
* **Nivå 2 — Körs direkt efter Nivå 1 (1–2 fokuserade `TCK-MAINT` före `TCK-075`, max 2 befintliga målfiler per biljett, Factory TDD):**
  1. **Kortslut `ADR-019`-dödläge i `scripts/lib/fas2Loop.ts`:** Om en självrättningsvända får `ADR-019`-avslag på testfilen och gör 0 källkodsmutationer, avbryt omedelbart med tydligt fel i stället för att bränna 30+ Live-sessioner och hela dygnskvoten på ett matematiskt omöjligt test (bevisat i `TCK-074C2`).
  2. **Fas-baserad modellstyrning + dubbelriktad sömlös `1011`-fallback + skarp `idleTimer` i `scripts/bidiLiveRunner.ts` (och fas-routing i `channelRunner.ts` / `run-planera-live.ts`):**
     * Låt `LIVE_MODEL_CHAT` (`gemini-4-live`) ta de ~10 pratsessionerna i Fas 0, 1, 1.5 och 3, och reservera `LIVE_MODEL` (`gemini-live-1`) för kodning/test i Fas 2.
     * Vid `1011` (`exceeded your current quota`), byt automatiskt och sömlöst en gång till reservmodellen för resten av körningen utan att krascha eller bränna 6 blinda retries (avbryt omedelbart om även reservmodellen får `1011`).
     * Låt `idleTimer` bara nollställas av ny text eller verktygsanrop (aldrig av tomma `~`-ljudpaket, vilket stoppar 5-minutershängningar på `gemini-4-live`). *(Kontrollera 345-raderstaket i `bidiLiveRunner.ts` mot `02-scripts-del1.xml` innan patchen ritas.)*
  3. **Minsta `n`-valssäkerhet i `scripts/lib/fas3Consolidation.ts` (valfri):** Begränsa `n`-valets `git clean -fd` till `src/ scripts/` så biljetter under `doc/.TICKETS/` aldrig kan försvinna.
* **Nivå 3 — Reparerar INTE i `scripts/` (dubbelarbete; byggs enbart i `src/features/path/` under Etapp 2):**
  * Karantän + återöppnad Prövningsport (`ADR-019`), 4-ports `path-lean`, domänscopad `tsc`, AST-spärr mot Node-importer/`require()`, `isFas2Complete()`-omskrivning, `.js`→`.ts` i `read_file`, ren besiktningsdiff och `getNearLimitWarnings`.

<!-- SYNC_2026_12_22_TCK076C -->
### Lägesuppdatering 2026-12-22 (efter TCK-076C1, TCK-MAINT-087 & TCK-076C2)
- **Ny grön baslinje (`765119f`):** 75/75 testfiler (255/255 tester), 102 FSD-filer godkända, 0 TS-fel i all ny TCK-076C-kod.
- **Produktbiljett 3 (100 % KLAR, VERIFIED & PUSHAD):** `TCK-076A`, `TCK-076B`, `TCK-076A2`, `TCK-076C1` (`BoardPushAndFilterPanel.tsx`) och `TCK-076C2` (`InviteBoardCard.tsx` + `OpenInviteBoard.tsx`). Nästa i Etapp 1: **Produktbiljett 4 (`TCK-077A`, `TCK-077B` + lättvikts-PWA)**.
- **Akut säkerhetsbälte (`TCK-MAINT-087`, KLAR & VERIFIED):** Bevarar `.tsx` med `(?:tsx|ts)\b` och `[ \t]*` i `ticketAndAnchor.ts`, `fas2Tooling.ts` och `fas2Recovery.ts` (+ 3 Factory TDD-tester i `scripts/__tests__/ticketAndAnchorTsx.test.ts`).
- **Liten valfri UI-puts (icke-blockerande):** Byt ut 2 hårdkodade svenska strängar i `OpenInviteBoard.tsx` mot `dict.highContrastLabel` och `dict.privacyPromise` vid lämplig städpassning.
- **3 parkerade Korg 1 / Etapp 2-skydd (byggs med negativa tester i `src/features/path/`, inte i `scripts/`):**
  1. Spärra `from 'vitest'` / `from '@testing-library/'` i produktionsfiler utanför `__tests__/` (`konstruktionsport.ts`).
  2. Spärra oinstallerade `jest-dom`-matchers (`toHaveAttribute`, `toBeInTheDocument`) i Steg 3a (`alibiInspector.ts`).
  3. Uppdatera `(VERIFIED)` i `doc/TICKETS.md` först *efter* godkänt `j`-val vid MAINT-besiktning (`TCK-067` / `pathOrchestrator.ts`) så `n`/`s` lämnar biljetten `READY`.
<!-- SYNC_2026_12_22_HARVEST2 -->
  4. Gör biljettsynken listtecken-tolerant (`/^[-*]\s+\[([ x])\]/`) i `src/features/path/` så både `- [x]` och `* [x]` bevarar `(VERIFIED)` (negativt Factory TDD-test).
  5. Håll en enda SSOT-parser för `getRequiredFiles` i `src/features/path/` med `(?:tsx|ts)\b` och horisontellt `[ \t]*` på enradig `**Målfiler:**` (motsvarande `TCK-MAINT-087`).

<!-- SYNC_2026_12_23_TCK077A -->
### Lägesuppdatering 2026-12-23 (efter TCK-077A1 & TCK-077A2)
- **Ny grön baslinje:** 77/77 testfiler (263/263 tester), 106 FSD-filer godkända, 0 nya TS-fel i `TCK-077A1`/`TCK-077A2` (enbart 2 kända äldre TS 5.8-typrader kvar i `qrFormatAndVersion.ts`/`qrReedSolomon.ts`).
- **Produktbiljett 4 pågående (`TCK-077A` 100 % KLAR, VERIFIED & PUSHAD):** `TCK-077A1` (`inviteDetailDictionary.ts`, `InviteReplyPanel.tsx`) och `TCK-077A2` (`ExpiredInviteLockView.tsx`, `InviteDetailView.tsx`, rättad `InviteReplyPanel.tsx`; tidigare `488d9da` reverterad rent). Nästa: **`TCK-077B`** + avslutande lättvikts-PWA (`motesbryggan.html`).
- **3 nya parkerade Etapp 2-skydd (låg ROI i `scripts/` med bara `TCK-077B` + PWA kvar; byggs med negativa Factory TDD-tester i `src/features/path/`):**
  6. Extrahera felrubrik per fallerande test (`FAIL`, `AssertionError`, `TestingLibraryElementError`, `Unable to find...`, `Expected`/`Received`) + kort DOM-rad *före* längdkapning i `besiktningsport.ts`/`pathOrchestrator.ts` så självrättning och 5-Varför aldrig blir blinda av första-15/sista-15-trunkering.
  7. Använd `extractErrorSignature` i stället för `.slice(0, 1000)` vid Fail-First-avslag i `provningsport.ts`, och lägg in bladfilsregel i `promptCompiler.ts` Steg 3a (importera nya målmoduler direkt, aldrig via befintlig `index.ts`-barrel före Fail-First).
  8. Stöd både `**Mekanisk Acceptans:**` och Markdown-rubriker (`#{2,4} Mekanisk Acceptans`) i biljettparserns SSOT i `src/features/path/` (med varning vid 0 träffar) så Gate 3a `--require-calls` aldrig förbikopplas tyst.
<!-- SYNC_2026_12_23_TCK077B1_SKORD -->
  9. Kör domänscopad in-memory typkontroll (`getPreEmitDiagnostics` avgränsad mot befintliga domänkontrakt + `src/shared/`) även på nya transienta tester i **Prövningsporten (Steg 3a)** *före* `ADR-019`-låsning (tillåt enbart saknade nya målmoduler), så påhittade typfält (t.ex. `id`/`authenticatedAtMs` på `HostUnlockSession` i `TCK-077B1`) aldrig kan låsas fast och tvinga Fas 2 till fusk-if-satser (negativt Factory TDD-test). *(Notering: `(READY)`→`(VERIFIED)`-städningen som återigen sågs i `TCK-077B1` står redan under Etapp 2 punkt 5 — täcks med negativt Factory TDD-test där.)*
<!-- SYNC_2026_12_23_TCK077B3_SKORD -->
  10. Spärra `declare module`-skuggblock i transienta tester i `alibiInspector.ts` så Steg 3a alltid testar verkliga exporter i stället för egna modulskuggor (negativt Factory TDD-test).
  11. Låt `ADR-019`-dödlägesvakten i `pathOrchestrator.ts` utlösas (karantän + återöppnad Prövningsport) även när agenten får `ADR-019`-avslag på samma testfil i 2 konsekutiva försök med oförändrad felsignatur trots kosmetiska patchar i produktionskoden (negativt Factory TDD-test).
<!-- SYNC_2026_12_23_TCK077B_KLAR -->
### Lägesuppdatering 2026-12-23 (efter TCK-077B1, TCK-077B2 & TCK-077B3)
- **Produktbiljett 4 – värdflödet (100 % KLAR, VERIFIED & PUSHAD):** `TCK-077B1` (`hostFlowHelpers.ts`, `HostUnlockPanel.tsx`), `TCK-077B2` (`HostInviteFields.tsx`, `HostInviteForm.tsx`) och `TCK-077B3` (`HostActiveInviteCard.tsx`, `HostWorkspaceView.tsx`). Domänsvit i `motesbryggan_invite`: **21/21 testfiler (104/104 tester)**.
- **Kvar i Etapp 1:** Avslutande lättvikts-PWA (`motesbryggan.html`, `src/motesbryggan-main.tsx`, `public/manifest.webmanifest`, `public/sw.js` + `'public/'` i `fas2ScopeGuard.js`; byggmotorns `src/App.tsx` orörd).
<!-- SYNC_2026_12_23_HARVEST_077B -->
  12. Förtydliga i Fas 2-sektionen av `promptCompiler.ts` att det transienta testet redan finns och konsolideras automatiskt av Fas 3 — källkodsagenten får aldrig skriva eller patcha testfiler under Fas 2 (bevisat i 7/7 körningar i `TCK-077B1–B3`; kontraktstest i `promptCompiler`).
  13. Lägg till asynkron UI-testregel för `.tsx`-biljetter i Steg 3a i `promptCompiler.ts` (kräv `await waitFor(...)` efter `fireEvent` vid asynkrona callbacks — ej i rena Node-`.ts`-biljetter; kontraktstest i `promptCompiler`).

<!-- SYNC_2026_12_23_HARVEST_090 -->

14. Domänscopad `getPreEmitDiagnostics` i `konstruktionsport.ts` ska även omfatta `src/**/*.ts(x)`-målfiler vid `TCK-MAINT` utan att skanna vilande domäner (bevisat i `TCK-MAINT-090`; negativt Factory TDD-test).

<!-- SYNC_2026_12_23_HARVEST_091 -->

15. Härled diff-, rollback- och commit-listan i `pathNodePorts.ts`/`besiktningsport.ts` dynamiskt från `**Målfiler:**` + `doc/TICKETS.md` så rot- och `public/`-filer täcks vid `TCK-MAINT` (bevisat i `TCK-MAINT-089`–`090`; negativt Factory TDD-test).

<!-- SYNC_2026_12_23_ETAPP1_KLAR -->

##### Lägesuppdatering 2026-12-23 (Etapp 1 avslutad & lokalt provkörd)
- **Grön baslinje:** `TCK-MAINT-088`–`091` VERIFIED & pushade (`80/80` testfiler, `279/279` tester, `114` FSD-filer, `pnpm build` -> `dist/motesbryggan.html` 24,7 kB gzip, `src/App.tsx` orörd).
- **Skördat till Mötesbryggan Skiva 1.1 (KISS-flödet, låst i UX-skörd):** Ett enda flöde utan flikar/Workspace; 3 toppikoner (klocka utan röd ring -> Notisruta med på/av, veckodagar `Må–Sö`, klockslag, daglig anonym relä-kö & väckarklocka tyst efter 21:00; `+` för inbjudan; `⋮` för utgångsområde/språk/högkontrast/utskrift); visa allt sorterat efter närmast Kapellet/utgångsområde (Pythagoras utan roten ur) + nuet överst; riktig `Notification.requestPermission()` + 1 h demokort-TTL.

<!-- SYNC_2026_12_23_HARVEST_PWA -->

16. Kör in-memory Gate 2c (inga tomma `catch`-block) på alla ändrade `.ts`/`.tsx`/`.js`-målfiler ur `**Målfiler:**` även vid `TCK-MAINT` (`konstruktionsport.ts`, bevisat i `TCK-MAINT-090`; negativt Factory TDD-test).
17. Tillämpa 125-radersgränsen för produktions-`.tsx` i hela `src/` (inte enbart `src/features/`, exkl. `__tests__/`) i `konstruktionsport.ts` (bevisat i `TCK-MAINT-090`; negativt Factory TDD-test).
18. Utöka punkt 3 (`TCK-067` / `pathOrchestrator.ts`) så varken `doc/TICKETS.md` eller `doc/PROCESS_IMPROVEMENTS.md` skrivs förrän efter mänskligt `j`-godkännande vid `TCK-MAINT` (bevisat vid `n` i `TCK-MAINT-089`–`090`; negativt Factory TDD-test).

<!-- SYNC_2026_12_24_ETAPP2_GALLRING -->
###### Etapp 2 — Gallrad körordning (2026-12-24, efter TCK-072A & TCK-073)
* **ADR-check:** Ingen ny extern gräns eller ändrad ADR för Brosteg A–C (kort ADR-notis först i Brosteg D).
* **Fack 1 (löses av grundgrind, 3-raders testfall):** #1, #2, #14, #16, #17, oanvända importer, externa bare-specifiers i Steg 3a, cirkulär import i konstruktionsport.ts.
* **Fack 3 (hygien i WAYFINDER_PROMPT.md, ej prosa i promptCompiler.ts):** #13 (waitFor), #7 bladfilsregel, as any, .prototype/tidsstämpel-AST, minneslogik/facitregler.
* **Fack 4 (struket/arkiverat):** TCK-MAINT-080, >72 %-varning i promptCompiler.ts, as const/z.enum-AST-diff, astMutator.js, BYOK/vite-vakt/gemini-decision-* (Etapp 3–4).
<!-- SYNC_2026_12_24_BROSTEG_AD -->
* **Brosteg A:** `TCK-072B1–B3` + `TCK-063A` (VERIFIED) -> `TCK-063A3` (`bidiLiveTurnRunner.ts` `idleTimer`/toppnivå-`IDLE`) -> `TCK-063A4` (`bidiLiveModelPolicy.ts` + `bidiLiveAdapter.ts` dubbelriktad sticky `1011`, `maxReconnectAttempts: 0`) -> `TCK-078` (`promptCompiler.ts` #12/ADR-033/lokal ADR).
* **Brosteg B:** `TCK-079` (SSOT `ticketParser` #4/#5/#8 + `acceptanceCount` + `avsiktsport`) -> `TCK-080` (`inMemoryTypeCheck` + AST `alibiInspector` #10/`minTestCases` + `provningsport` #7/#9 + blandad `TypeError` Fail-First) -> `TCK-063B` (`konstruktionsport` AST/tsc/#1/#14/#16/#17 + `TS2304`/oanvänd import).
* **Brosteg C:** `TCK-081` (`pathRunner` + `runtimeAdapter`) -> `TCK-066` (bevisbaserad `metaReflection` + `PROCESS_IMPROVEMENTS.md`-läsare) -> `TCK-067` (5-Varför/rollback/#3/#11/#18 + alla ändrade målfiler i retry-ankare) -> `TCK-082` (3-vals `besiktningsport` #6/#15 utan `Spara spec` + **Mellancykel-utkastmakare**) -> `TCK-083–084` (VFS/MCP efter Repomix).
* **Brosteg D (efter 02-scripts-del1.xml):** TCK-MAINT-092 (pathNodePorts.ts + 2–3 provbiljetter) -> TCK-MAINT-093 (peka om pnpm bygg & pensionera run-planera-live.ts).


<!-- SYNC_2026_12_24_TCK072B2 -->
##### Lägesuppdatering 2026-12-24 (Etapp 2 Brosteg A — TCK-072B1 & TCK-072B2 VERIFIED)
* **Grön baslinje:** 85/85 testfiler (308/308 tester), 115 FSD-filer, 0 TS-fel i `src/features/path/` produktionskod.
* **Scripts-säkerhetsbälte:** `isInvalidFailFirstOutput` i `scripts/lib/fas2Loop.ts` tillåter blandade `TypeError` när giltigt `AssertionError`/`is not a function` finns (Factory TDD i `scripts/__tests__/fas2FastFail.test.ts`).
* **Granskningsfynd in i `TCK-072B3`:** (1) `bidiLiveAdapter.ts` ligger på 243/250 rader -> bryt ut/utöka hjälpare; (2) ta bort förtida `resolvePromise()` direkt efter `sendClientContent` och testa asynkront via `setTimeout`; (3) styr `IDLE` på `Boolean(liveConfig.thinkingConfig)` i stället för `config.thinkingLevel`; (4) lägg till `name: call.name` i `functionResponses` och laga flerrads-ASCII-läckan i `hasControlTokenInToolCall`.

<!-- SYNC_2026_12_24_TCK072B3 -->
##### Lägesuppdatering 2026-12-24 (TCK-072B3 VERIFIED & gallring inför TCK-063A)
* **Grön baslinje:** 86/86 testfiler (313/313 tester), 116 FSD-filer. `bidiLiveAdapter.ts` (129 rader), `bidiLiveSessionHelper.ts` (152 rader), nya `bidiLiveTurnRunner.ts` (178 rader).
* **Scripts-säkerhetsbälte:** `dumpCrashDiff` i `scripts/lib/shellAndBackup.ts` avmarkerar `src/__tests__/` (Factory TDD 6/6 i `fas2FastFail.test.ts`); `outreach-wayfinder` & `WAYFINDER_PROMPT.md` synkade (Skyddsregel 12).
* **Gallrade fynd:** (1) `bidiLiveTurnRunner.ts` stänger `session.close()` för tidigt i `.then().finally()` -> flyttas till yttre `finally` i `TCK-063A`; (2) blandad `TypeError` Fail-First -> `TCK-080`; (3) alla <=4 ändrade målfiler i retry-kontext -> `TCK-067`.
<!-- SYNC_2026_12_25_TCK063A -->

### Lägesuppdatering 2026-12-25 (TCK-063A VERIFIED & HARVEST/PRUNE)
- **Baslinje före TCK-063A3:** 87/87 testfiler (318/318 tester), 117 FSD-filer. `TCK-063A2` (`c915f4b`) reverterades efter källkodssyning (`TS2304` i `bidiLiveTurnRunner.ts`).
- **Hygien:** Skyddsregel 12 i `doc/WAYFINDER_PROMPT.md` skärpt med `closed = true`-kontroll i Live-mockar.
- **Gallrat fynd in i Brosteg B:** Acceptans-underbemanning i Steg 3a (1 `it()` för 4 krav) -> `acceptanceCount` (`TCK-079`) + AST `minTestCases` (`TCK-080`).

<!-- SYNC_2026_12_25_META_LOOP -->

### Arkitekturspår 2026-12-25: Mellancykel-utkastmakare, Tvåspårs HARVEST/PRUNE & Människa-i-loopen
- **1. Den saknade länken (mellanrummet mellan biljetter):** Tidigare plan beskrev bara vad som sker *inuti* en biljett (Fas 0–3). Allt arbete *mellan* två biljetter — syna körlogg/diff, köra HARVEST/PRUNE, uppdatera `FARDPLAN.md` & `PROCESS_IMPROVEMENTS.md` och skriva nästa `TCK-*.md` — har krävt manuell barnvaktning. Vi inför därför en **Mellancykel-utkastmakare** i `src/features/path/` (Brosteg C) som förbereder nästa cykel åt människan, medan människan alltid trycker på knappen (eller chattar) och den externa Wayfinder-chatten övergår till att vara övervakande bollplank.
- **2. Varför Vägval A (och ej sluten självmodifiering i `scripts/` idag):** Dagens körningar (`TCK-063A`/`A2`/`A3`, `1011`-fallback till `gemini-4-live`) visade att modellen ännu gör missar på enskilda filer (`TS2304`, 1 `it()` för 4 krav, timer-läcka). En obevakad loop som själv ändrar sina byggskript, skriver om sin plan och startar nästa 10-stegsbygge riskerar tyst skuld och eko-rum (strider mot ADR-009 och ADR-034). Genom att bygga meta-loopen 100 % webbläsarrent i `src/features/path/` får både terminal (Brosteg D) och webb (Etapp 3) nytta av arbetet utan dubbelbygge.
- **3. Mager kontextbudget (< 65K TPM) & återanvändning i repot:** För att klara hela mellancykeln inom token-budgeten läser utkastmakaren aldrig hela repot, utan exakt 6 små skivor (~15–20 KB totalt):
  1. Slutet och extraherade felsignaturer ur senaste `korning.md`.
  2. `git diff` + enbart de källkods- och testfiler som faktiskt ändrades.
  3. Aktivt brosteg ur `doc/FARDPLAN.md`.
  4. Aktiva punkter ur `doc/PROCESS_IMPROVEMENTS.md` (sluter äntligen loopen så processminnet både skrivs *och* läses tillbaka i cykeln).
  5. Kompakt biljettfönster ur `doc/TICKETS.md`.
  6. Reglerna ur `HARVEST_PROMPT_OF_SYSTEM_ERRORS.md` och `PRUNE_ETAPP_PROMPT.md`.
  - *Återanvändning av spår som redan finns i repot:* `avsiktsport.ts` (aktivt handslag, nekar tomt `Enter`, styr fritext till `SAMRÅD`), `metaReflection.ts` + `critiqueTriage.ts` (3-vägs triagering av processkritik), `fas3Consolidation.ts` (paus med dialog före godkännande), `samrad.ts` (fråga före start av nästa bygge) och `shellAndBackup.ts` (`createVerifiedScriptsBackup`/`restoreScriptsBackup`).
- **4. Tvåspårs HARVEST/PRUNE (ADR-034 som starkt råd, aldrig blind lag):** Människan kan inte fatta ett allvarligt beslut om att avstå en `scripts/`-förfining utan att på djupet se nyttan och priset att avstå. Både vid chattöverlämningar nu och i utkastmakaren sen görs därför två skilda spår:
  - *Spår 1 — Vägen (`src/features/path/`):* Full HARVEST/PRUNE för långsiktig, webbläsarren arkitektur (utan akuta `scripts/`-undantag).
  - *Spår 2 — Kirurgisk `scripts/`-förfining:* Ärlig prövning av små, kirurgiska lagningar som görs med verifierad säkerhetskopia (`scripts_backup`/Git), Heredoc och 4-stegs Factory TDD (Skyddsregel 14) — förbi 10-stegsprocessen enbart för att vässa verktyget som kör 10-stegsprocessen för Vägen.
  - Varje förslag redovisar öppet **Nytta nu**, **Pris att göra** och **Pris att avstå**, följt av ödmjukt `(rekommenderat)` med helhetsresonemang där **människan äger slutbeslutet**.
  - *Aktuell tvåspårs-syning 2026-12-25 (~11–13 biljetter kvar i Etapp 2):* Kandidat A (scopad `tsc --noEmit` på `modifiedFiles` i `fas2Loop.ts`) och Kandidat B (`--min-tests` i Gate 3a `fas2Loop.ts` + `ts.js`) bedöms ha högst nytta/insats som valbara kirurgiska `scripts/`-lagningar; Kandidat C (`<ctrl\d+>` i `bidiLiveRunner.ts`), D (Markdown-acceptans/retry-ankare) och E (utkastmakaren i `scripts/`) avråds i `scripts/` och hör hemma i Vägen.
- **5. Intuitiva svenska menyer, skrotad `Spara spec` & aktivt handslag:**
  - *Varför gamla `[s = Spara spec, återställ kod]` skrotas:* Ordet "spec" är otydlig jargong och kom från äldre `Auto-MAINT` där AI byggde oombedda prototyper; när människan redan skrivit biljetten skriver `s` förvirrande nog över biljetten med rå diff. Parkering till senare hör i stället hemma *före* kodbygge i utkastmakaren.
  - *Mellancykel-utkastmakaren (före kodbygge — 4 val):* **[1] Spara & kör direkt** | **[2] Spara till senare (kör inget nu)** | **[3] Kassera utkastet** | **[Valfri text] Chatta med AI:n** (tydligare än *"Fråga AI"*).
  - *Besiktningsporten (efter byggd kod, t.ex. `TCK-MAINT` — 3 val):* **[j] Godkänn & spara ändringen** | **[n] Ångra koden (din ursprungliga biljett finns kvar)** | **[Valfri text] Chatta med AI:n**.
  - *Helhetsrekommendation utan sömngång:* Varje meny märker ett alternativ `(rekommenderat)` med kort tvåperspektivs-resonemang (*Att förlikas* — vad som vinns, vad som talar emot och priset för alternativet). **Tomt `Enter` godkänner aldrig** (`avsiktsport.ts`).
- **6. Etappvis väg till full människa-styrd meta-loop:** (1) *Nu:* Tvåspårs-syning före chattöverlämning + ev. av människan vald kirurgisk `scripts/`-lagning. (2) *Brosteg B (`TCK-079`, `TCK-080`, `TCK-063B`):* `ticketParser` med `acceptanceCount`, `inMemoryTypeCheck`, AST `minTestCases` och domänscopad `tsc` eliminerar merparten av dagens barnvaktning. (3) *Brosteg C (`TCK-066`, `TCK-067`, `TCK-082`):* Mellancykel-utkastmakare, `PROCESS_IMPROVEMENTS.md`-läsare och 3-vals Besiktningsport byggs i `src/features/path/`. (4) *Brosteg D & Etapp 3:* Terminal och webb-provbänk kopplas som tunna fönster mot samma hjärna.
- **Baslinje vid detta beslut (2026-12-25):** 87/87 testfiler (318/318 tester), 117 FSD-filer (`TCK-063A` VERIFIED; `TCK-063A2` `c915f4b` reverterad efter `TS2304`-syning; `TCK-063A3` under granskning i nästa chatt).

<!-- SYNC_2026_12_25_TCK063A3 -->
### Lägesuppdatering 2026-12-25 (TCK-063A3 VERIFIED -> TCK-063A4 -> TCK-078)
- **Grön baslinje (`0b7938f`):** 88/88 testfiler (322/322 tester), 117 FSD-filer. `bidiLiveTurnRunner.ts` (197/250 rader) klarar strömtystnad, verktygspaus, sluttext i IDLE, toppnivå-IDLE och tomt svar.
- **Syning (noterat):** `scheduleIdleCheck` saknar `if (isThinkingActive) return;` (kan avbryta >12 s tyst tänkande efter deltext); åtgärdas vid nästa beröring av filen.
- **Negativt testkrav in i `TCK-066` (Brosteg C):** Kritik mot en bevisligen godkänd Gate 3a-körning (t.ex. falskt larm om `class`-mockar) ska klassas som `AVVISAD_FELAKTIG` / `INGEN` så `PROCESS_IMPROVEMENTS.md` inte förorenas.
- **5-Varför-skydd in i `TCK-067` (Brosteg C, bevisat i `TCK-063A4`):** Kanal 2 får aldrig hitta på körda falsifieringsexperiment utan ska enbart redovisa vad som verifierats i läst käll-/testkod samt kunna avge `TESTBUGG_ATEROPPNA_PROVNINGSPORT` vid bevisat fel i transient testfil.
- **Målfilsspärr & grannfilssignaturer in i Brosteg B (bevisat i `TCK-063A4`):** `TCK-063B` (`konstruktionsport.ts`) spärrar skrivningar utanför `**Målfiler:**` även för `!isMaint` (negativt Factory TDD-test), och `TCK-079` (kontextpackare) bifogar publika exportsignaturer för anropade grannfiler i Steg 3a så mockar aldrig behöver gissas.
- **Kvar i Brosteg A:** `TCK-063A4` (dubbelriktad sticky 1011 + `maxReconnectAttempts: 0`) -> sista Brosteg A-biljetten `TCK-078` (`promptCompiler.ts`).
<!-- SYNC_2026_12_25_TCK063A4 -->
### Lägesuppdatering 2026-12-25 (TCK-063A4 VERIFIED & Tvåspårs HARVEST/PRUNE)
- **Grön baslinje:** 91/91 testfiler (331/331 tester), 117 FSD-filer. `bidiLiveModelPolicy.ts` (104 rader) och `bidiLiveAdapter.ts` (166 rader) har äkta dubbelriktad sticky 1011 + `maxReconnectAttempts: 0` utan fusk.
- **Genomförda `scripts/`-skydd (Factory TDD):** `buildDiagnosticsSynthesisInstruction` (`channelRunner.ts`), `assertNoTestBugOrAbort` (`fas2Recovery.ts`) och `!isMaint`-målfilsspärr (`fas2ScopeGuard.js`). Finess-stopp (`ADR-034`) hålls nu helt intakt.
- **Preciseringar in i Brosteg B/C:** `TCK-080` (`inMemoryTypeCheck` täcker även ny transient testfil mot `TS2339`); `TCK-067` (`TESTBUGG_ATEROPPNA_PROVNINGSPORT` med 4 garantier: VFS-rollback, oberoende dom, ny Gate 3a + Fail-First, max 1 återöppning/cykel).
- **Frivillig Live-miniputs före Brosteg D:** (1) `if (isThinkingActive) return;` i `bidiLiveTurnRunner.ts`, (2) `eventBus.emit('error')` i `bidiLiveAdapter.ts` endast vid slutkast, (3) `activateStickyFallback(effectiveModel, ...)`.
- **Kvar i Brosteg A:** Endast **`TCK-078`** (`promptCompiler.ts`).
<!-- SYNC_2026_12_25_TCK078 -->

##### Lägesuppdatering 2026-12-25 (TCK-078 VERIFIED — Brosteg A 100 % KLAR -> Brosteg B)
* **Grön baslinje (58b3c2e):** 92/92 testfiler (335/335 tester), 117 FSD-filer, 0 TS-fel i all `src/features/path/` produktionskod och `tck-078.test.ts`. `promptCompiler.ts` (68/250 rader) har nu ADR-033 Scenariotriad, Fas 2-testskydd (#12) och RAM-ren `lokal_adr`-injektion med stabilt prefix.
* **Fas 3-falsklarm (+1 in i TCK-066):** Fas 3 klagade utan att läsa källkoden på "saknad Zod-validering av lokal_adr" trots `PromptCompileInputSchema.parse()` på rad 5 — avvisad i `PROCESS_IMPROVEMENTS.md`.
* **Brosteg B startar:** `TCK-079A` (`ticketParser.ts`) -> `TCK-079B` (`avsiktsport.ts` + `pathSchema.ts`) -> `TCK-080` -> `TCK-063B`.

<!-- SYNC_2026_12_25_TCK079 -->

##### Lägesuppdatering 2026-12-25 (TCK-079A/A2/B VERIFIED, 58c8dbe -> TCK-080 -> TCK-063B)
* **Grön baslinje:** 95/95 testfiler (349/349 tester), 118 FSD-filer (`src/features/path/`: 41 testfiler, 135 tester).
* **Levererat:** `ticketParser.ts` (239/250 rader: enradig/flerradig `Målfiler`, `tsx`-bevarande, prosasäker acceptans-/anropsparsning, `SUPERSEDED`-skydd, bokstavssuffix i `Förutsättning`, `async`-exportsignaturer) samt Fas 0-spärrar i `pathSchema.ts` + `avsiktsport.ts` (`KORRIGERA_BILJETT` före `prompter`).
* **Noterat inför nästa beröring:** `parseRequiredFiles` matchar bara `.ts`/`.tsx` (ej `.js`/`.jsx`); `TCK-080` ska spärra `as any` i nya transienta tester.
* **Skörd in i `TCK-080` (2026-12-25, bevisat i TCK-079A/A2/B):** (1) AST-kollen för `fs.readFileSync`/`vi.fn` i `alibiInspector.ts` ska inspektera verkliga anrop (aldrig strängliteraler i t.ex. `[...].join()`); (2) `requiredCalls` ska underkänna lokalt skuggade dummy-funktioner (`function port() {}`) som inte importerats.
* **Kvar i Brosteg B:** `TCK-080` (`inMemoryTypeCheck`, AST `alibiInspector.ts`, `provningsport.ts`) -> `TCK-063B` (`konstruktionsport.ts`).

<!-- SYNC_2026_12_25_TCK080A1 -->

###### Lägesuppdatering 2026-12-25 (TCK-080A1 VERIFIED & scripts/ dumpCrashDiff-säkerhetsbälte)
*   **Grön baslinje:** 96/96 testfiler (356/356 tester efter Factory TDD i `fas2FastFail.test.ts`), 119 FSD-filer. `src/features/path/engine/inMemoryTypeCheck.ts` (77/250 rader) har 100 % webbläsarren `normalizeVirtualPath` och `validateCodeSyntax` utan fusk (0 TS-fel).
*   **Scripts-säkerhetsbälte (Factory TDD):** `dumpCrashDiff()` i `scripts/lib/shellAndBackup.ts` nollställer nu hela `src scripts` ur git-index så kraschade grönfältsfiler aldrig blockerar nästa Fail-First.
*   **Skörd (+1 in i Brosteg C):** `+1` in i `TCK-067` (`TESTBUGG_ATEROPPNA_PROVNINGSPORT` & cykelbunden städning vid Steg 3a-miss under ADR-019); `+1` in i `TCK-082` (skydd #6: bevara Vitest-diffdetaljer för objekt-arrayer före trunkering). Skyddsregel 12 förtydligad med `endast i positiva fall`.
*   **Kvar i Brosteg B:** `TCK-080A2` (`runInMemoryTypeCheck` i `inMemoryTypeCheck.ts`) -> `TCK-080B` (AST `alibiInspector.ts`) -> `TCK-080C-PROVNINGSPORT` (`pathSchema.ts` + `provningsport.ts`) -> `TCK-063B` (`konstruktionsport.ts`).

<!-- SYNC_2026_12_26_BROSTEG_B_KLAR -->

###### Lägesuppdatering 2026-12-26 (Brosteg B 100 % KLART: TCK-063B1/B2/B3 VERIFIED, d59c9d8 -> Brosteg C)
* **Grön baslinje (d59c9d8):** 104/104 testfiler (389/389 tester), 120 FSD-filer. Hela Brosteg B är verifierat utan fusk: `constructionInspector.ts` (113/250 rader), `konstruktionsport.ts` (113/250 rader med `filterTypeCheckTargetFiles`, synkron Zod, RAM-AST & domänscopad `runInMemoryTypeCheck`) och utökad `pathSchema.ts` (181/250 rader).
* **Testbänk & loggbesparing i scripts/:** Tysta gröna tester (`--reporter=dot --silent=passed-only`) halverade `korning.md` (~12–15K tokens); 28K Fas 3-fönster, friktionssignal och fristående `INGEN`-filter införda (Factory TDD i `fas3ReviewGuard.test.ts`). Fler `scripts/`-patchar avstås (ADR-034).
* **Bifynd (noterade för nästa beröring):** (1) `tck-063b3-konstruktionsport.test.tsx:41` har oavvaktad `.then()` i synkron `it()` (kandidat för AST-spärr i `alibiInspector.ts`); (2) `filterTypeCheckTargetFiles` skalar inledande `/` (kantfall mot absolut nyckel i `inMemoryTypeCheck`).
* **HARVEST/PRUNE (2026-12-26):** `+1` in i `TCK-067` (`TESTBUGG_ATEROPPNA_PROVNINGSPORT`); `+1` in i `TCK-066` (strukturerad JSON + kontrakts-citat i `metaReflection.ts`, ersätter fri rösttext).
* **Empiriskt 2-stegs Fas 3-prov (`scripts/lib/fas3Review.ts`, 104/104 filer, 391/391 tester):** Villkorligt 2-stegs Fas 3 (Steg 1 smalt -> Steg 2 med 1-baserad radnumrerad `codeContext` + omvänd bevisbörda) klarade 2/3 skarpa Git-facit på `gemini-4-live` `MINIMAL` — sållade bort falsklarm med radbevis (`a5e4d33`) och bekräftade oavvaktad `.then()` på rad 42 (`d59c9d8`), medan subtil flerstegs-fusklogik (`5d69462`) visade `MINIMAL`-taket -> `TCK-066` använder samma 2-stegsmönster med `HIGH` på `gemini-live-1`, och `TCK-067` stoppar testbuggen redan i Fas 2.
* **Nästa steg — Brosteg C (i ny chatt):** `TCK-081` (`pathRunner.ts` + `runtimeAdapter.ts`) -> `TCK-066` -> `TCK-067` -> `TCK-082`.

<!-- SYNC_2026_12_27_HYBRID_RAG_BYOK -->

###### Läges- & arkitekturbeslut 2026-12-27 (TCK-081 VERIFIED, Hybrid-RAG & BYOK-ramar)
- **Grön baslinje (`c896595`):** `TCK-081` VERIFIED (105/105 testfiler, 402/402 tester, 120 FSD-filer). `TCK-066` klyvs i `TCK-066A` (`metaReflection.ts`) -> `TCK-066B` (`processMemoryParser.ts`) efter att `TESTBUGG_ABORT` stoppade Steg 3a-testbugg.
- **Hybrid-RAG från start i `TCK-082` (ej Levenshtein):** Ren webbläsarsäker **BM25 i RAM** (0 nya paket, 0 `node:fs`, exakta ID/symbol-träffar, offline-/429-fallback) kombinerad via RRF med injicerbar **`EmbeddingProvider`-port för `gemini-embedding-2`** (8 192 tokens/chunk, 768 dim MRL, SHA-256 delta-caching i RAM/IndexedDB så enbart ändrade chunks bäddas in på nytt; gratis på AI Studio Free Tier). Täcker `DECISIONS.md`, `PROCESS_IMPROVEMENTS.md`, `TICKETS.md`, `FEATURE_INDEX.json`, `AGENTS.md`, `package.json` samt skivad `FARDPLAN.md` (enbart i Mellancykel-utkastmakaren/5-Varför Kanal 2, ej i Fas 2).
- **BYOK, 18+ & Drive-ramar (inför Etapp 3 / `ADR-026`-notis):** Byggverkstaden hålls admin-/18+-skyddad med **lokal VFS (IndexedDB + mapp/ZIP)** som primärt spår och valfri Google Drive enbart via `drive.file` (undviker restricted scopes/CASA). Slutanvändarappar (t.ex. Mötesbryggan) förblir 100 % AI- och medlemsdatafria (alla åldrar); eventuell översättning med Gemini API hålls strikt 18+ (vanliga Google Translate-appen rekommenderas för blandade möten).

- **Brosteg C delstatus (2026-12-27):** `TCK-081`, `TCK-066A` & `TCK-066B` VERIFIED (107/107 testfiler, 411/411 tester, 121 FSD-filer). Nästa: `TCK-067` -> `TCK-082` (3-vals besiktningsport + Mellancykel-utkastmakare med Hybrid-RAG BM25 + `gemini-embedding-2`).

<!-- KANDIDATLISTA_STEG2 -->
###### Kandidatlista inför nästa etappgallring (Steg 1 -> Steg 2)
* *(Tom efter gallringen 2026-12-24 efter TCK-072B3 — lägg nya skördade motorbrister här som 1 rad med [+1] vid upprepning.)*
- **[2026-12-27 | kandidat] Diff-scopad `as any`-spärr i produktionskod:** Förhindra nya `as any`-fuskpatchar i `constructionInspector.ts` utan falsklarm på historiska brownfield-rader (bevisat i `ce6b233` `metaReflection.ts:147`).

<!-- SYNC_2026_12_27_PRELOCK_TESTREVIEW -->
#### Läges- & arkitekturbeslut 2026-12-27 (Förebyggande testgranskning före Fail-First)
- **Bevisat i `TCK-067A` (3/3 körningar + `9f07542` reverterad):** Samtliga 3 skav i `TCK-067A` orsakades av Steg 3a-testbuggar (påhittad `SessionAdapter.generateContent`, omöjlig trunkeringslängd, olika felsträngar i stagnationstest som framkallade fusk-kod, samt skiftlägeskänslig `.toContain()` på fri prosa). Vår 2-stegs Fas 3-granskning fångade fusket exakt på `outerReconciliation.ts:112–113` — ytterligare `+1` för att bekräftad Fas 3-brist ska stoppa försegling i `TCK-082`.
- **Kirurgisk `scripts/`-förfining (aktivt mänskligt val, Factory TDD):** `scripts/lib/fas2TestReview.ts` + 2-raders krok i `scripts/lib/fas2Loop.ts` (`scripts/__tests__/fas2TestReview.test.ts`) kör scopad `tsc`-testkoll + 1 snabb semantisk testgranskning före Fail-First (med 1 omskrivningschans före `ADR-019`-låsning). Finess-stoppet i `scripts/` (`ADR-034`) återupptas därefter fullt ut.
- **In i planen för Vägen (`src/features/path/` — `TCK-067B` / `TCK-082`):** Inför en 100 % webbläsarren **förebyggande semantisk testgranskning i Prövningsporten (`provningsport.ts` / `pathOrchestrator.ts`)** (motsvarande `fas2TestReview.ts` med injicerad `SessionAdapter`, radnumrerad testkod + in-memory typkoll) så att trasiga test stoppas och skrivs om *före* Fas 2 även i den permanenta Vägmotorn (negativt Factory TDD-test).

<!-- SYNC_2026_12_27_TCK067_KLAR -->
#### Lägesuppdatering & HARVEST/PRUNE 2026-12-27 (`TCK-067A` + `TCK-067B` VERIFIED -> `TCK-082`)
- **Grön baslinje (`f6371e1`):** `TCK-067A` (`outerReconciliation.ts`, `85bfd24`) och `TCK-067B` (`pathOrchestrator.ts`, `f6371e1`) är 100 % genuina, verifierade och pushade (gamla samlingsbiljetten `TCK-067` ersatt). `fas2TestReview.ts` räddade båda på första försöket. Finess-stoppet i `scripts/` (`ADR-034`) hålls nu helt intakt till Brosteg D.
- **Gallrad körordning kvar i Brosteg C (0 nya ADR:er):**
  1. **`TCK-082A`** (`besiktningsport.ts` + `pathSchema.ts`): 3-vals Besiktningsport utan "Spara spec", bekräftad Fas 3-brist (`harBrist: true`) stoppar försegling, felrubrik-extraktion (#6) & dynamisk fil-/diff-lista (#15).
  2. **`TCK-082B`** (ny `hybridRag.ts`): Webbläsarren BM25 i RAM + RRF + injicerbar `EmbeddingProvider`-port (`gemini-embedding-2`, 768 dim) med SHA-256 delta-caching.
  3. **`TCK-082C`** (ny `cycleDraftMaker.ts`): Mellancykel-utkastmakare med 4-valsmeny före kodbygge kopplad till `hybridRag.ts` & `processMemoryParser.ts`.
  4. **`TCK-082D`** (`provningsport.ts` + `pathOrchestrator.ts`): Förebyggande semantisk testgranskning i Prövningsporten + terminalt `AVBRYT`/`OGILTIG_PORT`-snabbstopp i `korPathCykel`.
  5. **`TCK-083`–`TCK-084`** (efter Repomix): Cykelbunden VFS-snapshot-garanti (`skapaSnapshot` före rollback) i `shared/` + `google_drive_sync/` samt verktygsbrygga i `mcp_bridge/`.

<!-- SYNC_2026_12_27_TCK082AB_KLAR -->

###### Lägesuppdatering 2026-12-27 (TCK-082A/A2 & TCK-082B/B2 VERIFIED -> TCK-082C)
- **Grön baslinje:** 117/117 testfiler (472/472 tester), 123 FSD-filer. `TCK-082A-BESIKTNINGSPORT` + `TCK-082A2-BESIKTNINGSPORT` (`pathSchema.ts` + `besiktningsport.ts`) och `TCK-082B` + `TCK-082B2` (`hybridRag.ts`) är 100 % genuina, VERIFIED och pushade.
- **Kirurgiska `scripts/`-förfiningar (Factory TDD, ADR-034 hålls nu fryst till Brosteg D):** `gate3aPortFactoryGuard` (`ts.js`), skrivskyddsrubrik före Fail-First + followup-minne (`fas2Loop.ts`, `fas2Tooling.ts`), `Ingen.`-frikännande (`fas3Review.ts`) samt `stripLiveControlTags` mot `</s>`/`<ctrlN>` (`liveModelPolicy.ts`, `bidiLiveRunner.ts`).
- **Gallrad körordning kvar i Brosteg C (PRUNE 2026-12-27, 0 nya ADR:er):** `TCK-082C` (ny `cycleDraftMaker.ts`) -> `TCK-082D-PROVNINGSPORT` (`provningsport.ts` med skrivskyddsrubrik + punkt 5 negativ täckning, samt `pathOrchestrator.ts` med `AVBRYT`/`OGILTIG_PORT`-snabbstopp) -> `TCK-082E` (`bidiLiveSessionHelper.ts` `stripLiveControlTags` mot `</s>`/`<ctrlN>` + `bidiLiveTurnRunner.ts` `isThinkingActive`-vakt) -> `TCK-083`–`TCK-084` (VFS-snapshot + MCP-brygga efter Repomix).

<!-- SYNC_2026_12_28_TCK082C_KLAR -->
##### Lägesuppdatering & HARVEST/PRUNE 2026-12-28 (TCK-082C VERIFIED -> TCK-082F)
* **Grön baslinje:** 120/120 testfiler (492/492 tester), 124 FSD-filer. `TCK-082C` (`cycleDraftMaker.ts`, 201 rader) VERIFIED & pushad (noterad mindre puts till senare: `min(10)` -> `min(200)` och `console.log` i `korUtkastMeny`).
* **Factory TDD i `scripts/` klara (ADR-034 fryst till Brosteg D):** `findTypeCheatIssues` (`as any` + dubbelsidig `===`-cast), `findUnawaitedAsyncAssertionLines`, `NO_OP_PATCH` och plural `TESTBUGGAR`.
* **Gallrad körordning kvar i Brosteg C (0 nya ADR:er):** `TCK-082F` (`constructionInspector.ts` `TYPE_CHEAT`) -> `TCK-082D-PROVNINGSPORT` (`provningsport.ts` AST async-assert + semantisk testgranskning, `pathOrchestrator.ts` `AVBRYT`/`OGILTIG_PORT`-snabbstopp) -> `TCK-082E` (`bidiLiveSessionHelper.ts` + `bidiLiveTurnRunner.ts`) -> `TCK-083`–`TCK-084` (VFS-snapshot + MCP-brygga).

<!-- SYNC_2026_12_28_TCK082F_KLAR -->
##### Lägesuppdatering 2026-12-28 (TCK-082F VERIFIED -> TCK-082D-PROVNINGSPORT)
* **Grön baslinje:** 122/122 testfiler (503/503 tester), 124 FSD-filer. `TCK-082F` (`constructionInspector.ts` med diff-scopad `TYPE_CHEAT` + `tck-082f.test.ts`, 8 tester) VERIFIED & pushad på första försöket (0 retries, `INGEN` i Fas 3 Steg 1).
* **Factory TDD i `scripts/` klara (0 nya patchar behövs):** `gate3aGlobalMutationGuard`, `resolveTransientTestExt`, satsbaserad `assertNoTestBugOrAbort`, `6500`-teckens Fas 3-kontext, frikännande av `"Det finns ingen brist."` och vakt mot urvattnade test-assertions.
* **Kvar i Brosteg C (0 nya ADR:er):** `TCK-082D-PROVNINGSPORT` (`preFailFirstReview.ts` inkl. `URVATTNAD_ASSERTION` + `provningsport.ts` + `pathOrchestrator.ts`) -> `TCK-082E` (`bidiLiveSessionHelper.ts` + `bidiLiveTurnRunner.ts`) -> `TCK-083`–`TCK-084` (VFS-snapshot + MCP-brygga).

<!-- SYNC_2026_12_28_DROMMEN_REPLAY -->
##### Målbild (Brosteg D & Etapp 3–4): Bevisdriven självförbättring ("Factory TDD Replay")
* **1. Bevisdriven skörd (HARVEST):** `cycleDraftMaker.ts` + `hybridRag.ts` föreslår bara ändringar utifrån verkliga körloggar/diffar och filtrerar bort gamla falsklarm via `processMemoryParser.ts` (sektion 3).
* **2. Omvänd bevisbörda (PRUNE):** `korBevisbaseradGranskning` (`metaReflection.ts`) prövar kritiken mot kod och ADR:er med slutet Zod-beslut (`bekraftad: boolean`, aldrig skör prosaregex).
* **3. 4-stegs Fail-First i cykelbunden sandlåda:** Skapar `cycleId`-snapshot (`skapaSnapshot`), bevisar rött negativt test först, lagar koden grön och validerar deterministiskt (AST, `TYPE_CHEAT`, `inMemoryTypeCheck`).
* **4. Skrivskyddad Canary-svit:** 100 % av de skrivskyddade negativa testerna måste fortsatt fånga sina fällor; vid minsta krasch eller försvagning rullas cykeln tyst tillbaka till `last-known-green`.
* **5. Människa-i-loopen på domarregler:** Självlagning av vanlig arbetslogik kan på sikt ske autonomt i VFS, men ändringar i grindar/domare eller nya riktningar pausar alltid i `cycleDraftMaker.ts` (4-valsmeny) och `besiktningsport.ts` (3-valsmeny).

<!-- SYNC_2026_12_28_TCK082D_HARVEST -->
###### HARVEST/PRUNE 2026-12-28 (efter TCK-082D-provkörning -> naturlig biljett utan stolpiga kopior)
* **Factory TDD i `scripts/` klara (0 nya ADR:er):** `as any`-spärr i `ts.js`, RAM-säker Kontroll 3 (`.toString()`/`fs.readFile`-krav), trimmad `idleTimer` i `liveModelPolicy.ts`, prioriterade `GRANNKONTRAKT` + `verifyPostRepairTestTsc` efter-koll i `fas2TestReview.ts` samt diff-scopad `GLOBAL_MUTATION` (`Object.assign`/`defineProperty`) i `fas2Tooling.ts`.
* **Inplanerat i Vägen (Brosteg C–D, 0 nya ADR:er):**
  1. `TCK-082D-PROVNINGSPORT` (`preFailFirstReview.ts`, `provningsport.ts`, `pathOrchestrator.ts`).
  2. `TCK-082E` (`bidiLiveSessionHelper.ts` + `bidiLiveTurnRunner.ts`).
  3. `TCK-082G` (liten fokuserad biljett på `constructionInspector.ts`): diff-scopad `GLOBAL_MUTATION`-spärr (`=` + `Object.assign`/`defineProperty` på global rot) i produktionskod.
  4. `TCK-083`–`TCK-084` (VFS-snapshot + MCP-brygga) -> Brosteg D (inkl. `runInMemoryTypeCheck`-efterkoll efter testreparation i Vägmotorn).

<!-- SYNC_2026_12_28_TCK082D_SHADOW -->
* **Paritetslärdom (HARVEST/PRUNE 2026-12-28):** `findShadowedRequiredCalls` tillagd i `scripts/lib/gate3aSyntaxGuard.js` + `ts.js` samt regel 8 i `fas2TestReview.ts` (stänger paritetsluckan mot Vägens `alibiInspector.ts`). Inför paritetskontroll i varje HARVEST/PRUNE tills `scripts/` pensioneras i Brosteg D.
* **Tillägg i `TCK-082G` (Vägen, 2 befintliga filer: `constructionInspector.ts` + `alibiInspector.ts`):** Diff-scopad `GLOBAL_MUTATION` i prod samt `ClassDeclaration`-skuggning + målfilsimportvakt i `alibiInspector.ts`.

<!-- SYNC_2026_12_28_TCK082D_DEADBRANCH -->
* **HARVEST/PRUNE 2026-12-28 (del 3):** `findDeadBranchLines` (`if (false/0/null/undefined)`), brownfield `TS2345` för `unknown` samt bladfilsregel i Steg 3a inlagda med 4-stegs Factory TDD i `scripts/` (och `findDeadBranchLines` inplanerad i `alibiInspector.ts` under `TCK-082G`).

<!-- SYNC_2026_12_28_AUTO_SPLIT -->
* **Biljettklyvning med människa-i-loopen (in i Vägen, Brosteg C/D):** Utöka `cycleDraftMaker.ts` (ihop med tidigare noterad `min(200)`-/`console.log`-puts) med valfritt klyvningsförslag (`delBiljetter` + `SUPERSEDED`-markering på ursprungsbiljett) när en biljett nekas för omfång eller stannar på `TESTBUGG_ABORT`/`STAGNATION_ABORT` — presenteras i 4-valsmenyn (aldrig tyst auto-klyvning i `scripts/`).
* **Kluven körning på reservmodell (`gemini-4-live`):** `TCK-082D-PROVNINGSPORT` ersätts av grönfältsbiljetten `TCK-082D1` (`preFailFirstReview.ts`) följt av `TCK-082D2-PROVNINGSPORT` (`provningsport.ts` + `pathOrchestrator.ts`).

<!-- SYNC_2026_12_28_TWO_WAVE_SPLIT -->
###### Arkitekturbeslut 2026-12-28 (Tvåvågs-exekvering & Människostyrd klyvning i Vägen, 0 nya ADR:er)
* **Autonom teknisk delning i Vägmotorn (`pathOrchestrator.ts` + `ticketParser.ts`, Brosteg C/D):** Blandade biljetter (nya + befintliga målfiler) körs deterministiskt i **Våg A (nya filer)** följt av **Våg B (befintliga filer)** inuti samma `cycleId`-snapshot och oföränderlig föräldrabiljett (0 LLM-omskrivning av biljetttext).
* **4 negativa Factory TDD-invarianter:** `OFULLSTÄNDIG_KLYVNING` (union av målfiler + `requiredCalls` = 100 % av föräldern), `acceptanceCount`-summa >= förälderns krav, `MAX_KLYVNINGSDJUP` (max djup 1, max 3 skivor), samt helhets-rollback av hela `cycleId`-snapshoten om Våg B fallerar.
* **Semantisk klyvning med människa-i-loopen (`cycleDraftMaker.ts`):** Kors-FSD, >4 målfiler eller `STAGNATION_ABORT`/`TESTBUGG_ABORT` på enskild fil pausar och föreslår delbiljetter + täckningstabell (`SUPERSEDED` på förälder) i 4-valsmenyn — noll ny komplexitet i `scripts/`.

<!-- SYNC_2026_12_28_MODULMOCK_GUARD -->
* **HARVEST/PRUNE 2026-12-28 (del 4 — `TCK-082D1`):** `findModuleMockAndAmbientLines` (spärrar `vi.mock`/`vi.doMock`/`jest.mock` + `declare module`) inlagd med 4-stegs Factory TDD i `scripts/lib/gate3aSyntaxGuard.js` + `scripts/drivers/ts.js`, och inplanerad i Vägens `alibiInspector.ts` under `TCK-082G`.

<!-- SYNC_2026_12_28_FIXTURE_FACTS -->
* **HARVEST/PRUNE 2026-12-28 (del 5 — `TCK-082D1B`):** Mekanisk AST-extraktion av fixture-längder och 1-baserade inre radnummer (`extractTestFixtureFacts`, 0 nya prosarader) inlagd med Factory TDD i `scripts/lib/gate3aSyntaxGuard.js` + `fas2TestReview.ts`. Planeras även in i Vägens `byggForgranskningsAnkare` (`preFailFirstReview.ts`) ihop med `TCK-082G` / Brosteg D — behåller alltid oberoende statiska facit i tester (avvisar dynamiska AST-facit som speglings-alibi).

<!-- SYNC_2026_12_28_PROSA_STOPP -->
* **Prosa-stopp, triangulering & ren Pre-Lock-isolering (Vägen + `scripts/`):** Engångsfrasen i `fas3Review.ts` backad och ersatt av mekaniskt teckenbudgettest (`reviewPromptBudget.test.ts`); trunkerad `BEFINTLIGA MÅLFILER` borttagen ur Pre-Lock (`fas2TestReview.ts`) så förgranskaren bara dömer mot biljettkontrakt + orörda grannkontrakt + `.trim()`-säkra `FIXTURE-FAKTA` (aldrig mot gammal för-patch-kod). Samma isolering och teckenbudget gäller för `preFailFirstReview.ts` och `metaReflection.ts` i Vägen.

<!-- SYNC_2026_12_28_TCK082D2_HARVEST -->
* **HARVEST/PRUNE 2026-12-28 (del 6 — TCK-082D2 provkörning, 0 prosa, 0 nya ADR:er):**
  * *Kirurgiskt i `scripts/` (Factory TDD `fas2DeterministicRecoveryAndTsc.test.ts`):* `shouldEscalateToOuterReversal` (5-Varför på 2:a identiska felet före `STAGNATION_ABORT`), camelCase + `transient_`-filter i `selectRelevantRetryFiles`, icke-test-radskivning + bevarad `FELLOGG:` i `buildRetryAnchor`, parentesbalanserade flerradiga signaturer i `extractNeighborSignatures` samt kontraktssnitt på brownfield `TS2353`/`TS2339` i `filterTestTscDiagnostics`/`verifyPostRepairTestTsc`.
  * *Inplanerat i Vägen (`src/features/path/`, Brosteg C–D):* (1) `outerReconciliation.ts` (`byggRetryAnkare`): reservera alltid budget för `FELLOGG` & `EGENTLIGT FEL` före trunkering; (2) `ticketParser.ts` (`extractPublicExportSignatures`): parentesbalanserade flerradiga funktionssignaturer; (3) Prövningsportens Pre-Lock (Brosteg D): kontraktssnitt mot `runInMemoryTypeCheck`-diagnostik (`TS2353`/`TS2339`). *Avvisat:* förbud mot `as unknown as` (skulle skada brownfield-tester).

<!-- SYNC_2026_12_28_TCK082D2_PRUNE2 -->
* **HARVEST/PRUNE 2026-12-28 (del 7 — TCK-082D2 körning 2, 0 `scripts/`-ändringar, 0 nya ADR:er):**
  * *Bekräftat friskt i `scripts/`:* `extractNeighborSignatures` + brownfield-TS (0 TS-fel), `fas2ScopeGuard` (stoppade sabotage av `alibiInspector.ts`), permanent regressionstest `tck-080c5` (fångade `effectiveTestKod`-fusk) och `TESTBUGG_ABORT`. Inga konstlade skriptlappar läggs till (`ADR-034`).
  * *Genuin Vägen-förbättring (Brosteg C/D, `outerReconciliation.ts`):* Lägg till valfri `andringsDiff?: string` i `FiveWhyInputSchema` + Kanal 2-kontexten så 5-Varför alltid ser vad Fas 2 ändrade mot cykelns `skapaSnapshot` och aldrig misstar fusk-kod för befintlig arkitektur vid regressionsfel.
  * *Klyvning på 1011-reservmodell (`gemini-4-live`):* Klyv `TCK-082D2-PROVNINGSPORT` till två rena 1-filsbiljetter: `TCK-082D2A-PROVNINGSPORT` (`provningsport.ts`) och `TCK-082D2B` (`pathOrchestrator.ts`).

<!-- SYNC_2026_12_28_TCK082D2A_AUDIT -->
* **Syning 2026-12-28 (`TCK-082D2A-PROVNINGSPORT`, VERIFIED):** `provningsport.ts` (199/250 rader) är 100 % sund, webbläsarren och kontraktsenlig. Noterat till Brosteg D Canary-svit: `tck-082d2a-provningsport.test.ts` blev tunn (`toBeDefined()`, saknar async-anrop/kontrastfall och har överflödigt `tsFel: []` i mocken) — täcks in vid Brosteg D-härdning.

<!-- SYNC_2026_12_28_TCK082D2B_HARVEST -->
* **HARVEST/PRUNE 2026-12-28 (del 8 — TCK-082D2B, 0 prosa, 0 nya ADR:er):**
  * *Kirurgiskt i `scripts/` (Factory TDD `fas2Adr019EscalateAndStage2Diff.test.ts`):* `buildDiagnosticsStage2Anchor` i `channelRunner.ts` (Kanal 2 får alltid `KÄLLKONTEXT & GIT DIFF`) samt `createInnerRepairToolGuard` i `fas2Recovery.ts` (försök att ändra `transient_*.test.ts` i inre retry spärrar prod-fusk och eskalerar direkt till 5-Varför + 1/1-återöppning på orörd kod).
  * *Inplanerat i Vägen (`src/features/path/`, Brosteg C/D):* +1 på `andringsDiff?: string` i `outerReconciliation.ts` samt motsvarande inre `ADR-019`-eskaleringsspärr i Vägmotorns verktygsbrygga (Brosteg D).

<!-- SYNC_2026_12_28_TCK082D_KLAR -->
* **Baslinje 2026-12-28 (`TCK-082D2A` & `TCK-082D2B` VERIFIED, `e3ed4f6`):** 138/138 testfiler (546/546 tester), 125 FSD-filer, 34 gröna Factory TDD-testfiler i `scripts/__tests__/`. `TCK-082D`-paketet klart (`provningsport.ts` 199 rader + `pathOrchestrator.ts` 204 rader). Nästa i Brosteg C: `TCK-082E` -> `TCK-082G` -> `TCK-083`–`084`.

<!-- SYNC_2026_12_29_TCK082E_KLAR -->
###### Lägesuppdatering 2026-12-29 (TCK-082E1 & TCK-082E2 VERIFIED + Spår 2 Factory TDD -> TCK-082G)
- **Grön baslinje:** 141/141 testfiler (555/555 tester), 125 FSD-filer, 35 Factory TDD-testfiler i `scripts/__tests__/`.
- **Levererat (`TCK-082E`-paketet 100 % klart):** `bidiLiveSessionHelper.ts` (162/250 rader, `stripLiveControlTags` + taggren `extractTextFromServerContent`), `bidiLiveModelPolicy.ts` (112/250 rader, tagg-/blankstegs-/thought-säker `shouldResetIdleTimer`) och `bidiLiveTurnRunner.ts` (197/250 rader, `isThinkingActive`-vakt i `scheduleIdleCheck`).
- **Kirurgisk `scripts/`-säkring (Factory TDD, `ADR-034` nu fryst till Brosteg D):** `restoreProdFilesBeforeTestReopen` + `assertReopenedTestFailsFirst` i `shellAndBackup.ts`/`fas2Recovery.ts`/`fas2Loop.ts` säkrar ren prod-återställning och nytt Fail-First vid 1/1-återöppning.
- **Skördat till `outerReconciliation.ts`-polering:** valfri `regressionsTestKod` + regel att permanenta regressionstester aldrig ger `TESTBUGG_ATEROPPNA_PROVNINGSPORT`.
- **Kvar i Brosteg C (0 nya ADR:er):** `TCK-082G` (`constructionInspector.ts` + `alibiInspector.ts`) -> paritetspolering (`outerReconciliation.ts`, `ticketParser.ts`, `cycleDraftMaker.ts`) -> `TCK-083`–`TCK-084` (VFS-snapshot + MCP-brygga).

<!-- SYNC_2026_12_29_TCK082G_KLAR -->
###### Lägesuppdatering 2026-12-29 (TCK-082G1 & TCK-082G2 VERIFIED -> Paritetspolering & TCK-083–084)
- **Grön baslinje (`abe0c50`):** 143/143 testfiler (561/561 tester), 125 FSD-filer, 35 Factory TDD-testfiler i `scripts/__tests__/`.
- **Levererat (`TCK-082G`-paketet 100 % klart):** `constructionInspector.ts` (215/250 rader, diff-scopad `GLOBAL_MUTATION` via återanvänd `findGlobalMutationLines`) och `alibiInspector.ts` (239/250 rader, ovillkorlig `vi.mock`/`jest.mock`/`declare module`, döda if-grenar samt `ClassDeclaration`/`NewExpression`-skuggning). `restoreProdFilesBeforeTestReopen` + `assertReopenedTestFailsFirst` räddade `TCK-082G2` skarpt från dold fuskpatch vid 1/1-återöppning.
- **Kvar i Brosteg C (0 nya ADR:er):** Paritetspolering (`outerReconciliation.ts`, `preFailFirstReview.ts` inkl. `ElementAccessExpression` + `extractTestFixtureFacts`, `cycleDraftMaker.ts`, `ticketParser.ts`) -> `TCK-083`–`TCK-084` (VFS-snapshot + MCP-brygga).

<!-- SYNC_2026_12_29_BROSTEG_C_PLAN -->

###### Arkitektur- & paritetsplan 2026-12-29 (källkodsverifierad TCK-083–084 + Brosteg D-lyft)
* **Factory TDD i `scripts/` klara (37 testfiler, `ADR-034` åter fryst till Brosteg D):** `fas2PermanentRegressionGuard` (permanenta regressionstester i 5-Varför/retry, spärr mot `TESTBUGG_ABORT`) samt `scriptsRefinementGuards` (`filterProdGitDiff` i Fas 3, 36K kvoterat retry-ankare, bokstavssuffix i `Förutsättning`, `cleanupLegacy` efter Fas 3 och 40K Fas 3-fönster).
* **Kvar i poleringen (Brosteg C, 0 nya ADR:er):** `TCK-082H1` (`outerReconciliation.ts`) -> `TCK-082H2` (`preFailFirstReview.ts`: `ElementAccessExpression` + `extractTestFixtureFacts`) -> `TCK-082H3` (`ticketParser.ts`: flerradiga exportsignaturer) -> `TCK-082H4` (`cycleDraftMaker.ts`: `delBiljetter` + `SUPERSEDED` + `onOutput`).
* **`TCK-083` (`google_drive_sync/model/vfsCycleSnapshot.ts` — ny React-fri fil):** `createVfsCycleSnapshotStore` med `CykelRollbackPort` (`skapaSnapshot`/`aterstallSnapshot` bunden till `cycleId`, `OGILTIG_CYKEL_ROLLBACK`, skyddar alltid `doc/.TICKETS/`) samt `hamtaCykelDiff` (med `excludeTests`).
* **`TCK-084A` (`mcp_bridge/tools/vfsReadAndSearchTools.ts` — ny fil):** Progressiv inläsning & Agentisk RAG på `hybridRag.ts`: `vfs_list_files`, `vfs_read_file` (hel fil för aktiva målfiler <= 250 rader eller 1-baserat `startLine`/`endLine`) och `vfs_search_context` (`query`, `topK`, ställbar `maxTeckenPerTraff` + `totalChars`/`truncated` för dokumentation, loggar & grannkod — aldrig delad aktiv målfil i Fas 2).
* **`TCK-084B` (`mcp_bridge/tools/codePatchTools.ts`):** `save_code` + sökvägs-/omfångsspärr, inre `ADR-019`-eskalering, `NO_OP_PATCH` och ärlig felpropagering.
* **Paritetskoppling inför Brosteg D (`src/features/path/`):** `filterProdGitDiff` i `metaReflection.ts`, `andringsDiff` + `regressionsTestKod` + 1/1 Fail-First i `pathOrchestrator.ts` (utbruten hjälpare vid >220 rader), brownfield-TS-snitt i `provningsport.ts`, `min(200)`/ren `console.log` i `cycleDraftMaker.ts` samt `/` i `konstruktionsport.ts`.
* **Parkerat till Etapp 3 (bifynd):** `driveAuthLifeline.ts` & `mcpSwarmBridge.ts` anropar `bus.publish(envelope)` med 1 arg mot `SwarmEventBus.publish(type, payload)`.

<!-- SYNC_2026_12_29_TCK082H1_KLAR -->

* **Grön baslinje 2026-12-29 (`39dc96a`, `TCK-082H1 VERIFIED`):** 146/146 testfiler (573/573 tester), 125 FSD-filer, 37 gröna Factory TDD-testfiler i `scripts/__tests__/` (`ADR-034` fryst till Brosteg D). `outerReconciliation.ts` (235/250 rader) har nu rad-/klausulvis `harBekraftadTestbugg`, `andringsDiff` + `regressionsTestKod`-spärr i `korFemVarforTratt` samt reserverad `FELLOGG`-budget i `byggRetryAnkare`.
* **Noterade bifynd till Brosteg D:** (1) `outerReconciliation.ts:223` (`<=` ger 1 tecken över vid exakt `reserved + suffix === maxTecken`); (2) `tck-082h1.test.ts` har oanvänd `calls`-array (`TS6133` i `runInMemoryTypeCheck` täcker detta i Vägen).
* **Nästa i Brosteg C (ny chatt):** `TCK-082H2` (`preFailFirstReview.ts`) -> `TCK-082H3` (`ticketParser.ts`) -> `TCK-082H4` (`cycleDraftMaker.ts`) -> `TCK-083` (`vfsCycleSnapshot.ts`) -> `TCK-084A`/`B` (`mcp_bridge`).

<!-- SYNC_2026_12_29_PLANERA_GLAPP_MODULAR_EXPANSION -->
###### Planeringsgrindar för kvarvarande icke-tekniska glapp ("Planera att planera", 2026-12-29)
- **Glapp 1 — Självgående `MODULÄR_EXPANSION` & mekaniska filradsfakta (`rader / tak`):** Löses nu i Brosteg C via `TCK-082H4` (`cycleDraftMaker.ts`), `TCK-082H5A` (`constructionInspector.ts`) och `TCK-082H5B-KONSTRUKTIONSPORT` (`pathSchema.ts` + `konstruktionsport.ts`), samt orkestrator-koppling i Brosteg D (0 nya ADR:er).
- **Glapp 2 — Översättningslagret "Svensk intention -> Teknisk delbiljettkö" (Wayfinder bakom `IntentClarificationCard`):** Dedikerad planeringssession *allra först i Etapp 3* (före första UI-biljetten) för hur ren svenska översätts i bakgrunden till delbiljetter med kontrakt, filradsfakta och oberoende facit utan synlig kod.
- **Glapp 3 — Icke-teknisk `IntentReviewCard` kopplad till `besiktningsport.ts`:** Planeras i samma Etapp 3-startsession (körbar förhandsvisning + de 3 bevisade Scenariotriad-löftena på ren svenska i stället för filnamn/diffar).
- **Glapp 4 — Förhandskoll av befintliga domäntester i `cycleDraftMaker.ts`:** Planeras inför Brosteg D / Etapp 3 (hämta relevanta befintliga tester via `hybridRag.ts` redan före biljettlåsning).
- **Uppdaterad körordning Brosteg C:** `TCK-082H2` -> `TCK-082H3` -> `TCK-082H4` -> `TCK-082H5A` -> `TCK-082H5B-KONSTRUKTIONSPORT` -> `TCK-083` -> `TCK-084A/B`.

<!-- SYNC_2026_12_29_PARITET_NOTIS -->
- **Paritetsnotis till Brosteg D (`ticketParser.ts`):** `parseAcceptanceSection` kräver redan noll blanksteg före `(`, men bör kompletteras med snitt mot `## Exakta Kontrakt` + `åäö`-säker gräns (samma mönster som `extractRequiredCalls` i `fas2Loop.ts`).
- **Chattkedja:** Föregående chatt (`TCK-082H1` VERIFIED, `39dc96a`): https://gemini.google.com/app/1fbb3b7f7e8ab899

<!-- SYNC_2026_12_29_HARVEST_H3 -->
- **HARVEST/PRUNE 2026-12-29 (`TCK-082H3`, 0 nya ADR:er, Spår 2 `scripts/` fryst):** `extractRequiredCalls` i `fas2Loop.ts` klarade Gate 3a på försök 1/3. Rotorsak till krasch var semikolon-krock mellan transient test och `tck-079a2.test.ts:52` (+1 på Glapp 4). **In i Brosteg D (`src/features/path/`):** (1) `outerReconciliation.ts`: tillåt 1/1-återöppning av enbart *transient test* när det motsäger ett permanent regressionstest + valfri `biljettKontrakt` i Session 2; (2) `bidiLiveTurnRunner.ts`: säkerställ tystnadsvakt även efter `sendToolResponse` utan efterföljande text.

<!-- SYNC_2026_12_29_REVERT_H3 -->
- **Källkodssyning 2026-12-29 (`TCK-082H3` `35aa7f1` reverterad):** `tck-082h3.test.ts` utelämnade `()` i test 3 vilket drev Fas 2 att ta bort `\(`-kravet i `parseAcceptanceSection` och hårdkoda en 18-ords `common`-svartlista (missat av Fas 3 `MINIMAL`). `35aa7f1` reverterad rent; `TCK-082H3.md` skärpt med `()` + prosa-kontrast (`kaffe`) redo för ren omkörning efter paus.

<!-- SYNC_2026_12_29_TCK082H3_KLAR -->
- **Grön baslinje 2026-12-29 (`0161bd0`, `TCK-082H3` VERIFIED & 100 % genuin):** 149/149 testfiler (581/581 tester), 125 FSD-filer, 39 gröna Factory TDD-testfiler i `scripts/__tests__/` (`ADR-034` fryst till Brosteg D). `ticketParser.ts` (214/250 rader) har nu parentesbalanserad flerradig `extractPublicExportSignatures` och 1-radig `bannedKeywords` med orörd `parseAcceptanceSection` (0 retries i Fas 2 på `gemini-4-live` efter sömlös `1011`-växling).
- **HARVEST/PRUNE (`TCK-082H3`, 0 nya ADR:er):** Prosaregexen `shouldRecordFas3Critique` i `scripts/` svalde Pre-Lock-fynd följt av `INGEN` — redan strukturellt löst i Vägen (`preFailFirstReview.ts` tvingar `godkand: false` vid `fynd.length > 0`, `metaReflection.ts` använder booleska `harBrist`); ingen `scripts/`-patch.
- **Nästa efter paus (Brosteg C):** `TCK-082H2` -> `TCK-082H4` -> `TCK-082H5A` -> `TCK-082H5B-KONSTRUKTIONSPORT` -> `TCK-083` -> `TCK-084A/B`.
- **Idé (Etapp 3 UI):** "Var var vi nu igen?"-startkort för Vägen som visar senaste verifierade läge och föreslår nästa steg utan automatisk körning.

<!-- SYNC_2026_12_30_TCK082H2_KLAR -->

* **Grön baslinje 2026-12-30 (`70e76ed`, TCK-082H2 VERIFIED & 100 % genuin):** 150/150 testfiler (585/585 tester), 126 FSD-filer, 39 gröna Factory TDD-testfiler i `scripts/__tests__/` (ADR-034 fryst till Brosteg D). Ny webbläsarren `testFixtureFacts.ts` (138/250 rader) + uppdaterad `preFailFirstReview.ts` (~228/250 rader) ger `ElementAccessExpression`-skydd i `findGlobalMutationLines` och AST-baserad `FIXTURE-FAKTA (AST):` i `byggForgranskningsAnkare` (0 retries i Fas 2 på `gemini-live-1`; Fas 3 Steg 2 motbevisade falsklarm med `INGEN`).
* **Litet bifynd (ej blockerande):** `testFixtureFacts.ts` låter 1 icke-literalt argument till `.join(dyn)` falla tillbaka på `','` i stället för `valid: false` (städas vid framtida beröring).
* **Nästa i Brosteg C (0 nya ADR:er):** `TCK-082H4` (`cycleDraftMaker.ts`: `delBiljetter` + `SUPERSEDED` + `onOutput` + Glapp 1) -> `TCK-082H5A` -> `TCK-082H5B-KONSTRUKTIONSPORT` -> `TCK-083` -> `TCK-084A/B`.

<!-- SYNC_2026_12_30_TCK082H4_KLAR -->

* **Grön baslinje 2026-12-30 (`d72a04c`, TCK-082H4 VERIFIED & 100 % genuin):** 151/151 testfiler (588/588 tester), 126 FSD-filer, 39 gröna Factory TDD-testfiler i `scripts/__tests__/` (ADR-034 fortsatt fryst till Brosteg D). `cycleDraftMaker.ts` (237/250 rader) har nu `formateraFilRadFakta` + `## Filrader` i kontexten, bakåtkompatibla `delBiljetter` + `ersatterBiljettId` (`SUPERSEDED`) och `onOutput`-callback (0 retries i Fas 2 på `gemini-live-1`, `INGEN` i Fas 3 Steg 1).
* **HARVEST/PRUNE (TCK-082H2 + TCK-082H4, 0 nya ADR:er, 0 scripts/-patchar):** `+1` på `TS6133` i transienta tester (`z` oanvänd i `tck-082h4.test.ts:2`) -> Fack 1 (löses genom att skicka `checkUnusedLocals: true` i `provningsport.ts` under Brosteg D). Litet bifynd: föredra direkt `options.onOutput ? ... : console.log(...)` i `cycleDraftMaker.ts:212` vid nästa beröring.
* **Nästa i Brosteg C (ny chatt):** `TCK-082H5A` (`constructionInspector.ts`) -> `TCK-082H5B-KONSTRUKTIONSPORT` -> `TCK-083` -> `TCK-084A/B`.

<!-- SYNC_2026_12_30_TCK082H5A_KLAR -->
* **Grön baslinje 2026-12-30 (6205889, TCK-082H5A VERIFIED & 100 % genuin):** 152/152 testfiler (592/592 tester), 126 FSD-filer (ADR-034 fryst till Brosteg D). constructionInspector.ts (218/250 rader) har nu kontrollerad MODULÄR_EXPANSION (hasLinePressure >180/.ts & >90/.tsx, isValidNewHelpFile, normaliserad previousFilesMap + oförminskade AST-grindar; 0 retries i Fas 2, Pre-Lock & Fas 3 INGEN).
* **Små bifynd (ej blockerande):** hasLinePressure tar allowedSet?: Set<string> mot Set<string> | null (ändras vid framtida strict-beröring) och oanvänd normalizeVirtualPath-import i tck-082h5a.test.ts.
* **Nästa i Brosteg C (0 nya ADR:er):** TCK-082H5B-KONSTRUKTIONSPORT -> TCK-083 -> TCK-084A/B.

<!-- SYNC_2026_12_31_HARVEST_H5B -->
* **HARVEST/PRUNE 2026-12-31 (TCK-082H5B försök 1, 0 nya ADR:er, Spår 2 scripts/ fryst):** `STAGNATION_ABORT` orsakades av `noLib: true`-testbugg (`console`/`JSON`/`const a`×190) + blind `oppnad: true`-assertion + `!options.isMaint` i biljetten. **In i Brosteg D (`pathOrchestrator.ts`):** kör `vfsRollback.aterstallSnapshot(cycleId)` även vid terminala muteringsfel (`yttreForsok >= maxOmvandelse`, `DÖDLÄGE_ADR_019`, `MAX_PROVNINGSPORT_ATEROPPNINGAR`) medan `AVBRYT`/`OGILTIG_PORT` fortsatt snabbstoppar utan rollback (negativt Factory TDD-test). **+1** på `TS6133` i `provningsport.ts` (Fack 1) och Glapp 4.

<!-- SYNC_2026_12_31_TCK082H5B_KLAR -->
* **Grön baslinje 2026-12-31 (`cdaa912`, `TCK-082H5B-KONSTRUKTIONSPORT` VERIFIED & 100 % genuin):** 153/153 testfiler (596/596 tester), 126 FSD-filer, 39 gröna Factory TDD-testfiler i `scripts/__tests__/` (`ADR-034` fryst till Brosteg D). `pathSchema.ts` (190/250 rader) och `konstruktionsport.ts` (141/250 rader) slutkopplar Glapp 1 (`previousFiles`, `allowModularExpansion`, `activeDomain`, dynamisk `effectiveTargetFiles`-union) med 0 retries i Fas 2 på `gemini-live-1` och `INGEN` i både Pre-Lock och Fas 3. Nästa i Brosteg C (ny chatt): `TCK-083` (`vfsCycleSnapshot.ts`) -> `TCK-084A/B` (`mcp_bridge`).

<!-- SYNC_2026_12_31_SPAR2A_OUTLINE -->
* **Spår 2A (Factory TDD i `scripts/`, `ADR-034` åter fryst till Brosteg D):** `rollbackFailedDomainBuild` i `scripts/lib/shellAndBackup.ts` + engångskrok i `scripts/run-planera-live.ts` (40 gröna Factory TDD-testfiler, `scripts/__tests__/crashDomainRollback.test.ts`). Sparar `doc/LAST_CYCLE/CRASH_DIFF.patch` först och återställer sedan kraschad `src/features/<domän>/` + aktivt transient test utan att röra granndomäner eller `doc/`.
* **Outline-förfining inför `TCK-084A` & Etapp 3 (0 nya ADR:er):** Lägg till deterministisk `outlineOnly: true`-läsning i `mcp_bridge/tools/vfsReadAndSearchTools.ts` (`vfs_read_file` returnerar rubriker + 1-baserade radnummer för stora `.md`-filer och exporter för `.ts`/`.tsx` utan synkdrift). Vid Etapp 3-start: inför smalt `## INNEHÅLLSINDEX` överst i `FARDPLAN.md` (enbart `##`-huvudsektioner) och arkivera avslutade Etapp 0–1-loggar till `doc/FARDPLAN_ARKIV.md`.

<!-- SYNC_2026_12_31_TCK083_KLAR -->
- **Grön baslinje 2026-12-31 (629c37f, TCK-083 VERIFIED & 100 % genuin prod-kod):** 155/155 testfiler (602/602 tester), 127 FSD-filer (ADR-034 fryst till Brosteg D). `vfsCycleSnapshot.ts` (167/250 rader) + `index.ts` (7 rader) ger React-/Node-fri cykelbunden snapshot/rollback kompatibel med `CykelRollbackPort`, `doc/.TICKETS/`-skydd och deterministisk `hamtaCykelDiff`.
- **Syning & Brosteg D-skörd (0 nya ADR:er):** (1) Pre-Lock-falsklarm på `gemini-4-live` raderade 2 `doc/.TICKETS/`-assertions i `vfsCycleSnapshot.test.ts` och rad 111 har TS2339-stavfel (`diffAll.andeFiler`) -> städas vid nästa `google_drive_sync`-/Brosteg D-pass; (2) in i Vägen Brosteg D: kör `runInMemoryTypeCheck` på testfilen efter Fas 2 (Fack 1) + AST-vakt i `provningsport.ts` mot att Pre-Lock-reparation tyst minskar antalet `expect(`-anrop (Fack 2). Nästa i Brosteg C (ny chatt): `TCK-084A` -> `TCK-084B`.

<!-- SYNC_2026_12_31_TCK083B_KLAR -->
- **Grön baslinje 2026-12-31 (6148b06, TCK-083B VERIFIED & 100 % ren prod-kod):** 157/157 testfiler (608/608 tester efter Skördad Legacy-radering av gamla `vfsCycleSnapshot.test.ts` + nya `gate3aNoOpExpectGuard.test.ts`), 127 FSD-filer, 42 Factory TDD-testfiler (ADR-034 åter fryst till Brosteg D). `vfsCycleSnapshot.ts` (166/250 rader) håller nu enbart aktiv `activeSnapshot` i RAM, filtrerar `.tsx`/`.jsx`-tester i `hamtaCykelDiff` och sorterar locale-oberoende via UTF-16 (0 retries i Fas 2, `INGEN` i Pre-Lock & Fas 3).
- **Spår 2 Factory TDD klara:** `postFas2AndPreLockGuards.test.ts` (post-Fas 2 `assertScopedTypeCheck` på transient testfil + `detectAssertionStripping`/`guardPreLockRepairAssertions`) och `gate3aNoOpExpectGuard.test.ts` (`findNoOpExpectLines` + `NO_OP_ASSERTION` i `scripts/drivers/ts.js`).
- **HARVEST/PRUNE in i Vägen Brosteg D (0 nya ADR:er):** (1) Paritetsportning till `alibiInspector.ts` av `findNoOpExpectLines` (`NO_OP_ASSERTION`) samt till `provningsport.ts` av `detectAssertionStripping` + post-Fas 2 `runInMemoryTypeCheck`; (2) +1 på Fack 1 (`checkUnusedLocals`/TS6133 i testfiler). Nästa i Brosteg C (ny chatt): `TCK-084A` -> `TCK-084B`.
<!-- SYNC_2026_12_31_HARVEST_084A -->
* **HARVEST/PRUNE 2026-12-31 (TCK-084A försök 1–2, 0 nya ADR:er, ADR-034 fryst):** Försök 1: klyvde gate3aSyntaxGuard.js (< 250 rader, Factory TDD). Försök 2: FAS3_BRIST_STOPP fångade 5 verkliga brister/fusk efter falsk TESTBUGG-återöppning. **In i Brosteg D (Spår 1 Vägen):** (1) `pathNodePorts.ts`: snabb `verify-architecture`-preflight före första Live-sessionen; (2) `outerReconciliation.ts`: filtrera bort falsk `TESTBUGG` som pekar direkt på prod-målfil/källkod; (3) `pathOrchestrator.ts`: kör full konstruktionsomgång (inte `apply_patch`-repair) efter `1/1`-återöppning av Prövningsporten. **+1** på `1011`-fallback till `gemini-4-live`.
<!-- SYNC_2027_01_01_HARVEST_084A_R3 -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084A försök 3 på 1011-reserv gemini-4-live, 0 nya ADR:er):** Nya Spår 2-ombygget fungerade (3/4 tester gröna), men 1/1-återöppningen brändes på TS2430 som slank förbi Pre-Lock p.g.a. befintlig index.ts. **In i Brosteg D (Spår 1 Vägen):** (1) Pre-Lock-typfiltret i `path/`: exkludera `/index\.tsx?$/` ur `isBrownfield` och gör `TS2430`/`TS2320` till alltid hårda fel; (2) `constructionInspector.ts`: utöka `findGlobalMutationLines` mot `*.prototype`-kapning. **+1** på `1011`-fallback till `gemini-4-live`.
<!-- SYNC_2027_01_01_HARVEST_084A_R4 -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084A försök 4 på 1011-reserv gemini-4-live, 0 nya ADR:er):** Nya Pre-Lock-filtret fångade TS2345 direkt och FAS3_BRIST_STOPP fångade enda felet (hårdkodad `## Setup ? 9`) efter off-by-one i `new Map([...])`-fixture. **In i Brosteg D (Spår 1 Vägen):** `testFixtureFacts.ts`: utöka `extractTestFixtureFacts` med `PropertyAssignment` och 2-elements `Map`-tupler (exkl. `.join()`) så flerradiga VFS-fixtures alltid får exakta radnummer i Pre-Lock. **+1** på `1011`-fallback före kl. 09:00.
<!-- SYNC_2027_01_01_HARVEST_084A_R5 -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084A försök 5, 0 nya ADR:er):** Nya Map-FIXTURE-FAKTA fångade L6->L7 i Pre-Lock och hela TCK-084A gick 162/162 grönt med 0 testfel, men FAS3_BRIST_STOPP fällde Steg 2:s prosafrikännande ("Steg 1 är ett falsklarm... Ingen justering krävs"). **In i Brosteg D (Spår 1 Vägen):** (1) `metaReflection.ts`: frikänn otvetydiga prosafrikännanden enbart när motsägelse-/kvarvarande-brist-markörer saknas; (2) `ticketParser.ts`: skanna publika klassmetoder på djup 1 i `extractPublicExportSignatures` (ej 5-raderskapning). **+1** på `1011`-fallback.
<!-- SYNC_2027_01_01_HARVEST_084A_R6 -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084A försök 6 på 1011-reserv gemini-4-live, 0 nya ADR:er):** Nya GRANNKONTRAKT gav 0 McpServer-/as-any-fel och FAS3_BRIST_STOPP fångade 2 hårdkodningar efter missade `vfs.setFile(...)`-fixtures i Pre-Lock. **In i Brosteg D (Spår 1 Vägen):** (1) `testFixtureFacts.ts`: stöd även 2-arguments `CallExpression` (`setFile`/`set`/hjälpare) + deduplicering; (2) `bidiLiveModelPolicy.ts`/`pathNodePorts.ts`: valfri `allowCodeFallback: false` för snabbstopp vid `1011` i Fas 2. **+1** på `1011`-fallback före kl. 09:00 CET.
<!-- SYNC_2027_01_01_TCK084A_KLAR -->
###### Lägesuppdatering 2027-01-01 (TCK-084A VERIFIED -> TCK-084B)
* **Grön baslinje (162f996):** 163/163 testfiler (622/622 tester), 129 FSD-filer, 52 Factory TDD-testfiler (ADR-034 fryst till Brosteg D). `vfsOutlineHelper.ts` (115 rader) och `vfsReadAndSearchTools.ts` (209 rader) är 100 % genuina och webbläsarrena.
* **Mindre syningnoter inför Brosteg D (icke-blockerande):** Exportera de 3 arg-schemana i `vfsReadAndSearchTools.ts`, lägg till `(tom outline)`-fallback, städa dubbel `export *` i `mcp_bridge/index.ts` samt stärk Test 4 i `vfsOutlineHelper.test.ts` med `VfsReadAndSearchToolsDefinitions`, `caseSensitive` och `truncated: true`.
* **Nästa biljett (ny chatt):** `TCK-084B` (sista biljetten i Brosteg C före Brosteg D).
<!-- SYNC_2027_01_01_HARVEST_084A_FINAL -->
* **Slut-HARVEST/PRUNE 2027-01-01 (TCK-084A VERIFIED 162f996, 0 nya ADR:er, ADR-034 fryst i scripts/):** **In i Brosteg D (Spår 1 Vägen):** (1) `ticketParser.ts`: låt `parseAcceptanceSection` matcha rena backtick-funktionsnamn (utan `(`) mot exporterade funktioner i `## Exakta Kontrakt` så Skyddsregel 1 aldrig tyst tömmer `--require-calls`; (2) `pathNodePorts.ts`: hoppa över automatisk `export *`-barrelsynk när `index.ts` ingår i `Målfiler` och redan uppdaterats i Fas 2. **Arbetshygien:** kedja aldrig global `npx tsc --noEmit &&` före `git commit`.

<!-- SYNC_2027_01_01_HARVEST_084B_R1 -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084B försök 1 på 1011-reserv gemini-4-live, 0 nya ADR:er):** `TESTBUGG_ABORT` + `AUTO-ROLLBACK` fångade felaktig JSON-RPC `method` i Test 4. Spår 2 Factory TDD (`prodAmbientAndTicketCheatGuard.test.ts`, 48 testfiler) installerad i `gate3aSyntaxGuard.js` + `fas2Tooling.ts` före omkörning på `gemini-live-1`.
* **Brosteg D (Spår 1 Vägen — `src/features/path/engine/constructionInspector.ts`):** Lägg till diff-scopade AST-spärrar mot `declare module '...'` (`DECLARE_MODULE_IN_PROD`) och hårdkodade `transient_TCK-*`-undantag i sträng-/regexliteraler (`TRANSIENT_TICKET_CHEAT`) i produktionskod (tillåt generella prefix som `src/__tests__/transient_` och kommentarer), med 2 negativa Factory TDD-tester (bevisat i `TCK-084B`).

<!-- SYNC_2027_01_01_HARVEST_084B_R2_SYNERGY -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084B försök 2 på `gemini-live-1`, 0 nya ADR:er):** Fas 3 Steg 1 fångade verklig ADR-019-bugg (`??` i `codeWriteGuard.ts:100`), men Steg 2 på `gemini-4-live` frikände den felaktigt (`FAS3_BRIST_STOPP` + `AUTO-ROLLBACK` räddade repot). Spår 2 Factory TDD (`codeReviewModelSynergy.test.ts`, 49 testfiler) inför delad `resolveCodeReviewModel` (`fas3_narrow` -> chat; `pre_lock` & `fas3_broad` -> code).
* **Brosteg D (Spår 1 Vägen — Synergi i `bidiLiveModelPolicy.ts` + `provningsport.ts` + `metaReflection.ts`):** Inför samma delade `resolveCodeReviewModel(role, env)` i `src/features/path/engine/bidiLiveModelPolicy.ts` så både Pre-Lock i `provningsport.ts` och Fas 3 Steg 2 i `metaReflection.ts` använder `code`-modellen (med sticky 1011-fallback), med negativt Factory TDD-test (bevisat i `TCK-084B`).

<!-- SYNC_2027_01_01_HARVEST_084B_R3_5ROLL -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084B försök 3, 0 nya ADR:er):** 5-Varför Kanal 1 + Pre-Lock på `gemini-live-1` brände kodkvot utan bevisad vinst; blinda `isError`-assertions dolde verklig felkod i Test 4 (åtgärdat i `TCK-084B.md`). Spår 2 Factory TDD (`codeReviewModelSynergy.test.ts`) utökas till 5-rolls-SSOT i `liveModelPolicy.ts` + `channelRunner.ts`.
* **Brosteg D (Spår 1 Vägen — 5-rolls-synergi i `bidiLiveModelPolicy.ts`, `provningsport.ts`, `outerReconciliation.ts`, `metaReflection.ts`):** Samla all analysrouting i en enda `resolveCodeReviewModel(role, env)`: frekventa läs-/larmroller (`pre_lock`, `fas3_narrow`, `five_why_ch1`) -> `chat`-profil, sällsynta bindande slutdomar (`five_why_ch2`, `fas3_broad`) -> `code`-profil med sticky 1011-fallback, bevisat med negativt Factory TDD-test (bevisat i `TCK-084B`).

<!-- SYNC_2027_01_01_HARVEST_084B_R4_SYNERGY -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084B försök 4, 0 nya ADR:er):** `DECLARE_MODULE_SPÄRR` stoppade nytt prod-fusk skarpt, men `TS2353` på delade `IMcpDriveStore` slank förbi brownfield-Pre-Lock och girig `.*`-negation över `,` i `fas2Recovery.ts` missade Kanal 2:s bekräftade `TESTBUGG` (`ADR-019_DEADLOCK` + `AUTO-ROLLBACK`). Spår 2 Factory TDD (`preLockReadOnlyAndTestbugClauseGuard.test.ts`, 50 testfiler) tätar båda.
* **Brosteg D (Spår 1 Vägen — Synergi i `provningsport.ts` + `outerReconciliation.ts`):** (1) Behandla `TS2353`/`TS2339` på anonyma `{ ... }`-typer och icke-måltyper importerade utanför `allTargetFiles`/domän-barrel som hårda Pre-Lock-fel även i brownfield; (2) Använd delfras-scopad `isNegatedTestBugClause` (split på `,`, `:`, `vilket`, `därför`, `men`, `dock`) i `harBekraftadTestbugg` i `outerReconciliation.ts` så negerade bisatser aldrig släcker en bekräftad `TESTBUGG` (bevisat i `TCK-084B`, 2 negativa Factory TDD-tester).

<!-- SYNC_2027_01_01_HARVEST_084B_R5_SYNERGY -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084B försök 5, 0 nya ADR:er):** Tre deterministiska luckor blottlades: CommonJS `require()` i ESM-test (`STAGNATION_ABORT`), obacktickad `**Målfiler:**` skapade fantomfilen `tools/a.ts` i `ACTION LOOP`, samt Pre-Lock 12K-kapning utan trunkeringsnotis + `TS2339`-falsklarm på brownfield-returtyp. Spår 2 Factory TDD (`esmRequireMalfillerAndPreLockGuard.test.ts`, 51 testfiler) löser alla tre som delade SSOT-synergier.
* **Brosteg D (Spår 1 Vägen — Synergi i `alibiInspector.ts`, `constructionInspector.ts`, `provningsport.ts`, `preFailFirstReview.ts`):** (1) AST-spärra CommonJS `require()` i både test- och produktionskod + `Require stack:` i Fail-First; (2) Begränsa anonym `{ ... }`-typkoll i brownfield-Pre-Lock till `TS2353` (fria `TS2339` på härledd returtyp från målfil); (3) Höj numrerad testfilsbudget till 22K med explicit trunkeringsnotis (bevisat i `TCK-084B`, negativa Factory TDD-tester).

<!-- SYNC_2027_01_01_HARVEST_084B_R6_SYNERGY -->
* **HARVEST/PRUNE 2027-01-01 (TCK-084B försök 6 på 1011-reserv `gemini-4-live`, 0 nya ADR:er):** Nya skydden gav 0 fantomfiler, 0 `require()` och billigt tidigt stopp i `PRE_LOCK_TSC_ABORT` före Fail-First. Tre skadefria synergier skördades: delade `src/shared/`-kontrakt i `GRANNKONTRAKT`, exakt källkodsrad per Pre-Lock TS-fel samt AST-vakt mot felstavade `z.enum`-koder i assertions (`preLockSharedAndEnumTypoSynergy.test.ts`, 52 testfiler).
* **Brosteg D (Spår 1 Vägen — Synergi i `ticketParser.ts`, `provningsport.ts`, `preFailFirstReview.ts`):** (1) Inkludera direkt importerade `src/shared/`-kontrakt från målfiler i `extractPublicExportSignatures`/grannkontexten; (2) Annotera Pre-Lock TS-fel med exakt källkodsrad (håll `BEFINTLIGT TEST` rent för `apply_patch`); (3) AST-detektera nära felstavade `z.enum`-literaler i `expect(...).toBe/toEqual/toContain(...)` före Fail-First (bevisat i `TCK-084B`, negativa Factory TDD-tester).
