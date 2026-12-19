# TCK-075B: Anonyma VAPID Web Push-kontrakt, läskvitton & självraderande push-relä

**Måldomän:** motesbryggan_invite (`src/features/motesbryggan_invite/`)
**Målfiler:** `src/features/motesbryggan_invite/contracts/vapidPushSchema.ts`, `src/features/motesbryggan_invite/services/vapidPushRelay.ts`, `src/features/motesbryggan_invite/index.ts`
**Förutsättning:** TCK-071 måste vara VERIFIED (kompletterar relägrunden från del 075A i samma domän).
**Dataskyddszon:** Zon 1 – Kyrko- och missionszonen (ADR-035 & ADR-037: 0 % deltagar-/medlemsdata, 0 nya npm-beroenden).

## Scenariotriad
* **Att följa (Närhet & pålitliga notiser):** En besökare kan anonymt prenumerera på utvalda Göteborgsområden, telefonträffar i hela stan och bevakade kort, samt frivilligt slå på upprepade påminnelser (snooze) med eget tidsintervall som blippar som nya notiser tills användaren aktivt skickar ett anonymt läskvitto.
* **Att vända om (Zon 1-skydd & självradering):** Alla scheman avvisar personuppgiftsfält och osäkra HTTP-adresser. Påminnelser är avstängda som standard, kan stängas av separat utan att avsluta grundprenumerationen, och utgångna prenumerationer, läskvitton och borttagna kort-ID:n raderas fysiskt.
* **Att förlikas (Två värden varma & tydlig gräns):** Förenar anonym realtidsavisering och väckarklockepåminnelser med 0 % personregister och 0 nya SDK-paket. Utanför denna biljett ligger `public/sw.js`, UI-komponenter och webbläsarens `PushManager`-anrop.

## Destruktiva Handlingssteg
* Inga befintliga filer eller tester raderas.
* Befintliga `contracts/inviteSchema.ts`, `contracts/relayAndAuthSchema.ts` och `services/firebaseInviteRelay.ts` förblir orörda.
* Befintlig `src/features/motesbryggan_invite/index.ts` uppdateras uteslutande via apply_patch med två nya exportrader.

## Kontrakt & Modulspecifikation (100 % webbläsarren ESM-TypeScript, 0 nya npm-paket)

### 1. `src/features/motesbryggan_invite/contracts/vapidPushSchema.ts` (strikt under 250 rader)
* Återanvänd `GoteborgAreaSchema`, `InviteCard`, `InviteEventEmitter` och `INVITE_PURPOSE_LABELS` från `./inviteSchema`.
* Exportera konstanter: `DEFAULT_PUSH_SUBSCRIPTION_TTL_MS = 5_184_000_000` (60 dygn), `MIN_REMINDER_INTERVAL_MINUTES = 5`, `MAX_REMINDER_INTERVAL_MINUTES = 120`, `PUSH_NOTIFICATION_REASONS = ['ny_inbjudan', 'tid_eller_plats_andrad', 'sallskap_hittat', 'paminnelse'] as const`.
* Exportera strikta Zod-scheman (med z.infer-typer som SSOT): `VapidKeysSchema` (`p256dh` min 16 tecken, `auth` min 8 tecken), `ReminderOptInSchema` (`enabled` default false, `intervalMinutes` heltal 5–120 default 15), `AnonymousPushSubscriptionInputSchema`, `AnonymousPushSubscriptionSchema` (`endpoint` måste börja med `https://`, `expiresAtMs > createdAtMs`, `selectedAreas` ur 13 `GoteborgAreaSchema` default tom lista, `includeCitywidePhoneMeetings` default true, `watchedInviteIds` default tom lista, `reminderOptIn`), `PushPreferencePatchSchema`, `PushReadReceiptSchema` (`receiptKey`, `notificationId`, `inviteId`, `subscriptionId`, `acknowledgedAtMs`, `expiresAtMs > acknowledgedAtMs`), `PushNotificationPayloadSchema` (`notificationId`, `inviteId`, `reason`, `tag`, `title`, `body`, `actions`, `requiresFreshAlert`).
* Exportera `urlBase64ToUint8Array` (100 % ren JS/TS utan Node-moduler eller Buffer; stödjer URL-säkra tecken `-` och `_` samt avsaknad av `=`-padding; kastar fel vid tom sträng, blanksteg, ogiltig längd eller otillåtna tecken), `isPushSubscriptionExpired` och `buildPushNotificationPayload` (när `reminderAttempt >= 1` sätts `tag` till `${notificationId}-r${reminderAttempt}` och `requiresFreshAlert: true` samt åtgärdsknappar för `dismiss` och `snooze`).

### 2. `src/features/motesbryggan_invite/services/vapidPushRelay.ts` (strikt under 250 rader)
* Exportera portgränssnittet `PushSubscriptionStore` med asynkrona metoder `getAllSubscriptions`, `putSubscription`, `removeSubscription`, `getAllReceipts`, `putReceipt` och `removeReceipt`.
* Exportera `createInMemoryPushSubscriptionStore` för snabba RAM-tester utan nätverk eller webbläsarmiljö.
* Exportera `createFirebaseRestPushSubscriptionStore` (med `{ databaseUrl, fetchFn?, authToken? }`) som avvisar icke-HTTPS-adresser och skickar GET/PUT/DELETE mot `${base}/push_subscriptions...json` och `${base}/push_receipts...json` via injicerad fetch och valfri Bearer-header.
* Exportera `createVapidPushRelayService` (med `{ store, eventBus? }`) som returnerar:
  * `registerSubscription` (validerar strikt, sätter 60-dagars TTL som standard, sparar och emitterar `motesbryggan.push.subscribed` utan nycklar/persondata).
  * `updateSubscriptionPreferences` (uppdaterar områden, telefonträffar, `watchedInviteIds` och `reminderOptIn` separat utan att ta bort grundprenumerationen; avvisar saknad/utgången prenumeration; emitterar `motesbryggan.push.preferences_updated`).
  * `unregisterSubscription` (raderar prenumeration och dess läskvitton fysiskt; emitterar `motesbryggan.push.unsubscribed`).
  * `matchSubscribersForInvite` (matchar aktiva prenumerationer: vid `ny_inbjudan` via `watchedInviteIds`, matchande område eller `meetingMode === 'telefon_5_min'` + `includeCitywidePhoneMeetings`; vid `tid_eller_plats_andrad` och `sallskap_hittat` via `watchedInviteIds`).
  * `recordReadReceipt` (sparar anonymt läskvitto med nyckel `${notificationId}__${subscriptionId}` och emitterar `motesbryggan.push.receipt_recorded`).
  * `findDueReminders` (returnerar uppföljningsutskick med färsk unik `tag` och `requiresFreshAlert: true` enbart för aktiva matchande prenumeranter som har `reminderOptIn.enabled === true`, saknar läskvitto för `notificationId`, före `invite.expiresAtMs`, när `nowMs >= initialSentAtMs + attempt * intervalMinutes * 60_000`).
  * `purgeExpiredPushState` (raderar utgångna prenumerationer och läskvitton fysiskt samt rensar borttagna `inviteId` ur aktiva prenumeranters `watchedInviteIds`; emitterar `motesbryggan.push.purged` vid rensning).

### 3. `src/features/motesbryggan_invite/index.ts` (strikt under 25 rader)
* Re-exportera `./contracts/vapidPushSchema` och `./services/vapidPushRelay`.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test (ren minneslogik utan WebSocket, utan webbläsar-window, utan syntetiska spioner och med ren ESM-import; alla avslag verifieras med generisk felkontroll utan hårdkodade engelska eller svenska feltexter) bevisar att:
1. Oberoende RFC 4648 Base64URL-facit för `urlBase64ToUint8Array(base64Url)`: indata `'SGVsbG8'` ger exakt `[72, 101, 108, 108, 111]`, indata `'-_-_'` ger exakt `[251, 255, 191]`, och indata `'AQ'` ger exakt `[1]`; tom sträng `''`, blanksteg `'   '`, ogiltig längd `'A'` och ogiltiga tecken `'!!!'` kastar fel.
2. Zon 1-kontrakt i `contracts/vapidPushSchema.ts` (under 250 rader): strikt validering accepterar giltig `https://`-prenumeration med områden ur de 13 Göteborgsområdena (`'Kortedala Norra'`, `'Hisingen'`), sätter standardvärden `includeCitywidePhoneMeetings: true`, `watchedInviteIds: []`, `reminderOptIn: { enabled: false, intervalMinutes: 15 }` och 60-dagars TTL `5_184_000_000` ms, samt avvisar `http://`-endpoint, intervall utanför 5–120 min och personkopplade eller okända fält som `name`, `phone`, `email`, `userId` eller `streetAddress`.
3. Matchning & separat påminnelsekontroll via `createInMemoryPushSubscriptionStore()` och `createVapidPushRelayService(options)`: en prenumerant med `selectedAreas: ['Kortedala Norra']` och `includeCitywidePhoneMeetings: true` matchar `ny_inbjudan` i `'Hisingen'` med `meetingMode: 'telefon_5_min'`, men inte en `pa_plats`-inbjudan i `'Hisingen'` utan bevakning; vid `tid_eller_plats_andrad` och `sallskap_hittat` matchas enbart prenumeranter med kortets ID i `watchedInviteIds`; `updateSubscriptionPreferences` kan slå på eller av påminnelser och ändra intervall utan att ta bort grundprenumerationen.
4. Väckarklocke-/snooze-flöde och anonyma läskvitton: `buildPushNotificationPayload(params)` med `reminderAttempt: 1` skapar ny unik `tag` (`notif-1-r1`, skild från ursprungsnotisens `tag` `notif-1`), `requiresFreshAlert: true` och åtgärdsknappar (`dismiss`, `snooze`); `findDueReminders` returnerar påminnelse först när `nowMs >= initialSentAtMs + attempt * intervalMinutes * 60_000` för prenumerant med `reminderOptIn.enabled: true` utan läskvitto, och returnerar 0 utskick så snart `recordReadReceipt` registrerats eller aktivitetens `expiresAtMs` passerats.
5. Fysisk självradering & HTTPS-validerad Firebase REST-port: `purgeExpiredPushState` raderar fysiskt utgångna prenumerationer (`expiresAtMs <= nowMs`), raderar utgångna eller kortborttagna läskvitton, rensar borttagna kort-ID:n ur kvarvarande prenumeranters `watchedInviteIds` och emitterar `motesbryggan.push.purged` på injicerad `eventBus`; `unregisterSubscription` raderar både prenumeration och dess läskvitton; `createFirebaseRestPushSubscriptionStore(options)` avvisar `[http://insecure.example.com](http://insecure.example.com)` och skickar GET, PUT och DELETE mot `[https://example-relay.firebaseio.com](https://example-relay.firebaseio.com)` via injicerad minnes-fetch.
6. Samtliga nya moduler exporteras via `src/features/motesbryggan_invite/index.ts`, båda nya filer håller sig under 250 rader utan Node-moduler eller nya npm-beroenden, och både befintliga domäntester och `pnpm verify` passerar med exit 0.

## Misstagsäkring
* Ren webbläsarkompatibel TypeScript i hela `src/features/motesbryggan_invite/`: inga Node-importer och ingen global Buffer.
* Rör aldrig `public/`, `scripts/` eller befintliga testfiler; nya tester hör hemma i domänens egen testsvit vid konsolidering.
