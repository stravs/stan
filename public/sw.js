// Keeps the last loaded Today page for places without signal. No offline editing.
const CACHE = 'today-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== location.origin) return;
	const isToday = request.mode === 'navigate' && url.pathname === '/' && url.search === '';

	// Built files have a hash in their name, so a cached copy never goes stale.
	if (url.pathname.startsWith('/_astro/')) {
		event.respondWith(caches.match(request).then((hit) => hit ?? fetchAndStore(request)));
	} else if (request.mode === 'navigate') {
		event.respondWith(
			(isToday ? fetchAndStore(request) : fetch(request)).catch(async () => (await caches.match('/')) ?? new Response('No connection.', { status: 503 })),
		);
	}
});

async function fetchAndStore(request) {
	const response = await fetch(request);
	// A redirect means the session ended, so the login page must not replace the saved copy.
	if (response.ok && !response.redirected && response.type === 'basic') {
		const cache = await caches.open(CACHE);
		await cache.put(request, response.clone());
	}
	return response;
}
