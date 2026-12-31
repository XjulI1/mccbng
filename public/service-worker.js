// L'application n'a pas d'usage hors ligne et n'enregistre plus de service worker. Ce fichier remplace celui des anciennes
// versions sur les appareils qui l'ont encore : il efface ses caches, se désinscrit, puis recharge les pages ouvertes.
// À conserver tant que des appareils peuvent avoir l'ancienne version.
self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key)
    await self.registration.unregister()
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url)
  })())
})
