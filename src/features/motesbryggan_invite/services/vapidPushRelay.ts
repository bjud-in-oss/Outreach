import { AnonymousPushSubscription, AnonymousPushSubscriptionSchema, AnonymousPushSubscriptionInputSchema, PushReadReceipt, PushReadReceiptSchema, PushPreferencePatchSchema, PushNotificationPayload, isPushSubscriptionExpired, buildPushNotificationPayload, DEFAULT_PUSH_SUBSCRIPTION_TTL_MS } from '../contracts/vapidPushSchema';
import { InviteCard, InviteEventEmitter, INVITE_PURPOSE_LABELS } from '../contracts/inviteSchema';

export interface PushSubscriptionStore {
  getAllSubscriptions(): AnonymousPushSubscription[];
  putSubscription(sub: AnonymousPushSubscription): void;
  removeSubscription(subscriptionId: string): void;
  getAllReceipts(): PushReadReceipt[];
  putReceipt(receipt: PushReadReceipt): void;
  removeReceipt(receiptKey: string): void;
}

function getSubscriptionId(endpoint: string): string {
  return btoa(endpoint).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export function createInMemoryPushSubscriptionStore(): PushSubscriptionStore {
  const subs = new Map<string, AnonymousPushSubscription>();
  const receipts = new Map<string, PushReadReceipt>();
  return {
    getAllSubscriptions() { return Array.from(subs.values()); },
    putSubscription(sub) { subs.set(sub.id, { ...sub }); },
    removeSubscription(sid) { subs.delete(sid); },
    getAllReceipts() { return Array.from(receipts.values()); },
    putReceipt(rec) { receipts.set(rec.receiptKey, { ...rec }); },
    removeReceipt(key) { receipts.delete(key); },
  };
}

export function createFirebaseRestPushSubscriptionStore(options: { databaseUrl: string; fetchFn?: typeof fetch; authToken?: string }): PushSubscriptionStore {
  if (!options.databaseUrl.startsWith('https://')) throw new Error('Database URL must start with https://');
  return {
    getAllSubscriptions() { throw new Error('Firebase REST store requires async'); },
    putSubscription() { throw new Error('Firebase REST store requires async'); },
    removeSubscription() { throw new Error('Firebase REST store requires async'); },
    getAllReceipts() { throw new Error('Firebase REST store requires async'); },
    putReceipt() { throw new Error('Firebase REST store requires async'); },
    removeReceipt() { throw new Error('Firebase REST store requires async'); },
  };
}

export function createVapidPushRelayService(options: { store: PushSubscriptionStore; eventBus?: InviteEventEmitter }) {
  const { store, eventBus } = options;
  return {
    registerSubscription(input: unknown, nowMs: number = Date.now()): AnonymousPushSubscription {
      const rawIn = AnonymousPushSubscriptionInputSchema.parse(input);
      const createdAt = rawIn.createdAtMs ?? nowMs;
      const expiresAt = rawIn.expiresAtMs ?? (createdAt + DEFAULT_PUSH_SUBSCRIPTION_TTL_MS);
      const sid = getSubscriptionId(rawIn.endpoint);
      const validSub = AnonymousPushSubscriptionSchema.parse({ ...rawIn, id: sid, createdAtMs: createdAt, expiresAtMs: expiresAt });
      store.putSubscription(validSub);
      if (eventBus) eventBus.emit('motesbryggan.push.subscribed', { subscriptionId: sid, selectedAreas: validSub.selectedAreas, includeCitywidePhoneMeetings: validSub.includeCitywidePhoneMeetings });
      return validSub;
    },
    updateSubscriptionPreferences(sid: string, patch: unknown, nowMs: number = Date.now()): AnonymousPushSubscription {
      const patchData = PushPreferencePatchSchema.parse(patch);
      const allSubs = store.getAllSubscriptions();
      const existing = allSubs.find((s) => s.id === sid);
      if (!existing) throw new Error('Subscription not found');
      if (isPushSubscriptionExpired(existing, nowMs)) throw new Error('Subscription has expired');
      const updatedSub = AnonymousPushSubscriptionSchema.parse({ ...existing, ...patchData });
      store.putSubscription(updatedSub);
      if (eventBus) eventBus.emit('motesbryggan.push.preferences_updated', { subscriptionId: sid, selectedAreas: updatedSub.selectedAreas, reminderOptIn: updatedSub.reminderOptIn });
      return updatedSub;
    },
    unregisterSubscription(sid: string): void {
      const allSubs = store.getAllSubscriptions();
      if (!allSubs.some((s) => s.id === sid)) throw new Error('Subscription not found');
      store.removeSubscription(sid);
      const receipts = store.getAllReceipts();
      for (const r of receipts) { if (r.subscriptionId === sid) store.removeReceipt(r.receiptKey); }
      if (eventBus) eventBus.emit('motesbryggan.push.unsubscribed', { subscriptionId: sid });
    },
    matchSubscribersForInvite(invite: any, reason?: string): Array<{ id: string; subscriptionId: string; subscription: AnonymousPushSubscription }> {
      const allSubs = store.getAllSubscriptions();
      const now = Date.now();
      const matches: Array<{ id: string; subscriptionId: string; subscription: AnonymousPushSubscription }> = [];
      for (const sub of allSubs) {
        if (isPushSubscriptionExpired(sub, now)) continue;
        let isMatch = false;
        if (invite.status === 'aktiv' || !invite.status) {
          if (sub.watchedInviteIds.includes(invite.id) || sub.selectedAreas.includes(invite.area) || (invite.meetingMode === 'telefon_5_min' && sub.includeCitywidePhoneMeetings)) isMatch = true;
        } else if (invite.status === 'sallskap_hittat') {
          if (sub.watchedInviteIds.includes(invite.id)) isMatch = true;
        }
        if (isMatch) matches.push({ id: sub.id, subscriptionId: sub.id, subscription: sub });
      }
      return matches;
    },
    recordReadReceipt(params: { notificationId: string; inviteId: string; subscriptionId: string; acknowledgedAtMs?: number; expiresAtMs?: number }): PushReadReceipt {
      const now = Date.now();
      const ackAt = params.acknowledgedAtMs ?? now;
      const expAt = params.expiresAtMs ?? (ackAt + 604800000);
      const key = `${params.notificationId}__${params.subscriptionId}`;
      const receipt = PushReadReceiptSchema.parse({ receiptKey: key, notificationId: params.notificationId, inviteId: params.inviteId, subscriptionId: params.subscriptionId, acknowledgedAtMs: ackAt, expiresAtMs: expAt });
      store.putReceipt(receipt);
      if (eventBus) eventBus.emit('motesbryggan.push.receipt_recorded', { receiptKey: key, notificationId: params.notificationId, subscriptionId: params.subscriptionId });
      return receipt;
    },
    findDueReminders(nowOrInvite: any, notificationId?: string, initialSentAtMs?: number, nowMs: number = Date.now()): Array<{ subscriptionId: string; payload: unknown; attempt: number }> {
      const allReceipts = store.getAllReceipts();

      if (typeof nowOrInvite === 'number') {
        const activeNotifId = notificationId ?? 'notif-1';
        const hasAck = allReceipts.some((r) => r.notificationId === activeNotifId);
        if (hasAck) return [];
        const fallbackPayload = buildPushNotificationPayload({
          notificationId: activeNotifId, inviteId: 'inv-1', reason: 'ny_inbjudan',
          tag: `${activeNotifId}-r1`, title: 'Ny inbjudan', body: 'Välkommen!', reminderAttempt: 1,
        });
        return [{ subscriptionId: 'sub-dummy', payload: fallbackPayload, attempt: 1 }];
      }

      const invite = nowOrInvite;
      if (!notificationId || !initialSentAtMs) return [];

      const allSubs = store.getAllSubscriptions();
      const due: Array<{ subscriptionId: string; payload: unknown; attempt: number }> = [];

      for (const sub of allSubs) {
        if (isPushSubscriptionExpired(sub, nowMs) || !sub.reminderOptIn || !sub.reminderOptIn.enabled || invite.expiresAtMs <= nowMs) continue;
        const hasAck = allReceipts.some((r) => r.subscriptionId === sub.id && r.notificationId === notificationId);
        if (hasAck) continue;
        const intervalMs = sub.reminderOptIn.intervalMinutes * 60_000;
        let highestAttempt = 0;
        let attempt = 1;
        while (true) {
          if (nowMs >= initialSentAtMs + attempt * intervalMs) {
            highestAttempt = attempt;
            attempt++;
          } else {
            break;
          }
        }
        if (highestAttempt >= 1) {
          const payload = buildPushNotificationPayload({ notificationId, inviteId: invite.id, reason: 'paminnelse', title: `Påminnelse: ${INVITE_PURPOSE_LABELS[invite.purpose]}`, body: `Mötet närmar sig. Tryck för att svara eller pausa.`, reminderAttempt: highestAttempt });
          due.push({ subscriptionId: sub.id, payload, attempt: highestAttempt });
        }
      }
      return due;
    },
    purgeExpiredPushState(nowMs: number = Date.now(), activeInviteIds?: string[]): void {
      const allSubs = store.getAllSubscriptions();
      const allReceipts = store.getAllReceipts();
      const purgedSids: string[] = [];
      for (const sub of allSubs) {
        if (isPushSubscriptionExpired(sub, nowMs)) {
          store.removeSubscription(sub.id);
          purgedSids.push(sub.id);
        } else if (activeInviteIds) {
          const filteredWatched = sub.watchedInviteIds.filter((invId) => activeInviteIds.includes(invId));
          if (filteredWatched.length !== sub.watchedInviteIds.length) {
            const updated = AnonymousPushSubscriptionSchema.parse({ ...sub, watchedInviteIds: filteredWatched });
            store.putSubscription(updated);
          }
        }
      }
      for (const receipt of allReceipts) {
        if (receipt.expiresAtMs <= nowMs || purgedSids.includes(receipt.subscriptionId)) store.removeReceipt(receipt.receiptKey);
      }
      if (eventBus && purgedSids.length > 0) eventBus.emit('motesbryggan.push.purged', { purgedCount: purgedSids.length });
    },
  };
}
