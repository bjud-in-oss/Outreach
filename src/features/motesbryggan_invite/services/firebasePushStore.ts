import {
  AnonymousPushSubscription,
  PushReadReceipt,
} from '../contracts/vapidPushSchema';

export interface PushSubscriptionStore {
  getAllSubscriptions(): Promise<Record<string, AnonymousPushSubscription>>;
  putSubscription(sub: AnonymousPushSubscription): Promise<void>;
  removeSubscription(subscriptionId: string): Promise<void>;
  getAllReceipts(): Promise<Record<string, PushReadReceipt>>;
  putReceipt(receipt: PushReadReceipt): Promise<void>;
  removeReceipt(receiptKey: string): Promise<void>;
}

export function createInMemoryPushSubscriptionStore(): PushSubscriptionStore {
  const subscriptions = new Map<string, AnonymousPushSubscription>();
  const receipts = new Map<string, PushReadReceipt>();

  return {
    async getAllSubscriptions(): Promise<Record<string, AnonymousPushSubscription>> {
      return Object.fromEntries(subscriptions.entries());
    },
    async putSubscription(sub: AnonymousPushSubscription): Promise<void> {
      subscriptions.set(sub.id, sub);
    },
    async removeSubscription(subscriptionId: string): Promise<void> {
      subscriptions.delete(subscriptionId);
    },
    async getAllReceipts(): Promise<Record<string, PushReadReceipt>> {
      return Object.fromEntries(receipts.entries());
    },
    async putReceipt(receipt: PushReadReceipt): Promise<void> {
      receipts.set(receipt.receiptKey, receipt);
    },
    async removeReceipt(receiptKey: string): Promise<void> {
      receipts.delete(receiptKey);
    },
  };
}

export interface FirebaseRestStoreOptions {
  databaseUrl: string;
  fetchFn?: typeof globalThis.fetch;
  authToken?: string;
}

export function createFirebaseRestPushSubscriptionStore(
  options: FirebaseRestStoreOptions
): PushSubscriptionStore {
  const base = options.databaseUrl.trim();
  if (!base.startsWith('https://')) {
    throw new Error('databaseUrl must start with https://');
  }
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  const fetcher = options.fetchFn ?? globalThis.fetch;

  async function request<T>(endpoint: string, method: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (options.authToken) {
      headers['Authorization'] = `Bearer ${options.authToken}`;
    }
    const config: RequestInit = {
      method,
      headers,
    };
    if (body !== undefined) {
      config.body = JSON.stringify(body);
    }
    const response = await fetcher(`${cleanBase}${endpoint}.json`, config);
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Firebase REST error (${response.status}): ${errText}`);
    }
    if (response.status === 204) {
      return {} as T;
    }
    return response.json();
  }

  return {
    async getAllSubscriptions(): Promise<Record<string, AnonymousPushSubscription>> {
      const result = await request<Record<string, AnonymousPushSubscription> | null>('/push_subscriptions', 'GET');
      return result || {};
    },
    async putSubscription(sub: AnonymousPushSubscription): Promise<void> {
      await request<void>(`/push_subscriptions/${sub.id}`, 'PUT', sub);
    },
    async removeSubscription(subscriptionId: string): Promise<void> {
      await request<void>(`/push_subscriptions/${subscriptionId}`, 'DELETE');
    },
    async getAllReceipts(): Promise<Record<string, PushReadReceipt>> {
      const result = await request<Record<string, PushReadReceipt> | null>('/push_receipts', 'GET');
      return result || {};
    },
    async putReceipt(receipt: PushReadReceipt): Promise<void> {
      await request<void>(`/push_receipts/${receipt.receiptKey}`, 'PUT', receipt);
    },
    async removeReceipt(receiptKey: string): Promise<void> {
      await request<void>(`/push_receipts/${receiptKey}`, 'DELETE');
    },
  };
}
