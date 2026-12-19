import {
  InviteCard, InviteCardSchema, InviteEventEmitter, createInviteCard,
  computeInviteExpiresAt, isInviteExpired, InviteCardCreateInput,
} from '../contracts/inviteSchema';
import { normalizePhoneUriNumber } from '../utils/inviteLinksAndIcs';
import {
  InviteScheduleUpdateSchema, isAllowedMissionaryPhone, isHostUnlockSessionValid,
} from '../contracts/relayAndAuthSchema';

export interface InviteRelayStore {
  getAll(): Promise<Record<string, InviteCard>>;
  put(card: InviteCard): Promise<void>;
  remove(inviteId: string): Promise<void>;
}

export function createInMemoryInviteRelayStore(initial: InviteCard[] = []): InviteRelayStore {
  const store = new Map<string, InviteCard>();
  for (const card of initial) {
    store.set(card.id, InviteCardSchema.parse(card));
  }
  return {
    async getAll(): Promise<Record<string, InviteCard>> {
      const obj: Record<string, InviteCard> = {};
      for (const [key, val] of store.entries()) { obj[key] = { ...val }; }
      return obj;
    },
    async put(card: InviteCard): Promise<void> {
      store.set(card.id, InviteCardSchema.parse(card));
    },
    async remove(inviteId: string): Promise<void> {
      store.delete(inviteId);
    },
  };
}

export interface FirebaseRestOptions {
  databaseUrl: string;
  fetchFn?: typeof fetch;
  authToken?: string;
}

export function createFirebaseRestInviteRelayStore(options: FirebaseRestOptions): InviteRelayStore {
  if (!options.databaseUrl.startsWith('https://')) {
    throw new Error('Database URL must start with https://');
  }
  const base = options.databaseUrl.replace(/\/$/, '');
  const actualFetch = options.fetchFn ?? globalThis.fetch;
  async function getHeaders(): Promise<HeadersInit> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.authToken) { headers['Authorization'] = `Bearer ${options.authToken}`; }
    return headers;
  }
  return {
    async getAll(): Promise<Record<string, InviteCard>> {
      const res = await actualFetch(`${base}/invites.json`, { headers: await getHeaders() });
      if (!res.ok) throw new Error(`Failed to fetch invites from Firebase: ${res.status} ${res.statusText}`);
      const text = await res.text();
      if (!text || text.trim() === 'null') return {};
      const raw = JSON.parse(text);
      if (typeof raw !== 'object' || raw === null) return {};
      const result: Record<string, InviteCard> = {};
      for (const [key, value] of Object.entries(raw)) {
        if (value !== null && typeof value === 'object') {
          result[key] = InviteCardSchema.parse(value);
        }
      }
      return result;
    },
    async put(card: InviteCard): Promise<void> {
      const validated = InviteCardSchema.parse(card);
      const res = await actualFetch(`${base}/invites/${encodeURIComponent(validated.id)}.json`, {
        method: 'PUT',
        headers: await getHeaders(),
        body: JSON.stringify(validated),
      });
      if (!res.ok) throw new Error(`Failed to put invite ${validated.id} to Firebase: ${res.status} ${res.statusText}`);
    },
    async remove(inviteId: string): Promise<void> {
      const res = await actualFetch(`${base}/invites/${encodeURIComponent(inviteId)}.json`, {
        method: 'DELETE',
        headers: await getHeaders(),
      });
      if (!res.ok) throw new Error(`Failed to delete invite ${inviteId} from Firebase: ${res.status} ${res.statusText}`);
    },
  };
}

export interface InviteRelayServiceOptions {
  store: InviteRelayStore;
  allowedPhones: string[];
  eventBus?: InviteEventEmitter;
}

export function createInviteRelayService(options: InviteRelayServiceOptions) {
  const { store, allowedPhones, eventBus } = options;
  function validateSessionAndPhone(session: unknown, nowMs: number): string {
    const sess = session as { hostPhone: unknown };
    if (!sess || typeof sess !== 'object' || !('hostPhone' in sess)) {
      throw new Error('Active and valid host unlock session is required');
    }
    const hostPhoneStr = String(sess.hostPhone);
    const normalizedHostPhone = normalizePhoneUriNumber(hostPhoneStr);
    if (!isHostUnlockSessionValid(session, nowMs, normalizedHostPhone)) {
      throw new Error('Active and valid host unlock session is required');
    }
    if (!isAllowedMissionaryPhone(normalizedHostPhone, allowedPhones)) {
      throw new Error('Missionary phone is not authorized');
    }
    return normalizedHostPhone;
  }

  return {
    async publishInvite(input: InviteCardCreateInput, session: unknown, nowMs: number): Promise<InviteCard> {
      const authorizedPhone = validateSessionAndPhone(session, nowMs);
      if (input.startsAtMs < nowMs) throw new Error('Cannot publish an invite starting in the past');
      const card = createInviteCard(input, { eventBus });
      card.hostPhone = authorizedPhone;
      await store.put(card);
      if (eventBus) eventBus.emit('motesbryggan.relay.published', { card });
      return card;
    },
    async listActiveInvites(nowMs: number): Promise<InviteCard[]> {
      const allMap = await store.getAll();
      const allCards = Object.values(allMap);
      const purgedIds: string[] = [];
      for (const card of allCards) {
        if (isInviteExpired(card, nowMs)) {
          purgedIds.push(card.id);
        }
      }
      for (const id of purgedIds) {
        await store.remove(id);
      }
      if (purgedIds.length > 0 && eventBus) {
        eventBus.emit('motesbryggan.relay.purged', { purgedIds });
      }
      const remaining = allCards.filter((c) => !purgedIds.includes(c.id));
      remaining.sort((a, b) => a.startsAtMs - b.startsAtMs);
      return remaining;
    },
    async updateInviteSchedule(inviteId: string, update: unknown, session: unknown, nowMs: number): Promise<InviteCard> {
      const authorizedPhone = validateSessionAndPhone(session, nowMs);
      const parsedUpdate = InviteScheduleUpdateSchema.parse(update);
      if (parsedUpdate.startsAtMs < nowMs) throw new Error('Cannot update schedule to start in the past');
      const allMap = await store.getAll();
      const target = allMap[inviteId];
      if (!target) throw new Error(`Invite ${inviteId} not found`);
      if (normalizePhoneUriNumber(target.hostPhone) !== authorizedPhone) {
        throw new Error('Unauthorized attempt to modify another missionary invitation');
      }
      const newExpiresAt = computeInviteExpiresAt(parsedUpdate.startsAtMs, parsedUpdate.expiresAtMs);
      const updatedCardData: InviteCard = {
        ...target,
        startsAtMs: parsedUpdate.startsAtMs,
        expiresAtMs: newExpiresAt,
        generalSpot: parsedUpdate.generalSpot !== undefined ? String(parsedUpdate.generalSpot) : target.generalSpot,
        greeting: parsedUpdate.greeting ?? target.greeting,
      };
      const finalCard = InviteCardSchema.parse(updatedCardData);
      await store.put(finalCard);
      if (eventBus) eventBus.emit('motesbryggan.relay.updated', { id: inviteId, updatedCard: finalCard });
      return finalCard;
    },
    async markCompanyFoundAndRemove(inviteId: string, session: unknown, nowMs: number): Promise<{ removedId: string }> {
      const authorizedPhone = validateSessionAndPhone(session, nowMs);
      const allMap = await store.getAll();
      const target = allMap[inviteId];
      if (!target) throw new Error(`Invite ${inviteId} not found`);
      if (normalizePhoneUriNumber(target.hostPhone) !== authorizedPhone) {
        throw new Error('Unauthorized attempt to remove another missionary invitation');
      }
      await store.remove(inviteId);
      if (eventBus) eventBus.emit('motesbryggan.relay.removed', { id: inviteId, reason: 'sallskap_hittat' });
      return { removedId: inviteId };
    },
  };
}
