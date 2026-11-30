// Fire for Effect service worker: keeps the game available so the installed app always opens,
// even offline. Network first, so deploys show up immediately.
const CACHE = 'fire-for-effect-v128';
const SHELL = ['./', 'game.js', 'audio.js', 'sfx/fire-1.mp3', 'sfx/fire-2.mp3', 'sfx/fire-3.mp3', 'sfx/fire-4.mp3', 'sfx/fire-5.mp3', 'sfx/thunder-1.mp3', 'sfx/thunder-2.mp3', 'sfx/thunder-far-1.mp3', 'sfx/thunder-far-2.mp3', 'sfx/round-end.mp3',
  'sfx/rain.mp3', 'sfx/storm-rain.mp3', 'art/grass/parts/bird-0.png', 'art/grass/parts/bird-1.png', 'art/grass/parts/bird-2.png', 'art/grass/parts/bird-3.png', 'art/grass/parts/landmark-church.png', 'art/grass/parts/landmark-farm.png', 'art/grass/parts/landmark-windmill-0.png', 'art/grass/parts/landmark-windmill-1.png', 'art/grass/parts/landmark-windmill-2.png', 'art/grass/parts/landmark-windmill-3.png', 'art/grass/pano/far.png', 'art/grass/pano/near.png', 'art/snow/parts/landmark-cabin-0.png', 'art/snow/parts/landmark-cabin-1.png', 'art/snow/parts/landmark-cabin-2.png', 'art/snow/parts/landmark-church-snow.png', 'art/snow/parts/landmark-igloo.png', 'art/snow/parts/snow-bird-0.png', 'art/snow/parts/snow-bird-1.png', 'art/snow/parts/snow-bird-2.png', 'art/snow/parts/snow-bird-3.png', 'art/snow/pano/far.png', 'art/snow/pano/near.png', 'art/jungle/parts/firefly.png', 'art/jungle/parts/landmark-temple.png', 'art/jungle/parts/parrot-0.png', 'art/jungle/parts/parrot-1.png', 'art/jungle/parts/parrot-2.png', 'art/jungle/parts/parrot-3.png', 'art/jungle/pano/far.png', 'art/jungle/pano/near.png', 'art/mountain/parts/eagle-0.png', 'art/mountain/parts/eagle-1.png', 'art/mountain/parts/eagle-2.png', 'art/mountain/parts/eagle-3.png', 'art/mountain/parts/landmark-chalet.png', 'art/mountain/parts/landmark-gondola.png', 'art/mountain/parts/landmark-summit-cross.png', 'art/mountain/pano/far.png', 'art/mountain/pano/near.png', 'art/beach/parts/gull-0.png', 'art/beach/parts/gull-1.png', 'art/beach/parts/gull-2.png', 'art/beach/parts/gull-3.png', 'art/beach/parts/landmark-huts.png', 'art/beach/parts/landmark-lighthouse-0.png', 'art/beach/parts/landmark-lighthouse-1.png', 'art/beach/parts/landmark-sailboat-0.png', 'art/beach/parts/landmark-sailboat-1.png', 'art/beach/pano/far.png', 'art/beach/pano/near.png', 'art/desert/parts/landmark-ranch.png', 'art/desert/parts/landmark-wagon.png', 'art/desert/parts/landmark-windpump-0.png', 'art/desert/parts/landmark-windpump-1.png', 'art/desert/parts/landmark-windpump-2.png', 'art/desert/parts/landmark-windpump-3.png', 'art/desert/parts/tumbleweed-0.png', 'art/desert/parts/tumbleweed-1.png', 'art/desert/parts/tumbleweed-2.png', 'art/desert/parts/tumbleweed-3.png', 'art/desert/parts/vulture-0.png', 'art/desert/parts/vulture-1.png', 'art/desert/parts/vulture-2.png', 'art/desert/parts/vulture-3.png', 'art/desert/pano/far.png', 'art/desert/pano/near.png', 'art/mars/parts/dust-devil-0.png', 'art/mars/parts/dust-devil-1.png', 'art/mars/parts/dust-devil-2.png', 'art/mars/parts/dust-devil-3.png', 'art/mars/parts/landmark-dish.png', 'art/mars/parts/landmark-outpost-0.png', 'art/mars/parts/landmark-outpost-1.png', 'art/mars/parts/landmark-rover.png', 'art/mars/parts/satellite.png', 'art/mars/pano/far.png', 'art/mars/pano/near.png', 'art/moon/parts/astronaut-0.png', 'art/moon/parts/astronaut-1.png', 'art/moon/parts/astronaut-2.png', 'art/moon/parts/astronaut-3.png', 'art/moon/parts/landmark-buggy.png', 'art/moon/parts/landmark-flag.png', 'art/moon/parts/landmark-lander.png', 'art/moon/parts/satellite-moon.png', 'art/moon/parts/comet-0.png',
 'art/moon/parts/comet-1.png',
 'art/moon/parts/comet-2.png',
 'art/moon/parts/comet-3.png', 'art/moon/pano/far.png', 'art/moon/pano/near.png', 'art/station/parts/astronaut-close-0.png', 'art/station/parts/astronaut-eva-0.png', 'art/station/parts/astronaut-eva-1.png', 'art/station/parts/cargo-drone-0.png', 'art/station/parts/cargo-drone-1.png', 'art/station/parts/comet-0.png',
 'art/station/parts/comet-1.png',
 'art/station/parts/comet-2.png',
 'art/station/parts/comet-3.png', 'art/station/parts/shuttle-fly.png', 'art/city/parts/blimp.png', 'art/city/parts/helicopter-0.png', 'art/city/parts/helicopter-1.png', 'art/city/parts/pigeon-0.png', 'art/city/parts/pigeon-1.png', 'art/city/parts/pigeon-2.png', 'art/city/parts/pigeon-3.png', 'art/city/parts/plane.png', 'art/ui/arrow-0.png', 'art/ui/arrow-1.png', 'art/ui/arrow-2.png', 'art/ui/fire-0.png', 'art/ui/fire-1.png', 'art/ui/fire-2.png', 'art/ui/fire-3.png', 'art/ui/fire-4.png', 'art/ui/fire-5.png', 'art/ui/kit-0.png', 'art/ui/kit-1.png', 'art/ui/minus-0.png', 'art/ui/minus-1.png', 'art/ui/minus-2.png', 'art/ui/plus-0.png', 'art/ui/plus-1.png', 'art/ui/plus-2.png', 'art/ui/weapon-frame.png', 'sfx/city.mp3', 'sfx/city-traffic.mp3', 'sfx/city-people.mp3', 'sfx/city-birds.mp3', 'sfx/horn-1.mp3', 'sfx/horn-2.mp3', 'sfx/horn-3.mp3', 'sfx/horn-4.mp3', 'sfx/horn-5.mp3', 'art/cheese/granny-0.png', 'art/cheese/granny-1.png', 'art/cheese/granny-2.png', 'art/cheese/granny-3.png', 'art/cheese/clock-0.png', 'art/cheese/clock-1.png', 'art/cheese/clock-2.png', 'art/cheese/clock-3.png', 'art/cheese/clock-4.png', 'art/cheese/clock-5.png', 'art/cheese/clock-6.png', 'art/cheese/clock-7.png', 'sfx/tick-1.mp3', 'sfx/tick-2.mp3', 'sfx/snore-1.mp3', 'sfx/snore-2.mp3', 'sfx/snore-3.mp3', 'sfx/snore-4.mp3', 'sfx/squeak-1.mp3', 'sfx/squeak-2.mp3', 'sfx/squeak-3.mp3', 'sfx/jungle-day.mp3', 'sfx/jungle-night.mp3', 'sfx/mountain.mp3', 'sfx/eagle-1.mp3', 'sfx/eagle-2.mp3', 'sfx/eagle-3.mp3', 'sfx/station.mp3', 'sfx/beach.mp3', 'sfx/gull-1.mp3', 'sfx/gull-2.mp3', 'sfx/gull-3.mp3', 'sfx/gull-4.mp3', 'sfx/gull-5.mp3', 'sfx/cicada-1.mp3', 'sfx/cicada-2.mp3', 'sfx/cicada-3.mp3', 'sfx/cicada-4.mp3', 'art/jello/parts/beer.png', 'art/jello/parts/butter-dish.png', 'art/jello/parts/cake-slice.png', 'art/jello/parts/can-blue.png', 'art/jello/parts/can-green.png', 'art/jello/parts/can-red.png', 'art/jello/parts/cheese-wedge.png', 'art/jello/parts/cola.png', 'art/jello/parts/eggs.png', 'art/jello/parts/fruit-bowl.png', 'art/jello/parts/glow.png', 'art/jello/parts/jam-purple.png', 'art/jello/parts/jam-red.png', 'art/jello/parts/juice-jug.png', 'art/jello/parts/ketchup.png', 'art/jello/parts/lamp.png', 'art/jello/parts/leftovers.png', 'art/jello/parts/lettuce.png', 'art/jello/parts/mayo-jar.png', 'art/jello/parts/milk.png', 'art/jello/parts/mustard.png', 'art/jello/parts/oj-carton.png', 'art/jello/parts/pickles.png', 'art/jello/parts/pineapple.png', 'art/jello/parts/rail.png', 'art/jello/parts/shelf.png', 'art/jello/parts/soda-bottle-small.png', 'art/jello/parts/wall.png', 'art/jello/parts/watermelon.png', 'art/jello/parts/wine-bottle.png', 'art/jello/parts/yoghurts.png', 'art/yard/parts/ant-0.png', 'art/yard/parts/ant-1.png', 'art/yard/parts/ant-2.png', 'art/yard/parts/ant-3.png', 'art/yard/parts/ant-4.png', 'art/yard/parts/ant-5.png', 'art/yard/parts/ant-6.png', 'art/yard/parts/ant-7.png', 'art/yard/parts/ball.png', 'art/yard/parts/bee-0.png', 'art/yard/parts/bee-1.png', 'art/yard/parts/buttercup.png', 'art/yard/parts/butterfly-0.png', 'art/yard/parts/butterfly-1.png', 'art/yard/parts/butterfly-2.png', 'art/yard/parts/butterfly-3.png', 'art/yard/parts/clover.png', 'art/yard/parts/daisy.png', 'art/yard/parts/dandelion-clock.png', 'art/yard/parts/dandelion-yellow.png', 'art/yard/parts/fence.png', 'art/yard/parts/flowerpot.png', 'art/yard/parts/gnome.png', 'art/yard/parts/grass-far-1.png', 'art/yard/parts/grass-far-2.png', 'art/yard/parts/grass-far-3.png', 'art/yard/parts/grass-far-4.png', 'art/yard/parts/grass-near-1.png', 'art/yard/parts/grass-near-2.png', 'art/yard/parts/grass-near-3.png', 'art/yard/parts/grass-near-4.png', 'art/yard/parts/grass-near-5.png', 'art/yard/parts/grass-tuft-1.png', 'art/yard/parts/grass-tuft-2.png', 'art/yard/parts/grass-tuft-3.png', 'art/yard/parts/ladybird-0.png', 'art/yard/parts/ladybird-1.png', 'art/yard/parts/mushroom.png', 'art/yard/parts/seed.png', 'art/yard/parts/snail.png', 'art/yard/parts/tulip-red.png', 'art/yard/parts/watering-can.png', 'sfx/boom-s-1.mp3', 'sfx/boom-s-2.mp3', 'sfx/boom-s-3.mp3', 'sfx/boom-m-1.mp3', 'sfx/boom-m-2.mp3', 'sfx/boom-m-3.mp3', 'sfx/boom-l-1.mp3', 'sfx/boom-l-2.mp3', 'sfx/boom-l-3.mp3', 'sfx/nuke-1.mp3', 'sfx/nuke-2.mp3', 'sfx/mg-1.mp3', 'sfx/mg-2.mp3', 'sfx/mg-3.mp3', 'sfx/mg-4.mp3', 'sfx/laser-1.mp3', 'sfx/laser-2.mp3', 'sfx/plasma-1.mp3', 'sfx/plasma-2.mp3', 'sfx/ion-1.mp3', 'sfx/ion-2.mp3', 'sfx/ioncharge-1.mp3', 'sfx/plane-1.mp3', 'sfx/plane-2.mp3', 'sfx/heli-1.mp3', 'sfx/fridge.mp3', 'sfx/grass-day.mp3', 'sfx/grass-night.mp3', 'sfx/theme.mp3', 'sfx/shop.mp3', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  '/assets/fonts/fonts.css', '/assets/fonts/vt323-400-latin.woff2', '/assets/fonts/pressstart2p-400-latin.woff2',
  'sfx/w-rocket-s-1.mp3',
  'sfx/w-rocket-s-2.mp3',
  'sfx/w-rocket-s-3.mp3',
  'sfx/w-shotgun-1.mp3',
  'sfx/w-shotgun-2.mp3',
  'sfx/w-shotgun-3.mp3',
  'sfx/w-flechette-1.mp3',
  'sfx/w-flechette-2.mp3',
  'sfx/w-blaster.mp3',
  'sfx/w-gnull-thwomp-boom.mp3',
  'sfx/w-geyser-soda-1.mp3',
  'sfx/w-geyser-soda-2.mp3',
  'sfx/w-geyser-soda-3.mp3',
  'sfx/w-disco-riff-1.mp3',
  'sfx/w-disco-riff-2.mp3',
  'art/fx/parts/cb-base-0.png',
  'art/fx/parts/cb-base-1.png',
  'art/fx/parts/cb-tower-0.png',
  'art/fx/parts/cb-tower-1.png',
  'art/fx/parts/cb-tower-2.png',
  'art/fx/parts/cb-wisp-0.png',
  'art/fx/parts/cb-wisp-1.png',
  'art/fx/parts/cb-wisp-2.png',
  'art/ui/logo.png',
  'art/fx/parts/disco-0.png',
  'art/fx/parts/disco-1.png',
  'art/fx/parts/disco-2.png',
  'art/fx/parts/disco-3.png',
  'sfx/w-boil-1.mp3',
  'sfx/w-boil-2.mp3',
  'sfx/w-plasma-boom-2.mp3',
  'sfx/w-ac130-drone-2.mp3',
  'sfx/w-plasma-ball-1.mp3',
  'sfx/w-plasma-ball-2.mp3',
  'sfx/w-pop-1.mp3',
  'sfx/w-pop-2.mp3',
  'sfx/w-whirr-1.mp3',
  'sfx/w-whirr-2.mp3',
  'sfx/w-whirr-3.mp3',
  'sfx/w-slug-1.mp3',
  'sfx/w-slug-2.mp3',
  'sfx/w-slug-3.mp3',
  'sfx/w-sizzle-1.mp3',
  'sfx/w-sizzle-2.mp3',
  'sfx/w-drone-buzz-1.mp3',
  'sfx/w-drone-buzz-2.mp3',
  'sfx/w-bomb-whistle-1.mp3',
  'sfx/w-bomb-whistle-2.mp3',
  'sfx/w-bomb-whistle-3.mp3',
  'sfx/w-ac130-drone-1.mp3',
  'sfx/w-ac130-25-1.mp3',
  'sfx/w-ac130-25-2.mp3',
  'sfx/w-ac130-25-3.mp3',
  'sfx/w-ac130-40-1.mp3',
  'sfx/w-ac130-40-3.mp3',
  'sfx/w-ac130-105-1.mp3',
  'sfx/w-ac130-105-2.mp3',
  'sfx/w-ac130-105-3.mp3',
  'sfx/w-cruise-1.mp3',
  'sfx/w-cruise-2.mp3',
  'sfx/w-cruise-3.mp3',
  'sfx/w-forcefield-1.mp3',
  'sfx/w-forcefield-2.mp3',
  'sfx/w-armor-1.mp3',
  'sfx/w-armor-2.mp3',
  'sfx/w-armor-3.mp3',
  'sfx/w-energy-shield-hit-1.mp3',
  'sfx/w-energy-shield-hit-2.mp3',
  'sfx/w-emp-charge-1.mp3',
  'sfx/w-emp-charge-2.mp3',
  'sfx/w-emp-charge-3.mp3',
  'sfx/w-emp-snap-1.mp3',
  'sfx/w-emp-snap-2.mp3',
  'sfx/w-portal-open-1.mp3',
  'sfx/w-portal-open-2.mp3',
  'sfx/w-portal-pop-1.mp3',
  'sfx/w-portal-pop-2.mp3',
  'sfx/w-burrow-1.mp3',
  'sfx/w-burrow-2.mp3',
  'sfx/w-drill-1.mp3',
  'sfx/w-drill-2.mp3',
  'sfx/w-drill-3.mp3',
  'sfx/w-rumble-1.mp3',
  'sfx/w-rumble-2.mp3',
  'sfx/w-rod-1.mp3',
  'sfx/w-rod-2.mp3',
  'sfx/w-rod-3.mp3',
  'art/air/parts/bomber-0.png',
  'art/air/parts/bomber-1.png',
  'art/air/parts/drone-0.png',
  'art/air/parts/drone-1.png',
  'art/air/parts/drone-2.png',
  'art/air/parts/gunship-0.png',
  'art/air/parts/gunship-1.png',
  'art/air/parts/gunship-2.png',
  'art/air/parts/heli-0.png',
  'art/air/parts/heli-1.png',
  'art/air/parts/heli-2.png',
  'art/air/parts/heli-3.png',
  'art/air/parts/jet-0.png',
  'art/air/parts/jet-1.png',
  'art/air/parts/jet-2.png',
  'art/air/parts/jet-3.png',
  'art/air/parts/jet-4.png',
  'art/air/parts/lgb-0.png',
  'art/air/parts/tomahawk-0.png',
  'art/air/parts/tomahawk-1.png',
  'art/air/parts/tomahawk-2.png'
];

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
