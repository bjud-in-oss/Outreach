# TCK-075A: 60-dagars SMS-upplåsning och tunn självraderande Firebase-relä för Mötesbryggan (Zon 1)

**Måldomän:** motesbryggan_invite (`src/features/motesbryggan_invite/`)
**Förutsättning:** `TCK-071` måste vara `VERIFIED`.
**Målfiler:** `src/features/motesbryggan_invite/contracts/relayAndAuthSchema.ts`, `src/features/motesbryggan_invite/services/firebaseInviteRelay.ts`

## Intention (Scenariotriaden — Zon 1 enligt ADR-035 & ADR-037)
- **Att följa:** En missionär med förhandsgodkänt tjänstenummer verifierar sitt nummer med en 6-siffrig engångskod, får en 60-dagars session och kan publicera ett aktivitetskort, uppdatera tid/plats och ta bort kortet via Sällskap hittat — ta bort lappen.
- **Att vända om:** Obehöriga nummer, felaktiga/utgångna koder, utgångna sessioner, försök att ändra annan arrangörs kort, osäkra `http://`-URL:er och okända fält avvisas med tydliga fel utan tysta catch-block.
- **Att förlikas:** Ren minnes- och fetch-logik utan nya npm-SDK:er och utan WebSocket eller window; varje fil hålls under 200 rader.

## Teknisk specifikation
1. Skapa `src/features/motesbryggan_invite/contracts/relayAndAuthSchema.ts` (Zod SSOT med z.infer; importera `normalizePhoneUriNumber` från `../utils/inviteLinksAndIcs`):
   - Konstanter: `HOST_UNLOCK_TTL_MS = 5_184_000_000` (60 dygn), `OTP_CHALLENGE_TTL_MS = 600_000` (10 min).
   - Strikta scheman: `OtpCodeSchema` (`/^\d{6}$/`), `HostUnlockSessionSchema` (`sessionId`, `hostPhone`, `unlockedAtMs`, `expiresAtMs` där `expiresAtMs > unlockedAtMs`), `InviteScheduleUpdateSchema` (`startsAtMs`, valfria `expiresAtMs`, `generalSpot` <= 80, `greeting` 1..240). Exportera typerna `HostUnlockSession` och `InviteScheduleUpdate`.
   - `isAllowedMissionaryPhone(phone, allowedPhones): boolean` — normaliserar via `normalizePhoneUriNumber` (fångar ogiltigt format explicit och returnerar `false`).
   - `createHostUnlockSession({ sessionId, hostPhone, allowedPhones, nowMs }): HostUnlockSession` (kastar Error vid otillåtet nummer; `expiresAtMs = nowMs + HOST_UNLOCK_TTL_MS`) och `isHostUnlockSessionValid(session, nowMs, expectedHostPhone?): boolean`.
   - `createInMemoryOtpAuthenticator({ allowedPhones, sendSmsCode? })` med `requestOtp(phone, codeToIssue, nowMs)` (kräver 6 siffror + tillåtet nummer) och `verifyOtp(phone, code, sessionId, nowMs)` (engångsbruk; raderar koden vid träff).

2. Skapa `src/features/motesbryggan_invite/services/firebaseInviteRelay.ts` (importera `InviteCard`, `InviteCardSchema`, `InviteEventEmitter`, `createInviteCard`, `computeInviteExpiresAt`, `isInviteExpired` från `../contracts/inviteSchema` och `normalizePhoneUriNumber` från `../utils/inviteLinksAndIcs`):
   - Typ `InviteRelayStore`: `getAll(): Promise<Record<string, InviteCard>>`, `put(card: InviteCard): Promise<void>`, `remove(inviteId: string): Promise<void>`.
   - `createInMemoryInviteRelayStore(initial?: InviteCard[]): InviteRelayStore`.
   - `createFirebaseRestInviteRelayStore({ databaseUrl, fetchFn?, authToken? }): InviteRelayStore` — kräver `https://` i `databaseUrl`; anropar `${base}/invites.json` (GET, ger `{}` vid `null`) och `${base}/invites/${encodeURIComponent(id)}.json` (PUT/DELETE); kastar Error om `!res.ok`; validerar poster med `InviteCardSchema`.
   - `createInviteRelayService({ store, allowedPhones, eventBus? })` med:
     * `publishInvite(input, session, nowMs)` (emitterar `'motesbryggan.relay.published'`),
     * `listActiveInvites(nowMs)` (raderar fysiskt utgångna kort via `store.remove`, emitterar `'motesbryggan.relay.purged'` med `{ purgedIds }` vid rensning, sorterar stigande på `startsAtMs`),
     * `updateInviteSchedule(inviteId, update, session, nowMs)` (kräver samma arrangör, använder `computeInviteExpiresAt`, emitterar `'motesbryggan.relay.updated'`),
     * `markCompanyFoundAndRemove(inviteId, session, nowMs)` (kräver samma arrangör, tar bort via `store.remove`, emitterar `'motesbryggan.relay.removed'` med `{ id: inviteId, reason: 'sallskap_hittat' }`).

## Destruktiva Handlingssteg
- Inga befintliga filer raderas.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test i minnet utan syntetiska spioner och utan WebSocket eller window (importera från `../features/motesbryggan_invite/contracts/relayAndAuthSchema` och `../features/motesbryggan_invite/services/firebaseInviteRelay`) anropar `isAllowedMissionaryPhone(`, `createInMemoryOtpAuthenticator(`, `isHostUnlockSessionValid(`, `createInMemoryInviteRelayStore(`, `createFirebaseRestInviteRelayStore(` och `createInviteRelayService(` och bevisar: (1) exakt 60-dagars TTL `5_184_000_000` ms, engångsförbrukning av 6-siffrig kod och avslag för `+46700000000` mot tillåtet `+46701234567`, (2) fysisk radering ur storen vid `listActiveInvites` 1 h (`3_600_000` ms) efter `startsAtMs = 1_766_150_400_000` (utgång `1_766_154_000_000`) samt vid `markCompanyFoundAndRemove` och avslag när annan missionär försöker ändra kortet, och (3) att `createFirebaseRestInviteRelayStore` avvisar `[http://insecure.example.com](http://insecure.example.com)` och skickar PUT/GET/DELETE mot `[https://example-relay.firebaseio.com](https://example-relay.firebaseio.com)` via injicerad minnes-fetch med händelser på en lokal `eventBus` med `emit`.

## Förtydliganden mot kända fällor
- `publishInvite`, `updateInviteSchedule` och `markCompanyFoundAndRemove` måste alltid anropa `isHostUnlockSessionValid` och `isAllowedMissionaryPhone` mot inskickat `nowMs` och `allowedPhones`, så att utgångna 60-dagarssessioner och obehöriga nummer avvisas.
- I `InviteScheduleUpdateSchema` är `greeting` valfri.
- `markCompanyFoundAndRemove` ska returnera objektet `{ removedId: inviteId }`.
- I testet verifieras behörighetsavslag med generell felkontroll utan hårdkodade engelska feltexter.
