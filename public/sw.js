// XDV-06: lets Android install the companion as an app. Nothing is cached: chats and files always come live
// from the PC. When the PC cannot be reached, the app shows a short offline page instead of a browser error.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
const OFFLINE = '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ABUD offline</title></head>'
  + '<body style="background:#10090e;color:#f3e9ee;font:16px system-ui;padding:32px"><h1 style="color:#e0314f">ABUD tidak terjangkau</h1>'
  + '<p>PC harus menyala, ABUD terbuka dengan pairing HP aktif, dan HP satu Wi-Fi dengan PC.</p><button onclick="location.reload()">Coba lagi</button></body></html>';
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8' } })));
});
