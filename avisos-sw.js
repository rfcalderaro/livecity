// Notificações do LiveCity no navegador: mostra o aviso que chega e, ao tocar, abre o assunto. Não guarda nem intercepta páginas
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const APPLE = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent);
const janelas = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(c => c.url.startsWith(self.registration.scope));
self.addEventListener('push', e => e.waitUntil((async () => {
  let m = {}; try { m = e.data.json() } catch { } const n = m.notification || {}, d = m.data || {}, sos = d.tipo == 'sos';
  // Com o LiveCity aberto na frente, a própria tela já mostra a novidade. A Apple exige mostrar sempre
  if (!sos && d.tipo != 'teste' && !APPLE && (await janelas()).some(c => c.focused)) return;
  const h = new Date(Date.now() - 108e5).getUTCHours(), quieto = (h >= 22 || h < 7) && ['pedido', 'casa', 'drop', 'perto', 'membro', 'status', 'mural'].includes(d.tipo);
  await self.registration.showNotification(n.title || 'LiveCity', { body: n.body || '', icon: 'icone-192.png', tag: (d.tipo || 'aviso') + (d.de || ''), renotify: !quieto, silent: quieto, requireInteraction: sos, data: { tipo: d.tipo, de: d.de } });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close(); const d = e.notification.data || {};
  e.waitUntil((async () => {
    const c = (await janelas())[0]; if (c) { c.postMessage({ toque: d }); return c.focus().catch(() => { }) }
    return self.clients.openWindow('./' + (d.tipo ? `#aviso=${d.tipo}.${d.de}` : ''));
  })());
});
