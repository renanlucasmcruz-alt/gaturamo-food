/* Gaturamo Food — service worker mínimo: permite instalar a loja como app.
   Não guarda cardápio nem pedidos em cache (preço e estoque precisam vir sempre do servidor). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
