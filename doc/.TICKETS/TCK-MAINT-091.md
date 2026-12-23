# TCK-MAINT-091: Stabil runtime-instans, telefonkanonisering och hashchange-städning i motesbryggan-main.tsx
**Måldomän:** scripts
**Förutsättning:** `TCK-MAINT-090` måste vara `VERIFIED`.
**Målfiler:** `src/motesbryggan-main.tsx`

## Intention & Nytta
Stoppar oändlig render-loop och förlorat in-memory-tillstånd i Mötesbryggans PWA-skal samt säkerställer att svenska `070...`-nummer matchar `+46...` i värdvyn.

## Kontrakt (max 125 rader)
1. Byt `const runtimeRef = useRef(() => createMotesbrygganRuntime(...))` + `runtimeRef.current()` mot `const [runtime] = useState(() => createMotesbrygganRuntime(Date.now(), (code) => setLastDemoOtp(code)))` och plocka `{ relayService, otpAuth }` från `runtime` så instansen skapas exakt en gång.
2. Importera `canonizeSwedishPhone` från `./motesbryggan-shell` och skicka `canonizeSwedishPhone(phone)` till både `otpAuth.requestOtp(...)` och `otpAuth.verifyOtp(...)`.
3. Lägg `registerMotesbrygganSw()` och `hashchange`-lyssnaren i en egen `useEffect(..., [])` som returnerar `() => window.removeEventListener('hashchange', onHashChange)`, och sätt `data-high-contrast={preference.highContrast ? 'true' : 'false'}`.
4. Ta bort oanvända importer (`useRef`, `AreaFilterPreference`).

## Destruktiva Handlingssteg
Ta bort `runtimeRef`-mönstret som anropade `createMotesbrygganRuntime` på varje render. Rör aldrig `src/App.tsx`, `index.html`, `src/motesbryggan-shell.ts` eller filer under `src/features/`.
