# Fire for Effect™ Lite — editions

One set of files (`site/fireforeffect/`) is served at three addresses. The game decides which
edition it is from the address it was loaded at.

| Address | Edition | Who it is for |
|---|---|---|
| `/fireforeffectlite/` | **Free** (the public one) | Anyone. Linked from the Open Glades home page. |
| `/fireforeffectlitefull/` | **Full** | Behind a password prompt. Not linked from anywhere. |
| `/fireforeffect/` | — | The old address. Redirects to `/fireforeffectlite/`. |

`site/fireforeffectlite` and `site/fireforeffectlitefull` are symlinks to `site/fireforeffect`.

The rules live in `site/fireforeffect/src/01b-edition.js` (`FREE_KIT`, `FREE_OPT`, `FREE_HIDE`,
`SLOTS`). Change them there, then run `./build.sh`.

## What the free edition limits

Anything limited is still shown, greyed out and unclickable.

### Setup

| Setting | Free edition | Full edition |
|---|---|---|
| Players | First 4 colours (Red, Blue, Green, Gold) | All 8 |
| Vehicles | Random, Classic, Abrams, Field Gun, Mark I | + Leopard, Howitzer, Mech, Gatling Dome, HIMARS |
| Battlefield | 25% narrower (75% of the full width) | Full width |
| Teams | Free for all only | Free for all or team game |
| Firing | Sequential, Synchronous | + By team |
| Biome | Random, Grassland, Snow, The Moon, Swiss Cheese | + Jungle, Mountains, Mars, Beach, Desert, Jello Bowl, Back Yard, Station, City, Rainy, Thunderstorm |
| Rounds | 1, 3, 5, 10 | + 15, 20 |
| Bounty rate | 50%, 100% | + 150%, 200%, 300% |
| Start cash | $0, $5,000, $10,000, $25,000 | + $50,000, $100,000 |
| Round stipend | $1,000, $2,000, $5,000, $10,000 | + $50,000, $100,000 |

"Random" biome in the free edition only rolls the four free biomes, and a "random" vehicle only
rolls the four free vehicles.

Not limited: arsenal (buy in shop, or full every round), flight speed (1×, 2×, 3×), fire clock, walls, gravity, war won on, tank health, weapon scale,
computer drivers, online play.

### Weapons (25 of 62, plus the basic Shell)

| Group | Free edition | Greyed out |
|---|---|---|
| Shells | Shell, Heavy Shell, Sabot, Baby Nuke, Roller | Frag Shell, Nuke, Skipper |
| Salvos and clusters | Barrage, Rocket Salvo, Scatter Bomb, Disco Bomb | Rocket Barrage, Plasma Cannon, Cluster, MIRV |
| Guns and energy | Minigun, Plasma Cutter, Lance | Buckshot, Flechette, Trooper Blaster, Mini Ion Gun, EMP Cannon |
| Electric | Cattle Prod, Shock Bomb | Lightning Rod, Shock Net |
| Fireworks | Roman Candle | Shower MIRV, Shower Napalm, Shower Shock, Finale |
| Air and guided | Tracer, Guided Missile, Strafing Drone, Airstrike, Ion Cannon | Tomahawk, Laser Guided Bomb, AC-130 Strike, Rods from God, Broken Arrow |
| Mines and fire | — | Area Denial, Mine Layer, Inferno |
| Digging | Digger, Groundhog, Excavator | Bunker Buster, Earthquake, Excavator Mk2, Excavator Mk3, Tunneler, G-Null |
| Earth and water | Dirt Charge, Earth Mover, Evaporator | Mother of Dirt, Mud Charge, Geyser, Thunder Cloud, Portal Shift |

### Shields and kit (4 of 11)

| Free edition | Greyed out |
|---|---|
| Forcefield, Reactive Armor, Health Pack, Parachute | Springy Shield, Energy Shield, Canopy Platform, Point Defense, Pop Smoke, Fireworks Show, Fuel +50 |

Computer players only buy what the edition sells. With the arsenal set to "full every round", the free
edition restocks only its own weapons.

### Other differences

- Each edition remembers its own setup, so playing one does not change the other's saved options.
- Online games do not mix editions: a player who joins a room hosted from the other edition is
  dropped back to the menu with a note.

## The password on the full edition

The prompt checks what is typed against `site/fireforeffect/full-access.json`, which holds only a
SHA-256 hash and is **not in the repository** (git-ignored). The comparison ignores case and extra
spaces. A browser that has been let in once is remembered until the password changes.

This is a courtesy lock, not security: the game's files are the same public files either way.

To set or change the password on the server:

```sh
ssh jroverton
cd /var/www/jroverton.com/open-glades/site/fireforeffect
printf '{ "sha256": "%s" }\n' "$(printf '%s' 'the password in lower case' | sha256sum | cut -d' ' -f1)" > full-access.json
```

If the file is missing, the full edition shows "This edition is not open right now." On a
developer's machine (localhost) a missing file means no prompt.
