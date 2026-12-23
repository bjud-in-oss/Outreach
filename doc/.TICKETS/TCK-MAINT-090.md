# TCK-MAINT-090: Multi-page Vite-bygge, motesbryggan.html och lättvikts-PWA-skal
**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-089` måste vara `VERIFIED`.
**Målfiler:** `vite.config.ts`, `motesbryggan.html`, `src/motesbryggan-shell.ts`, `src/motesbryggan-main.tsx`

## Intention & Nytta
Kopplar ihop färdiga vyer i `motesbryggan_invite` till en körbar, Zon 1-ren webbapp på `/motesbryggan.html` utan att röra `index.html`, `src/App.tsx` eller `src/features/`.

## Kontrakt (Del 1: Vite & HTML)
1. `vite.config.ts`: lägg till `build.rollupOptions.input` med `main` (`./index.html`) och `motesbryggan` (`./motesbryggan.html`); behåll `plugins`, `resolve`, `server` och Vitest 5 `test.projects` orörda.
2. `motesbryggan.html`: `<html lang="sv">`, viewport, `<title>Mötesbryggan</title>`, `/manifest.webmanifest`, `/icon.svg`, `/motesbryggan.css`, `theme-color` `#7c5c3e`, `apple-mobile-web-app-capable`, `<div id="root"></div>`, `<script type="module" src="/src/motesbryggan-main.tsx"></script>`.

## Kontrakt (Del 2: src/motesbryggan-shell.ts — max 250 rader, inga tomma catch)
Importera enbart från `./features/motesbryggan_invite`. Följ EXAKT dessa signaturer:
3. `parseMotesbrygganHash(hash?)`: `#board` (default), `#invite/<id>` och `#host`.
4. `loadAreaFilterPreference()` / `saveAreaFilterPreference(pref)`: validerar `localStorage` med `AreaFilterPreferenceSchema.safeParse`; fallback är `AreaFilterPreferenceSchema.parse({ selectedAreas: [] })`.
5. `loadStoredHostSession(nowMs)` -> `{ session: HostUnlockSession | null; sharedDevice: boolean }`: läser först `sessionStorage` (`sharedDevice: true`), annars `localStorage` (`sharedDevice: false`), validerar med `HostUnlockSessionSchema.safeParse` + `isHostUnlockSessionValid(s, nowMs)`.
6. `saveStoredHostSession(session, nowMs, sharedDevice)`: anropar `resolveHostSessionPersistence(session, nowMs, sharedDevice)`. Om `shouldPersistLocally`: spara i `localStorage` + rensa `sessionStorage`. Annars om `isUnlocked`: spara i `sessionStorage` + rensa `localStorage`. Vid utloggning (`null`/ogiltig): rensa båda.
7. `canonizeSwedishPhone(phone)`: tar bort mellanslag/bindestreck och gör 10-siffrigt `0XXXXXXXXX` till `+46XXXXXXXXX`.
8. `createMotesbrygganRuntime(nowMs, onDemoOtp)`:
   - `allowedPhones = ['+46701234567']` (utökas vid behov via kommaseparerad `import.meta.env.VITE_ALLOWED_MISSIONARY_PHONES`).
   - Om `import.meta.env.VITE_FIREBASE_RELAY_URL` börjar med `https://`, använd `createFirebaseRestInviteRelayStore({ databaseUrl })`; annars `createInMemoryInviteRelayStore(seedCards)` med 3 färska kort skapade via `createInviteCard` (`hostPhone: '+46701234567'`, `consentNoThirdPartyOrStreetAddress: true`, `area` ur `GOTEBORG_AREAS`, bl.a. `telefon_5_min`).
   - Bygg `relayService = createInviteRelayService({ store, allowedPhones })` (har `listActiveInvites(nowMs)`, `publishInvite`, `updateInviteSchedule`, `markCompanyFoundAndRemove`).
   - Bygg `otpAuth = createInMemoryOtpAuthenticator({ allowedPhones, sendSmsCode: (_p, code) => onDemoOtp(code) })` (anropas med `requestOtp(phone, code6, nowMs)` och `verifyOtp(phone, code, sessionId, nowMs)` -> returnerar `HostUnlockSession`).
9. `triggerIcsDownload(payload: IcsDownloadPayload)`: `new Blob([payload.content], { type: payload.mimeType })`, `<a download={payload.filename}>`, klicka och `URL.revokeObjectURL`. Plus `registerMotesbrygganSw()` (loggar fel med `console.warn`).

## Kontrakt (Del 3: src/motesbryggan-main.tsx — max 125 rader)
10. Importera `./index.css`. Läs `read_file` på `OpenInviteBoard.tsx`, `InviteDetailView.tsx`, `ExpiredInviteLockView.tsx` och `HostWorkspaceView.tsx` före skrivning om något prop-namn är oklart. Exakta props:
   - `OpenInviteBoard`: `invites`, `baseNowMs`, `preference`, `onChangePreference`, `pushSupport`, `isPushSubscribed`, `onSubscribePush`, `onUnsubscribePush`, `onSelectInvite`.
   - `InviteDetailView`: `invite`, `baseNowMs`, `language`, `highContrast`, `pushSupport`, `isPushWatchActive`, `onTogglePushWatch`, `onBackToBoard`, `onDownloadIcs={triggerIcsDownload}`. Rendera alltid knappen *"← Tillbaka till anslagstavlan"* ovanför aktiv `InviteDetailView`; om `#invite/<id>` saknas i `invites`, rendera `ExpiredInviteLockView` (`reason="utgangen_tid"`).
   - `HostWorkspaceView`: `session`, `invites`, `baseNowMs`, `sharedDevice`, `buildShareUrl`, `relayService`, `onInvitesChanged`, `language`, `highContrast`, `onToggleSharedDevice`, `onRequestOtp`, `onVerifyOtp`, `onLogout`.
   - Uppdatera `nowMs = Date.now()` synkront vid OTP-inloggning och laddning av `relayService.listActiveInvites(n)` så `nowMs >= session.unlockedAtMs`. Visa `lastDemoOtp` (och demo-nummer `+46701234567`) i en diskret rad i demoläge.

## Destruktiva Handlingssteg
Rör aldrig `src/App.tsx`, `index.html` eller filer under `src/features/`.
