// Fire for Effect service worker: keeps the game available so the installed app always opens,
// even offline. Network first, so deploys show up immediately.
const CACHE = 'fire-for-effect-v84';
const SHELL = ['./', 'game.js', 'audio.js', 'sfx/fire-1.mp3', 'sfx/fire-2.mp3', 'sfx/fire-3.mp3', 'sfx/fire-4.mp3', 'sfx/fire-5.mp3', 'sfx/thunder-1.mp3', 'sfx/thunder-2.mp3', 'sfx/thunder-far-1.mp3', 'sfx/thunder-far-2.mp3', 'sfx/round-end.mp3',
  'sfx/rain.mp3', 'sfx/storm-rain.mp3', 'art/cheese/granny-0.png', 'art/cheese/granny-1.png', 'art/cheese/granny-2.png', 'art/cheese/granny-3.png', 'art/cheese/clock-0.png', 'art/cheese/clock-1.png', 'art/cheese/clock-2.png', 'art/cheese/clock-3.png', 'art/cheese/clock-4.png', 'art/cheese/clock-5.png', 'art/cheese/clock-6.png', 'art/cheese/clock-7.png', 'sfx/tick-1.mp3', 'sfx/tick-2.mp3', 'sfx/snore-1.mp3', 'sfx/snore-2.mp3', 'sfx/snore-3.mp3', 'sfx/snore-4.mp3', 'sfx/squeak-1.mp3', 'sfx/squeak-2.mp3', 'sfx/squeak-3.mp3', 'sfx/jungle-day.mp3', 'sfx/jungle-night.mp3', 'sfx/mountain.mp3', 'sfx/eagle-1.mp3', 'sfx/eagle-2.mp3', 'sfx/eagle-3.mp3', 'sfx/station.mp3', 'sfx/beach.mp3', 'sfx/gull-1.mp3', 'sfx/gull-2.mp3', 'sfx/gull-3.mp3', 'sfx/gull-4.mp3', 'sfx/gull-5.mp3', 'sfx/cicada-1.mp3', 'sfx/cicada-2.mp3', 'sfx/cicada-3.mp3', 'sfx/cicada-4.mp3', 'art/jello/parts/beer.png', 'art/jello/parts/butter-dish.png', 'art/jello/parts/cake-slice.png', 'art/jello/parts/can-blue.png', 'art/jello/parts/can-green.png', 'art/jello/parts/can-red.png', 'art/jello/parts/cheese-wedge.png', 'art/jello/parts/cola.png', 'art/jello/parts/eggs.png', 'art/jello/parts/fruit-bowl.png', 'art/jello/parts/glow.png', 'art/jello/parts/jam-purple.png', 'art/jello/parts/jam-red.png', 'art/jello/parts/juice-jug.png', 'art/jello/parts/ketchup.png', 'art/jello/parts/lamp.png', 'art/jello/parts/leftovers.png', 'art/jello/parts/lettuce.png', 'art/jello/parts/mayo-jar.png', 'art/jello/parts/milk.png', 'art/jello/parts/mustard.png', 'art/jello/parts/oj-carton.png', 'art/jello/parts/pickles.png', 'art/jello/parts/pineapple.png', 'art/jello/parts/rail.png', 'art/jello/parts/shelf.png', 'art/jello/parts/soda-bottle-small.png', 'art/jello/parts/wall.png', 'art/jello/parts/watermelon.png', 'art/jello/parts/wine-bottle.png', 'art/jello/parts/yoghurts.png', 'art/yard/parts/ant-0.png', 'art/yard/parts/ant-1.png', 'art/yard/parts/ant-2.png', 'art/yard/parts/ant-3.png', 'art/yard/parts/ant-4.png', 'art/yard/parts/ant-5.png', 'art/yard/parts/ant-6.png', 'art/yard/parts/ant-7.png', 'art/yard/parts/ball.png', 'art/yard/parts/bee-0.png', 'art/yard/parts/bee-1.png', 'art/yard/parts/buttercup.png', 'art/yard/parts/butterfly-0.png', 'art/yard/parts/butterfly-1.png', 'art/yard/parts/butterfly-2.png', 'art/yard/parts/butterfly-3.png', 'art/yard/parts/clover.png', 'art/yard/parts/daisy.png', 'art/yard/parts/dandelion-clock.png', 'art/yard/parts/dandelion-yellow.png', 'art/yard/parts/fence.png', 'art/yard/parts/flowerpot.png', 'art/yard/parts/gnome.png', 'art/yard/parts/grass-far-1.png', 'art/yard/parts/grass-far-2.png', 'art/yard/parts/grass-far-3.png', 'art/yard/parts/grass-far-4.png', 'art/yard/parts/grass-near-1.png', 'art/yard/parts/grass-near-2.png', 'art/yard/parts/grass-near-3.png', 'art/yard/parts/grass-near-4.png', 'art/yard/parts/grass-near-5.png', 'art/yard/parts/grass-tuft-1.png', 'art/yard/parts/grass-tuft-2.png', 'art/yard/parts/grass-tuft-3.png', 'art/yard/parts/ladybird-0.png', 'art/yard/parts/ladybird-1.png', 'art/yard/parts/mushroom.png', 'art/yard/parts/seed.png', 'art/yard/parts/snail.png', 'art/yard/parts/tulip-red.png', 'art/yard/parts/watering-can.png', 'sfx/fridge.mp3', 'sfx/grass-day.mp3', 'sfx/grass-night.mp3', 'sfx/theme.mp3', 'sfx/shop.mp3', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  '/assets/fonts/fonts.css', '/assets/fonts/vt323-400-latin.woff2', '/assets/fonts/pressstart2p-400-latin.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fire-for-effect-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./') : Response.error())))
  );
});
