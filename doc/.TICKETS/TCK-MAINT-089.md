# TCK-MAINT-089: Zon 1-ren lättvikts-PWA (manifest, ikon, basstil & Web Push sw.js)
**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-088` måste vara `VERIFIED`.
**Målfiler:** `public/manifest.webmanifest`, `public/icon.svg`, `public/motesbryggan.css`, `public/sw.js`

## Intention & Nytta
Ger Mötesbryggan installerbar PWA-identitet (Android + iPhone), läsbar pappersvarm basstil för anslagstavlan under Tailwind Preflight och anonym Web Push-mottagning i Zon 1.

## Kontrakt
1. `public/manifest.webmanifest`: giltig JSON med `name`/`short_name`: `"Mötesbryggan"`, `start_url: "/motesbryggan.html"`, `scope: "/"`, `display: "standalone"`, `lang: "sv"`, `background_color: "#faf7f2"`, `theme_color: "#7c5c3e"` och ikon `/icon.svg` (`image/svg+xml`, `sizes: "any"`).
2. `public/icon.svg`: lokal SVG-ikon i `#faf7f2` / `#7c5c3e`, utan externa resurser.
3. `public/motesbryggan.css`: ren basstil (max 120 rader) för oklassade semantiska element under `main[data-language]` och `section[data-push-status]` (pappersvarm bakgrund `#faf7f2`, tydliga kortramar på `article`, knappar med stoppning/ram och full `[data-high-contrast="true"]`-stil i svart/vitt/gult).
4. `public/sw.js` (max 120 rader ren JS): `install` (`skipWaiting`), `activate` (`clients.claim`), 0 cachning av aktivitets-/persondata. `push` använder default `path: "/motesbryggan.html"`, parsar JSON med try/catch-fallback (aldrig tomt catch) och visar notis med `icon: "/icon.svg"`. `notificationclick` validerar `rawUrl`: tillåt endast sträng som börjar med `"/"` (men inte `"//"`) eller `"#"` (prefixas då med `"/motesbryggan.html"`), annars tvingad fallback `"/motesbryggan.html"`, innan befintlig same-origin-flik fokuseras/navigeras eller `openWindow` anropas.

## Destruktiva Handlingssteg
Inga befintliga filer ändras eller raderas.
