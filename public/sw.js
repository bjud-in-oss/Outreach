self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = { title: 'Mötesbryggan', body: 'Ny uppdatering finns', path: '/motesbryggan.html' };
  if (event.data) {
    try {
      const parsed = event.data.json();
      if (typeof parsed === 'object' && parsed !== null) {
        data = { ...data, ...parsed };
      }
    } catch (err) {
      console.warn('Failed to parse push payload, using defaults', err);
      data.body = 'Meddelande mottaget';
    }
  }

  const notificationOptions = {
    body: data.body,
    icon: '/icon.svg',
    data: { url: data.path || '/motesbryggan.html' }
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Mötesbryggan', notificationOptions)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data?.url;
  let targetUrl = '/motesbryggan.html';

  if (typeof rawUrl === 'string') {
    if (rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
      targetUrl = rawUrl;
    } else if (rawUrl.startsWith('#')) {
      targetUrl = '/motesbryggan.html' + rawUrl;
    }
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url && new URL(client.url).origin === self.location.origin && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});