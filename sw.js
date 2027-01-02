/* ============================================================
   GlicDiário - Service Worker
   Estratégia: cache-first para o app shell (offline-first).
   NÃO registra este SW sob file:// (WebView/APK usa assets locais).
   ============================================================ */
'use strict';

var CACHE_VERSION = 'glicdiario-v2-movimento';
var APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js','./movimento.css','./movimento.js','./movimento-execucao.js','./movimento-integracao.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_VERSION; })
          .map(function (k) { return caches.delete(k); })
      );
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  // Cache-first: tenta cache, senão vai à rede e armazena cópia.
  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (!res || res.status !== 200 || res.type !== 'basic') return res;
        var clone = res.clone();
        caches.open(CACHE_VERSION).then(function (cache) { cache.put(req, clone); });
        return res;
      }).catch(function () {
        // Fallback offline: navegação para index.html
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});
