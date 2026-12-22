# TCK-076B: Plattformskoll för Web Push och lokal iOS-installationsguide

**Domän:** `motesbryggan_invite`
**Typ:** Feature (Zon 1: Kyrkozon standard — 0 % deltagar- eller medlemsdata)
**Förutsättning:** TCK-071 (samt slutförda del 075B1, del 075B2 och del 076A i samma domän)
**Målfiler:**
- `src/features/motesbryggan_invite/utils/platformPushSupport.ts` (ny fil, max 250 rader)
- `src/features/motesbryggan_invite/ui/IosPushGuide.tsx` (ny fil, strikt max 125 rader)
- `src/features/motesbryggan_invite/index.ts` (befintlig fil — re-exporter via apply_patch)

## Syfte och Scenariotriad
- **Att följa:** Besökaren får deterministisk detektering av Web Push-stöd (iOS 16.4+ hemskärmskrav, iPadOS, in-app-webbläsare, nekad behörighet och Android/desktop) samt en varm, tillgänglig guidekomponent som läser befintlig 5-språkig ordbok i `i18nDictionary`.
- **Att vända om:** Inga nätverksanrop, ingen lokal lagring av persondata och ingen duplicerad iOS-detektion (återanvänd `detectSmsPlatform` från `inviteLinksAndIcs`). Ogiltiga miljösnapshots med okända fält fallerar strikt i Zod.
- **Att förlikas:** Befintliga kontrakt, relätjänster, QR-moduler och ordböcker förblir orörda; endast nya re-exporter läggs till i domänens publikfil `index.ts`.

## Mekanisk Acceptans
1. **Zod-kontrakt som SSOT i `platformPushSupport`:** Exportera `PUSH_SUPPORT_STATUSES` (`'ready'`, `'needs_ios_home_screen'`, `'open_in_system_browser'`, `'permission_denied'`, `'unsupported'`) och `NOTIFICATION_PERMISSIONS` (`'default'`, `'granted'`, `'denied'`, `'unsupported'`), samt strikta Zod-scheman `PushSupportStatusSchema`, `NotificationPermissionStateSchema`, `PushEnvironmentSnapshotSchema`, `IosVersionSchema` och `PlatformPushSupportResultSchema` med härledda typer via `z.infer`.
2. **Versions- och webbläsardetektering:** Exportera `parseIosVersion` som ger `{ major: 16, minor: 4 }` för `CPU iPhone OS 16_4 like Mac OS X`, `{ major: 16, minor: 3 }` för `CPU OS 16_3_1 like Mac OS X`, och `null` för `Macintosh; Intel Mac OS X 10_15_7` samt Android. Exportera `detectInAppBrowser` som ger `true` för `FBAN`, `FBAV`, `FBIOS`, `FB_IAB`, `Instagram`, `Snapchat`, `BytedanceWebview`, `musical_ly`, `TikTok`, `Line/`, `LinkedInApp` och `; wv)`, samt `false` för vanlig Safari och Android Chrome.

3. **Statusutvärdering och säker miljöläsare:** Exportera `evaluatePlatformPushSupport` med indata `unknown` validerad mot `PushEnvironmentSnapshotSchema` och returtyp `PlatformPushSupportResult`. Regler i prioritetsordning:
   - In-app-webbläsare ger alltid `status: 'open_in_system_browser'` och `canSubscribeNow: false`.
   - iOS/iPadOS (via återanvänd `detectSmsPlatform`) med känd version under `16.4` ger `status: 'unsupported'` och `canSubscribeNow: false`.
   - iOS/iPadOS (16.4+ eller iPadOS skrivbords-UA med `maxTouchPoints` större än `1`) där `isStandalone` är `false` ger `status: 'needs_ios_home_screen'` och `canSubscribeNow: false`.
   - Saknad `hasServiceWorker`, `hasPushManager`, `hasNotificationApi` eller `notificationPermission: 'unsupported'` ger `status: 'unsupported'`.
   - `notificationPermission: 'denied'` ger `status: 'permission_denied'` och `canSubscribeNow: false`.
   - Övriga giltiga miljöer ger `status: 'ready'` och `canSubscribeNow: true`.
   - Exportera även `readBrowserPushEnvironment` med valfri miljöparameter `env` (standard `globalThis`) som säkert läser webbläsarmiljön och returnerar en giltig `PushEnvironmentSnapshot` utan att krascha när `window` eller `navigator` saknas (t.ex. vid anrop med tomt objekt `{}`).

4. **Kompakt UI-komponent i `IosPushGuide` (strikt max 125 rader):** Exportera `IosPushGuideProps` och React-komponenten `IosPushGuide` med props `support`, valfri `language` (standard `'sv'`), valfri `highContrast` (standard `false`) och valfri `onDismiss`.
   - Hämtar alla texter dynamiskt via `getInviteUiDictionary` för valt språk (inga hårdkodade texter).
   - Returnerar `null` när `support.status` är `'ready'`.
   - Renderar semantisk `<section role="region">` med `data-push-status` och `data-high-contrast`.
   - Vid `'needs_ios_home_screen'`: visar `iosGuideTitle`, `iosGuideIntro` och en numrerad `<ol>`-lista med alla 3 steg ur `iosGuideSteps`.
   - Vid `'open_in_system_browser'`: visar `receiveInvitations` och `iosGuideInAppBrowserHint`.
   - Vid `'permission_denied'`: visar `receiveInvitations` och `iosGuideDeniedHint`.
   - Vid `'unsupported'`: visar `receiveInvitations` och `pushNotSupported`.
   - När `onDismiss` skickas in renderas en `<button type="button">` med texten `iosGuideDismiss` som anropar `onDismiss` vid klick.

5. **Publik export och testverifiering:** Re-exportera `platformPushSupport` och `IosPushGuide` i `index.ts`. Testsviten använder uteslutande `@testing-library/react` (`render`, `screen`, `fireEvent`) och inbyggda Vitest-assertions (`getAttribute` med `toBe` samt `toBeTruthy`) — aldrig `@testing-library/user-event` eller `@testing-library/jest-dom`-matchers — och verifierar samtliga statusgrenar, strikt Zod-avslag vid okända fält som `email` skickat som `unknown`, språkbyte till `'vi'` (`Cài đặt trên iPhone / iPad`), högkontrastattribut samt klick på avfärdaknappen via `fireEvent.click` mot en lokal räknarvariabel utan `vi.fn` eller `vi.spyOn`.

## Defensiva antaganden (vad bevaras)
- All befintlig domänlogik, ordböcker, QR-generering, kalendergruppering och relätjänster i `motesbryggan_invite` lämnas helt orörda.
- Zon 1-garantin (0 % persondata, noll externa anrop) bevaras strikt.

## Destruktiva Handlingssteg (vad avgränsas/undviks)
- Rör inga andra filer i domänen utöver listade målfiler, och lägg aldrig till nya språknycklar eller lokala lagringsanrop i denna biljett.
- Använd enbart ESM-import, aldrig CommonJS require eller globala prototyppatchar.
