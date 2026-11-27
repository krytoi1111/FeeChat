self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = notification.data || {};
  const action = event.action || '';
  notification.close();

  const target = data.type === 'call' && data.conversationId
    ? `/#/chat/${encodeURIComponent(data.conversationId)}?callAction=${encodeURIComponent(action || 'open')}`
    : data.url || '/#/messages';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const current = clients.find((client) => 'focus' in client);
      if (current) {
        current.navigate(target);
        return current.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  const payload = event.data.json();
  event.waitUntil(
    self.registration.showNotification(payload.title || 'FeeChat', {
      body: payload.body || '',
      icon: payload.icon || '/favicon.ico',
      data: payload.data || {},
      actions: payload.actions || [],
      tag: payload.tag,
      renotify: true,
    }),
  );
});