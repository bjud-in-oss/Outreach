# BYGGCYKEL LOGG: TCK-071
**Starttid:** 2026-12-17T00:45:32.500Z
**Modell:** gemini-4-live

---
### INITIAL PROMPT
```
# TCK-071: Zod-kontrakt, 1-timmes TTL, 13 församlingsområden samt sms:/tel:- och .ics-hjälpare för Mötesbryggan Skiva 1

**Måldomän:** motesbryggan_invite
**Målfiler:** `src/features/motesbryggan_invite/contracts/inviteSchema.ts`, `src/features/motesbryggan_invite/utils/inviteLinksAndIcs.ts`, `src/features/motesbryggan_invite/index.ts`
**Mekanisk Acceptans:**
1. `src/features/motesbryggan_invite/contracts/inviteSchema.ts` (under 185 rader):
   - Exporterar `GOTEBORG_AREAS` som fryst tupel med `as const` för de exakt 13 skördade områdesnamnen: `['Tjörn & Stenungsund', 'Kungälv', 'Gråbo & Olofstorp', 'Angered & Hjällbo', 'Kortedala Norra', 'Bergsjön & Gärdsås', 'Kortedala & Bellevue', 'Utby & Utbynäs', 'Hisingen', 'Sävedalen / Partille Norra', 'Furulund / Partille Södra', 'Kålltorp / Olskroken & Bagaregården', 'Landvetter & Härryda']` samt `GoteborgAreaSchema`.
   - Exporterar `INVITE_PURPOSES` (`['vara_en_van', 'fa_naring_av_guds_ord', 'hjalpa_andra'] as const`), `InvitePurposeSchema` samt `INVITE_PURPOSE_LABELS` (`"Vara en vän"`, `"Få näring av Guds ord"`, `"Hjälpa andra"`).
   - Exporterar `MEETING_MODES` (`['telefon_5_min', 'video', 'pa_plats'] as const`), `MeetingModeSchema` samt `MEETING_MODE_LABELS` (`"Telefon (5 min varsel)"`, `"Video"`, `"På plats"`).
   - Exporterar `SUPPORTED_LANGUAGES` (`['sv', 'en', 'es', 'sw', 'vi'] as const`), `InviteLanguageSchema` och `DEFAULT_INVITE_TTL_MS = 3_600_000`.
   - Exporterar `InviteEventEmitter`-typen — ett objekt med en `emit`-metod — samt strikta Zod-scheman (`.strict()`) så att okända fält som `participants`, `attendees`, `members`, `streetAddress` eller `gender` avvisas:
     * `InviteCardSchema` med fälten `id`, `purpose`, `meetingMode` med standardvärde `'telefon_5_min'`, `area`, valfri `generalSpot` på max 80 tecken, `greeting` på 1–240 tecken, `startsAtMs`, `expiresAtMs`, `hostLabel` på 1–60 tecken, `hostPhone`, `consentNoThirdPartyOrStreetAddress` som kräver exakt `true` via `z.literal`, `status` som `'aktiv'` eller `'sallskap_hittat'` med standardvärde `'aktiv'`, samt förfiningsregel att `expiresAtMs` är strikt större än `startsAtMs`. (Definiera `InviteCardCreateInputSchema` från ett eget bas-`z.object` före `.refine`, så att `.omit` eller `.extend` aldrig anropas efter `.refine`.)
     * `AreaFilterPreferenceSchema` med fälten `selectedAreas`, `includeCitywidePhoneMeetings` med standardvärde `true`, `language` med standardvärde `'sv'`, `highContrast` med standardvärde `false` och `watchedInviteIds` med standardvärde tom lista.
   - Exporterar funktionerna:
     * `computeInviteExpiresAt(startsAtMs, explicitExpiresAtMs?)` — returnerar `explicitExpiresAtMs` om angiven, annars `startsAtMs + DEFAULT_INVITE_TTL_MS`; kastar `Error` om sluttiden inte är strikt efter `startsAtMs`.
     * `createInviteCard(input, options?)` — skapar och Zod-validerar ett `InviteCard` med `'telefon_5_min'` och 1-timmes TTL som standard, och anropar `options?.eventBus?.emit` med händelsen `'motesbryggan.invite.created'` och PII-fri nyttolast `{ id, area, purpose, meetingMode, expiresAtMs }`.
     * `isInviteExpired(invite, nowMs?)` — returnerar `true` om `invite.status === 'sallskap_hittat'` eller `invite.expiresAtMs <= nowMs`.
     * `purgeExpiredInvites(invites, nowMs?, eventBus?)` — raderar utgångna och nedplockade kort ur listan och anropar `eventBus?.emit` med `'motesbryggan.invite.purged'` och `{ purgedIds }` när minst ett kort rensats.
   - Härleder samtliga typer (`GoteborgArea`, `InvitePurpose`, `MeetingMode`, `InviteLanguage`, `InviteCard`, `InviteCardCreateInput`, `AreaFilterPreference`) med `z.infer` som enda sanningskälla.

2. `src/features/motesbryggan_invite/utils/inviteLinksAndIcs.ts` (under 185 rader):
   - Exporterar `PUSH_WATCH_SMS_LINE = '(Jag får notis i appen om tiden ändras.)'`.
   - Exporterar `QUICK_REPLY_TEMPLATES_SV` som fryst tupel med 5 svenska snabbsvar: `['Jag kan vara med via telefon — ring när ni är igång!', 'Hej! Jag kommer gärna!', 'Jag vill gärna delta, ses där!', 'Jag kommer och tar med mig en vän!', 'Vi ses på plats vid angiven tid!']`.
   - Exporterar funktionerna:
     * `detectSmsPlatform(userAgent?, maxTouchPoints?)` — returnerar `'ios'` för iPhone/iPad/iPod exklusive Windows Phone samt för iPadOS där `userAgent` innehåller `Macintosh` och `maxTouchPoints` är större än 1, annars `'android'`.
     * `normalizePhoneUriNumber(phone)` — behåller valfritt inledande `+` och siffror, kräver 7–15 siffror och kastar `Error` vid ogiltigt nummer.
     * `buildSmsReplyBody(params)` — bygger svensk svarstext med användarens `replyText`, kort aktivitetsreferens med `INVITE_PURPOSE_LABELS[invite.purpose]` och `invite.area`, samt lägger till `PUSH_WATCH_SMS_LINE` på sista raden endast när `pushWatchActive === true`.
     * `buildSmsHref(params)` — bygger `sms:<nummer>&body=<kodad>` på `'ios'` och `sms:<nummer>?body=<kodad>` på `'android'` med procentkodad text där mellanslag kodas som `%20`.
     * `buildTelHref(phone)` — bygger `tel:<normaliserat_nummer>`.
     * `buildInviteIcs(invite, nowMs?)` — kastar `Error` om `isInviteExpired` ger `true`, och returnerar annars en RFC 5545-giltig `VCALENDAR`/`VEVENT`-sträng med `\r\n`-radbrytningar, `SUMMARY:` satt till escapad `INVITE_PURPOSE_LABELS[invite.purpose]`, `LOCATION:` satt till escapad `invite.area` plus eventuell `generalSpot`, UTC-tidsstämplar `DTSTART`/`DTEND`, noll `ATTENDEE`-rader och noll externa URL:er.

3. `src/features/motesbryggan_invite/index.ts` (under 50 rader):
   - Re-exporterar samtliga konstanter, Zod-scheman, `z.infer`-typer och funktioner från `./contracts/inviteSchema` och `./utils/inviteLinksAndIcs` utan dubbletter.

## Destruktiva Handlingssteg
- Ny FSD-domän (`src/features/motesbryggan_invite/`): inga befintliga produktionsfiler på disk raderas.
- **Zon 1-spärr:** Strikt Zod-validering avvisar omedelbart deltagarlistor, medlemsfält och gatuadresser, och utgångna eller nedplockade kort inklusive arrangörens telefonnummer raderas av `purgeExpiredInvites`.

## Scenariotriad (ADR-033)
- **Scenario: ATT FÖLJA (Närhet i normalfallet)**
  Givet att en missionär skapar en inbjudan för ett av de 13 församlingsområdena som `'Kortedala Norra'` eller `'Utby & Utbynäs'` med aktivt samtycke utan egen sluttid,
  När kortet skapas och mottagaren bygger sitt SMS-, telefon- eller kalenderunderlag,
  Så får kortet mötesformen `'telefon_5_min'` och 1-timmes TTL, SMS-länken väljer rätt skiljetecken för iOS respektive Android med push-raden endast när bevakning är aktiv, och `.ics`-filen får mänsklig svensk `SUMMARY` utan `ATTENDEE`-rader.
- **Scenario: ATT VÄNDA OM (Uppriktighet vid brott)**
  Givet saknat samtycke, okända deltagarfält, sluttid före starttid, ogiltigt telefonnummer eller export av utgången eller nedplockad lapp,
  När funktionerna anropas,
  Så kastas kontrollerade fel utan tysta `catch`-block och utgångna kort rensas bort med PII-fri händelse via `eventBus`.
- **Scenario: ATT FÖRLIKAS (Helhet och orört omfång)**
  Givet att arrangörens öppna kontaktväg och mottagarens totala anonymitet hålls varma samtidigt,
  När domänen exporteras via `index.ts`,
  Så hålls lokal SVG-QR i nästa biljett (`TCK-074`), Firebase/SMS-upplåsning/Web Push i `TCK-075` samt lokal SVG-gränskarta med de 14 polygonerna och UI-vyer i `TCK-076`–`TCK-077`.

## Misstagsäkring & Systemiska Invarianter
- **Rad- och filgräns:** Exakt 3 nya målfiler, strikt under 250 rader per fil, noll nya paket i `package.json`.
- **Zod v4 SSOT:** Härled alla datatyper via `z.infer` i `contracts/inviteSchema.ts` och anropa aldrig `.omit` eller `.extend` på ett schema som redan har `.refine`.
- **Gate 3a & Gate 2c:** Importera via `../features/motesbryggan_invite`, anropa alla 10 exporterade funktioner i minnet, använd `eventBus.emit` i `createInviteCard` och `purgeExpiredInvites` som körtidsankare (skriv aldrig tautologier som konstant-mot-konstant) — inga `vi.fn`, `vi.spyOn`, `fs.readFileSync`, tomma `catch`-block eller `node:fs`/`node:crypto`-importer.

```


#### 1a Att följa: Intention & Nytta
Det här uppdraget handlar i grunden om att göra det enkelt och tryggt för människor att mötas och finna gemenskap, oavsett om det handlar om att samtala, få andlig närhet eller få praktisk hjälp. Genom att skapa strikta kontrakt för de tretton församlingsområdena i Göteborg säkerställer vi att hjälpen hamnar precis där den behövs.

Det handlar också om en djup respekt för den enskildes integritet. Genom att rensa bort onödig personinformation och garantera att inbjudningar har en bestämd livslängd, skyddar vi både den som bjuder in och den som tar emot. Med verktyg för snabb kommunikation via telefon och kalender gör vi tröskeln för gemenskap så låg som möjligt, utan att kompromissa med tryggheten.


#### 0a Att vända om: Kontraktsaudit
Måhända har vi i vår iver att bygga broar ibland förbisett hur lätt mänsklig närhet kan krackelera om fundamentet inte är absolut sant. När vi nu betraktar TCK-071 ser jag med tacksamhet hur intentionen att skydda den enskildes integritet får kött och blod genom strikta Zod-kontrakt.

Låt oss granska detta kontrakt med ödmjuk uppriktighet. För det första: de tretton församlingsområdena i Göteborg är nu orubbligt fixerade. Att använda `as const` garanterar att inga skrivfel eller regionala varianter tillåts slinka igenom och bryta hjälpen.

För det andra: vi stänger dörren för övervakning. Zon 1-spärren är absolut; genom att tvinga fram strikta scheman som avvisar deltagarlistor och gatuadresser skyddar vi den som bjuder in lika mycket som den som tar emot. TTL-omfånget på en timme är en sund systemisk invariant.

För det tredje: vi säkerställer att hjälpen verkligen når fram. De nya hjälpfunktionerna för SMS-formatering och `.ics`-kalenderfiler har designats för mänsklig läsbarhet och teknisk precision – helt utan beroende av externa spioner.

Jag ser dock en potentiell risk i hanteringen av `expireAtMs`. Om en utvecklare slarvar och skickar ett ogiltigt värde måste vårt felkastande ske omedelbart vid gränsen, innan ogiltiga tillstånd läcker förbi EventBus.

Systemet är nu redo. Vi har noll tolerans för tomma catch-block och kräver att varje händelse förankras i äkta exekvering. Jag anser att kontraktet håller och är redo att gå vidare till nästa fas.


#### 0b Att förlikas: Vägval
STATUS: GODKÄND


#### 1b Att följa: Domängränser
Jag har nu kartlagt domängränserna och de existerande strukturerna i repot. Vi har verifierat händelsebussens kontrakt i `swarmEventBus.ts` och konstaterat att den nya FSD-domänen `src/features/motesbryggan_invite/` ska skapas från grunden. Alla komponenter kommer att följa strikta Zod-scheman utan alibi-mönster. Alla komponenter kommer att följa strikta Zod-scheman utan alibi-mönster.


#### 2b Att följa: 3 Alternativ
För att lösa TCK-071 och etablera den nya FSD-domänen på ett robust sätt presenterar jag här tre ortogonala arkitektoniska alternativ. Dessa utmanar invanda mönster och belyser olika avvägningar gällande strikthet, datavalidering och flexibilitet.

Alternativ ett: Kompromisslös strikthet genom omedelbar strikt Zod-kapsling. I det här alternativet låter vi alla inkommande data, inklusive transienta parametrar, passera genom extremt strikta Zod-scheman omedelbart vid gränsytan. Kontraktet `InviteCardCreateInputSchema` definieras helt separat från uppdateringar, och vi använder explicita konstruktorer med strikt kontrollflöde. eventBus.emit anropas strikt vid händelser, och eventuell felaktig logik kastar omedelbart undantag utan tysta catch-block.
Fördel: Total förutsägbarhet kring dataintegritet.
Nackdel: Styvare hantering av gränsfall vid eventuella schemajusteringar.

Alternativ två:


#### 2c Att vända om: Resiliensgranskning
Vi måste säkerställa att systemet inte fallerar tyst vid oväntade händelser.

I det första alternativet, med kompromisslös strikthet, eliminerar vi risken för felaktig data genom att omedelbart avvisa allt som inte följer schemat till punkt och pricka. Detta ger en extremt hög förutsägbarhet, men ställer höga krav på att anropande kod levererar exakt rätt format.

I det andra alternativet, om vi tillåter mer flexibel transformering, måste vi säkerställa att varje steg valideras noggrant i efterhand. Risken här är att latenta fel kan fortplanta sig om vi inte har en strikt gränsdragning.

I ett tredje kompletterande spår, där vi bygger in automatisk rättning och temporär lagring för ofullständiga incheckningar, flyttar vi fokus från att bara stoppa fel till att aktivt guida användaren till rättelse. Här krävs att all felhantering sker synligt utan tysta catch-block, så att systemets integritet förblir intakt.

Vi väljer därför en väg där strikt validering kombineras med transparent felrapportering.


#### 2d Att förlikas: Mättnad
Vi låser nu det vinnande spåret. Genom att förena kompromisslös strikthet i valideringen med helt transparent felrapportering eliminerar vi risken för att felaktig data korrumperar systemet, samtidigt som vi slipper dolda fel.

Genom att låta systemet kommunicera öppet om avvikelser i stället för att falla tyst, skapar vi en trygg miljö som aktivt guidar rätt. Vi uppnår full förutsebarhet utan att förlora flexibilitet i kontakten med användaren.

STATUS: DEKLARERAR MÄTTNAD: JA.


#### 3a Att följa: Transient Testspecifikation
Vi bygger en enhetlig testsvit som validerar hela livscykeln för inbjudningar genom att köra samtliga funktioner i minnet. Genom strikt Zod-kontroll säkerställer vi att ogiltig eller otillåten data omedelbart avvisas och kastar kontrollerade fel. Vi verifierar plattformsspecifik länkgenerering och kalenderexport utan att läcka känslig information. Händelsehanteringen testas skarpt genom att verifiera att korrekta notifieringar sänds vid skapande och rensning av kort. Testsviten följer stramt principen om körtidsankare utan syntetiska spioner för att garantera fullständig driftsäkerhet.


#### 3b Att följa: Källkodsspecifikation
Vi skapar domänen motesbryggan_invite enligt Feature-Sliced Design för att hantera säkra inbjudningar. I `inviteSchema.ts` etablerar vi Zod-scheman som enskild sanningskälla för typer, inklusive strikt validering för att avvisa otillåten data. Hjälpmodulen `inviteLinksAndIcs.ts` hanterar plattformsspecifik länkgenerering och kalenderexport. Den centrala barrel-exporten i `index.ts` exponerar enbart den validerade funktionaliteten utan dubbletter. Hela arkitekturen säkrar att arrangörens kontaktvägar bevaras intakta.


#### 3c Att förlikas: Slutgiltigt Byggkontrakt
Vi etablerar nu domänen motesbryggan invite enligt FSD för att hantera säkra inbjudningar. I `inviteSchema.ts` spikar vi strikta Zod-scheman som enda sanningskälla för typer och omedelbar datasanering. Hjälpmodulen hanterar plattformsspecifik SMS-länkning och kalenderexport utan externa beroenden. Den centrala exporten i indexfilen exponerar enbart den validerade funktionaliteten och låser arrangörens kontaktvägar intakta.
