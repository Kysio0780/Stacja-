'use strict';
// Service worker: podstawowe działanie offline.
// - Nawigacja (index.html) zawsze najpierw z sieci, kopia w cache jako zapas.
// - Pliki lokalne (JS, CSS, ikony) z cache, w tle odświeżane z sieci.
// - Żądania do Firebase/CDN/fontów przechodzą bez zmian (dane muszą być aktualne).

const CACHE = 'spapp-shell-v31';
const SHELL = ['./index.html', './manifest.json', './icon-192.png', './icon-512.png', './notification-icon-192.png'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => cache.addAll(SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((klucze) => Promise.all(klucze.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('push', (event) => {
    let payload = null;
    try { payload = event.data ? event.data.json() : null; } catch (e) { payload = null; }
    if (!payload || !payload.notification) return;
    const opcje = Object.assign({}, payload.notification, { data: payload.data || {} });
    event.waitUntil(self.registration.showNotification(payload.notification.title || 'Powiadomienie', opcje));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = event.notification.data && event.notification.data.target;
    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((lista) => {
            if (lista && lista.length) {
                const client = lista[0];
                client.focus();
                if (target) client.postMessage({ typ: 'spapp-nawigacja', target: target });
                return;
            }
            if (typeof self.clients.openWindow === 'function') return self.clients.openWindow('./index.html' + (target || ''));
        })
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    let url;
    try { url = new URL(req.url); } catch (e) { return; }
    if (url.origin !== self.location.origin) return;

    // Wejście do aplikacji: sieć, a gdy jej brak — ostatnia zapisana strona.
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((resp) => {
                    const kopia = resp.clone();
                    caches.open(CACHE).then((cache) => cache.put('./index.html', kopia));
                    return resp;
                })
                .catch(() => caches.match('./index.html'))
        );
        return;
    }

    event.respondWith(
        caches.match(req).then((hit) => {
            if (hit) {
                fetch(req)
                    .then((resp) => {
                        if (resp && resp.ok) caches.open(CACHE).then((cache) => cache.put(req, resp));
                    })
                    .catch(() => {});
                return hit;
            }
            return fetch(req).then((resp) => {
                if (resp && resp.ok) {
                    const kopia = resp.clone();
                    caches.open(CACHE).then((cache) => cache.put(req, kopia));
                }
                return resp;
            });
        })
    );
});
