// Só entrega os avisos no aparelho. De propósito não guarda páginas nem respostas: o portal continua sempre na versão
// que está no ar, e nada da pessoa fica salvo aqui.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

function destino(url) {
  try {
    const u = new URL(typeof url === 'string' ? url : '/', self.location.origin);
    if (u.origin === self.location.origin) return u.href;
  } catch { /* endereço inválido: abre o início */ }
  return self.location.origin + '/';
}

self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = (event.data && event.data.json()) || {};
  } catch { /* sem conteúdo legível: mostra o texto padrão (o navegador exige mostrar algo) */ }
  event.waitUntil(self.registration.showNotification(d.titulo || 'Portal Tech V&D', {
    body: d.corpo || 'Há um aviso novo para você.',
    icon: '/icons/icon-192.png',
    tag: d.tag || undefined,
    lang: 'pt-BR',
    data: { url: destino(d.url) },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = destino(event.notification.data && event.notification.data.url);
  event.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Só reaproveita a janela que já está na tela certa: trocar a página de outra perderia o que a pessoa está fazendo.
    const igual = abertas.find((c) => c.url === url);
    if (igual) return igual.focus();
    return self.clients.openWindow(url);
  })());
});
