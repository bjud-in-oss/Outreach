# TCK-MAINT-088: Vitlista Mötesbryggans PWA-skal i fas2ScopeGuard (Factory TDD)
**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-087` måste vara `VERIFIED`.
**Målfiler:** `scripts/lib/fas2ScopeGuard.js`, `scripts/__tests__/fas2ScopeGuard.test.ts`

## Intention & Nytta
Gör det möjligt att bygga Mötesbryggans lättvikts-PWA via `TCK-MAINT` utan att öppna `src/features/` eller `src/__tests__/`.

## Kontrakt
1. Utöka `allowedMaintPrefixes` i `scripts/lib/fas2ScopeGuard.js` med `'public/'`, `'motesbryggan.html'`, `'src/motesbryggan-main.tsx'` och `'src/motesbryggan-shell.ts'`.
2. Skärp kontrollen så poster som slutar på `/` matchas med `startsWith`, medan filnamn utan `/` kräver exakt likhet (`===`).
3. Lägg till Factory TDD-tester i `scripts/__tests__/fas2ScopeGuard.test.ts` som bevisar:
   - MAINT tillåter `public/sw.js`, `public/manifest.webmanifest`, `motesbryggan.html`, `src/motesbryggan-main.tsx` och `src/motesbryggan-shell.ts` när de står i `Målfiler`.
   - MAINT nekar olistad `public/okand.js`, prefixfusk (`public_evil/x.js`, `motesbryggan.html.bak`) samt `src/features/` och `src/__tests__/`.
   - Icke-MAINT nekar fortsatt `public/sw.js`, `motesbryggan.html` och `src/motesbryggan-main.tsx`.

## Destruktiva Handlingssteg
Ersätt den lösa `startsWith`-matchningen för enskilda filnamn i `allowedMaintPrefixes` med strikt katalog- vs exaktmatchning.
