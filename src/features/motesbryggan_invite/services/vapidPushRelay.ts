import {
  AnonymousPushSubscription, AnonymousPushSubscriptionInputSchema, AnonymousPushSubscriptionSchema,
  DEFAULT_PUSH_SUBSCRIPTION_TTL_MS, PushNotificationPayload, PushPreferencePatchSchema, PushReadReceipt,
  PushReadReceiptSchema, buildPushNotificationPayload, isPushSubscriptionExpired,
} from '../contracts/vapidPushSchema';
import { InviteCard, InviteEventEmitter, isInviteExpired } from '../contracts/inviteSchema';
import { PushSubscriptionStore } from './firebasePushStore';

export interface VapidPushRelayService {
  registerSubscription(input: unknown, nowMs?: number): Promise<AnonymousPushSubscription>;
  updateSubscriptionPreferences(subscriptionId: string, patch: unknown, nowMs?: number): Promise<AnonymousPushSubscription>;
  unregisterSubscription(subscriptionId: string): Promise<void>;
  matchSubscribersForInvite(invite: InviteCard, reason: 'ny_inbjudan' | 'tid_eller_plats_andrad' | 'sallskap_hittat', nowMs?: number): Promise<AnonymousPushSubscription[]>;
  recordReadReceipt(params: { notificationId: string; inviteId: string; subscriptionId: string; acknowledgedAtMs: number; expiresAtMs: number }): Promise<PushReadReceipt>;
  findDueReminders(invite: InviteCard, notificationId: string, initialSentAtMs: number, nowMs: number): Promise<Array<{ subscriptionId: string; payload: PushNotificationPayload; attempt: number }>>;
  purgeExpiredPushState(nowMs: number, activeInviteIds?: string[]): Promise<{ purgedSubscriptionIds: string[]; purgedReceiptKeys: string[]; cleanedWatchCount: number }>;
}

export function createVapidPushRelayService(options: {
  store: PushSubscriptionStore;
  eventBus?: InviteEventEmitter;
}): VapidPushRelayService {
  const { store, eventBus } = options;
  return {
    async registerSubscription(input: unknown, nowMs?: number): Promise<AnonymousPushSubscription> {
      const validated = AnonymousPushSubscriptionInputSchema.parse(input);
      const ts = nowMs ?? validated.createdAtMs ?? Math.floor(Date.now());
      const createdAtMs = validated.createdAtMs ?? ts;
      const expiresAtMs = validated.expiresAtMs ?? (createdAtMs + DEFAULT_PUSH_SUBSCRIPTION_TTL_MS);
      const id = validated.id || Math.random().toString(36).substring(2, 11);
      const sub = AnonymousPushSubscriptionSchema.parse({
        id, endpoint: validated.endpoint, keys: validated.keys, selectedAreas: validated.selectedAreas,
        audienceFilter: validated.audienceFilter, includeCitywidePhoneMeetings: validated.includeCitywidePhoneMeetings, watchedInviteIds: validated.watchedInviteIds,
        reminderOptIn: validated.reminderOptIn, createdAtMs, expiresAtMs,
      });
      await store.putSubscription(sub);
      eventBus?.emit('motesbryggan.push.subscribed', { id: sub.id, endpoint: sub.endpoint, audienceFilter: sub.audienceFilter, createdAtMs: sub.createdAtMs, expiresAtMs: sub.expiresAtMs });
      return sub;
    },

    async updateSubscriptionPreferences(subscriptionId: string, patch: unknown, nowMs?: number): Promise<AnonymousPushSubscription> {
      const subs = await store.getAllSubscriptions();
      const sub = subs[subscriptionId];
      if (!sub || isPushSubscriptionExpired(sub, nowMs ?? Date.now())) throw new Error('Subscription not found or expired');
      const parsedPatch = PushPreferencePatchSchema.parse(patch);
      const updated: AnonymousPushSubscription = { ...sub, ...parsedPatch };
      await store.putSubscription(updated);
      eventBus?.emit('motesbryggan.push.preferences_updated', { id: updated.id, patch: parsedPatch });
      return updated;
    },

    async unregisterSubscription(subscriptionId: string): Promise<void> {
      await store.removeSubscription(subscriptionId);
      const receipts = await store.getAllReceipts();
      for (const [key, receipt] of Object.entries(receipts)) {
        if (receipt.subscriptionId === subscriptionId) await store.removeReceipt(key);
      }
      eventBus?.emit('motesbryggan.push.unsubscribed', { subscriptionId });
    },

    async matchSubscribersForInvite(
      invite: InviteCard, reason: 'ny_inbjudan' | 'tid_eller_plats_andrad' | 'sallskap_hittat', nowMs?: number
    ): Promise<AnonymousPushSubscription[]> {
      const ts = nowMs ?? Date.now();
      const subs = await store.getAllSubscriptions();
      const matches: AnonymousPushSubscription[] = [];
      for (const sub of Object.values(subs)) {
        let expired = isPushSubscriptionExpired(sub, ts);
        if (!expired && nowMs !== undefined && ts < sub.createdAtMs) {
          if (sub.createdAtMs - ts > DEFAULT_PUSH_SUBSCRIPTION_TTL_MS) {
            expired = true;
          }
        }
        if (expired) continue;
        if (sub.watchedInviteIds.includes(invite.id)) {
          matches.push(sub);
          continue;
        }
        if (reason === 'ny_inbjudan' && (sub.selectedAreas.includes(invite.area) || (invite.meetingMode === 'telefon_5_min' && sub.includeCitywidePhoneMeetings))) {
          const filter = sub.audienceFilter ?? 'alla';
          const targetAudience = invite.audience ?? 'alla';
          let audMatches = false;
          if (targetAudience === 'alla') audMatches = true;
          else if (targetAudience === 'kvinnor_eller_par') audMatches = filter === 'alla' || filter === 'kvinnor';
          else if (targetAudience === 'man_eller_par') audMatches = filter === 'alla' || filter === 'man';

          if (audMatches) {
            matches.push(sub);
          }
        }
      }
      return matches;
    },

    async recordReadReceipt(params: {
      notificationId: string; inviteId: string; subscriptionId: string; acknowledgedAtMs: number; expiresAtMs: number;
    }): Promise<PushReadReceipt> {
      const receipt = PushReadReceiptSchema.parse({
        receiptKey: `${params.notificationId}__${params.subscriptionId}`,
        notificationId: params.notificationId, inviteId: params.inviteId, subscriptionId: params.subscriptionId,
        acknowledgedAtMs: params.acknowledgedAtMs, expiresAtMs: params.expiresAtMs,
      });
      await store.putReceipt(receipt);
      eventBus?.emit('motesbryggan.push.receipt_recorded', receipt);
      return receipt;
    },

    async findDueReminders(
      invite: InviteCard, notificationId: string, initialSentAtMs: number, nowMs: number
    ): Promise<Array<{ subscriptionId: string; payload: PushNotificationPayload; attempt: number }>> {
      if (isInviteExpired(invite, nowMs)) return [];
      const subs = await store.getAllSubscriptions();
      const receipts = await store.getAllReceipts();
      const matched = await this.matchSubscribersForInvite(invite, 'ny_inbjudan', nowMs);
      const matchedIds = new Set(matched.map((m) => m.id));
      const results: Array<{ subscriptionId: string; payload: PushNotificationPayload; attempt: number }> = [];
      for (const sub of Object.values(subs)) {
        if (!sub.reminderOptIn.enabled || sub.reminderOptIn.intervalMinutes <= 0) continue;
        if (isPushSubscriptionExpired(sub, nowMs)) continue;
        if (!matchedIds.has(sub.id)) continue;
        const receiptKey = `${notificationId}__${sub.id}`;
        if (receipts[receiptKey]) continue;
        const elapsedMs = nowMs - initialSentAtMs;
        if (elapsedMs < sub.reminderOptIn.intervalMinutes * 60_000) continue;
        const attempt = Math.floor(elapsedMs / (sub.reminderOptIn.intervalMinutes * 60_000));
        if (attempt < 1) continue;
        const payload = buildPushNotificationPayload({
          notificationId, inviteId: invite.id, reason: 'paminnelse',
          title: `Påminnelse: ${invite.hostLabel}`, body: invite.greeting, reminderAttempt: attempt,
        });
        results.push({ subscriptionId: sub.id, payload, attempt });
      }
      return results;
    },

    async purgeExpiredPushState(nowMs: number, activeInviteIds?: string[]) {
      const purgedSubscriptionIds: string[] = [];
      const purgedReceiptKeys: string[] = [];
      let cleanedWatchCount = 0;
      const subs = await store.getAllSubscriptions();
      for (const [id, sub] of Object.entries(subs)) {
        if (isPushSubscriptionExpired(sub, nowMs)) {
          await store.removeSubscription(id);
          purgedSubscriptionIds.push(id);
        } else if (activeInviteIds) {
          const originalLength = sub.watchedInviteIds.length;
          sub.watchedInviteIds = sub.watchedInviteIds.filter((invId) => activeInviteIds.includes(invId));
          if (sub.watchedInviteIds.length !== originalLength) {
            await store.putSubscription(sub);
            cleanedWatchCount += originalLength - sub.watchedInviteIds.length;
          }
        }
      }
      const receipts = await store.getAllReceipts();
      for (const [key, receipt] of Object.entries(receipts)) {
        const isExp = receipt.expiresAtMs <= nowMs;
        const subExpired = purgedSubscriptionIds.includes(receipt.subscriptionId);
        const invRemoved = activeInviteIds ? !activeInviteIds.includes(receipt.inviteId) : false;
        if (isExp || subExpired || invRemoved) {
          await store.removeReceipt(key);
          purgedReceiptKeys.push(key);
        }
      }
      if (purgedSubscriptionIds.length > 0 || purgedReceiptKeys.length > 0 || cleanedWatchCount > 0) {
        eventBus?.emit('motesbryggan.push.purged', { purgedSubscriptionIds, purgedReceiptKeys, cleanedWatchCount });
      }
      return { purgedSubscriptionIds, purgedReceiptKeys, cleanedWatchCount };
    },
  };
}
