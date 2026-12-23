# TCK-MAINT-090: Multi-page Vite-bygge, motesbryggan.html och lättvikts-PWA-skal
**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-089` måste vara `VERIFIED`.
**Målfiler:** `vite.config.ts`, `motesbryggan.html`, `src/motesbryggan-shell.ts`, `src/motesbryggan-main.tsx`

## Intention & Nytta
Kopplar ihop färdiga vyer i `motesbryggan_invite` till en körbar, Zon 1-ren webbapp på `/motesbryggan.html` med lokalt demoläge och valfri Firebase REST-drift, medan `index.html` och `src/App.tsx` lämnas helt orörda.

## Kontrakt (Del 1: Vite & HTML)
1. `vite.config.ts`: lägg till `build.rollupOptions.input` med `main` (`index.html`) och `motesbryggan` (`motesbryggan.html`); behåll `plugins`, `resolve`, `server` och Vitest 5 `test.projects` exakt intakta.
2. `motesbryggan.html`: `<html lang="sv">`, viewport, `<title>Mötesbryggan</title>`, manifest `/manifest.webmanifest`, ikon `/icon.svg`, stylesheet `/motesbryggan.css`, `theme-color` `#7c5c3e`, `apple-mobile-web-app-capable`, `<div id="root"></div>` och `<script type="module" src="/src/motesbryggan-main.tsx"></script>`.

## Kontrakt (Del 2: src/motesbryggan-shell.ts — max 250 rader)
3. Importera enbart från `./features/motesbryggan_invite` (publik barrel). Inkludera:
   - `#`-ruttning (`parseMotesbrygganHash`): `#board` (default), `#invite/<id>` och `#host`.
   - Anonym lokal `AreaFilterPreference` i `localStorage` validerad med `AreaFilterPreferenceSchema` (0 % deltagar-/medlemsdata).
   - Arrangörssession validerad med `HostUnlockSessionSchema` och styrd av `resolveHostSessionPersistence`: `localStorage` (60 dagar) när `sharedDevice === false`, annars `sessionStorage` + omedelbar radering ur `localStorage`.
   - Kanonisera svenska 10-siffriga `0...`-nummer till `+46...` före `requestOtp`/`verifyOtp` så ägarskap i `HostWorkspaceView` och `firebaseInviteRelay` alltid matchar.
   - Automatisk driftkoppling: Firebase REST (`createFirebaseRestInviteRelayStore` + `createFirebaseRestPushSubscriptionStore`) om `import.meta.env.VITE_FIREBASE_RELAY_URL` börjar med `https://`, annars in-memory demoläge med 3 färska Göteborgskort (`+46701234567`, bl.a. `telefon_5_min`) och `createInMemoryOtpAuthenticator` med synlig demo-SMS-kod.
   - `triggerIcsDownload(payload)` via `Blob` + `URL.createObjectURL`, samt säker `/sw.js`-registrering utan tyst `catch`.

## Kontrakt (Del 3: src/motesbryggan-main.tsx — max 125 rader)
4. Importerar `./index.css` och komponerar `OpenInviteBoard`, `InviteDetailView`, `ExpiredInviteLockView` och `HostWorkspaceView` med 100 % exakta prop-kontrakt:
   - Håll `nowMs` i state och uppdatera alltid till `Date.now()` vid OTP-inloggning, publicering, ändring och borttagning så `nowMs >= session.unlockedAtMs` alltid gäller.
   - Synkrona `onRequestOtp(phone)` och `onVerifyOtp(phone, code)` som kastar tydligt svenskt `Error` vid fel (visas av `HostUnlockPanel`). Visa senast utskickad demo-OTP-kod i en diskret rad i demoläge.
   - Vid `#invite/<id>`: rendera alltid en *"← Tillbaka till anslagstavlan"*-knapp ovanför aktiv `InviteDetailView` (koppla `onDownloadIcs={triggerIcsDownload}`), och rendera `ExpiredInviteLockView` (`reason="utgangen_tid"`) om kortet inte finns kvar i listan.
   - Koppla `buildShareUrl={(inv) => \`${window.location.origin}${window.location.pathname}#invite/${inv.id}\`}` och skicka `pushSupport = evaluatePlatformPushSupport(readBrowserPushEnvironment())`.

## Destruktiva Handlingssteg
Rör aldrig `src/App.tsx`, `index.html` eller filer under `src/features/`.
