# Pick a Fight

Quick fights in the browser. Run `npm run dev` and open http://localhost:5180.

- `/` is the game: pick a map, play for a few minutes, see how it went, go again.
- `/stage` is the workshop: everything can be looked at, tuned and tried out there, on the old practice field or on any of the game's maps
  (the Map list, top left).

## The game

Three maps, each with one goal, three dares and a best score:

- **Take the Ridge**: clear the ruins, raise the flag, hold them when the rest come back.
- **Hold the Crossing**: a mill and a broken bridge, five waves over the river.
- **Lights Out**: a logging camp in the woods at dusk. Blow up three fuel dumps and get out. They only fight once they have seen or heard you.

Every run is laid out afresh from a number: who is where and with what, where guns, ammunition and drums are, where you set out from, the time of
day and one twist. "Same layout" plays that number again. Today's run is one everybody gets the same on a given day. Rampage is ninety seconds with
a launcher to wreck as much as you can; the first dare you manage opens it. Further dares open armor paint and visors.

- `src/maps/`: one file for each map: how the land lies, what is built on it, where things may be put, and how it is played. `range.js` is the practice
  field and names every part. To add a map, write another and list it in `index.js`; its picture for the front screen is `public/maps/<id>.jpg`.
- `src/game/plan.js`: lays out a run from its number, and holds the twists. How many raiders and drums there can be is in the map's own file.
- `src/game/run.js`: how each kind of goal goes, step by step. `score.js`: what earns style points.
- `src/game/records.js`: bests, dares and what they open (`GIFTS`), kept in this browser only.
- `src/game/screens.js` and `game.css`: the front screen, briefing, pause and result.
- How soon raiders notice you in the woods is `keen` in `lights.js`: how far they see and hear, and how long before they give up.

## Where things live
- `src/kit/sdf.js`: sculpting kit (blend, cut, plate, groove). Used for the body and armor.
- `src/kit/hardsurface.js`: beveled extrusions and lathed parts. Used for weapons.
- `src/kit/materials.js`: weathered materials (paint chips, grime, dust, mud).
- `src/kit/textures.js`: ground, rock, stone, bark and noise textures, painted by the graphics card at start-up. No image files.
- `src/kit/light.js`: haze, cloud shade and the three shadow maps, for every material at once.
- `src/kit/world.js`: what is solid: standing, bumping, climbing, bullets, falling stones and falling bodies all ask it.
- `src/kit/contact.js`: where two tilted blocks touch. Loose stones lie on each other by this.
- `src/assets/`: the models, and everything that moves and breaks. The game and the workshop both use them.
- `src/assets/characters.js`: the rig all characters share. Their bodies are in `trooper.parts.js`, `mech.parts.js` and `raider.parts.js`.
- `src/assets/squad.js`: the enemy soldiers in the field. `tactics.js`: how they fight.
- `src/assets/sound.js`: what is heard, and how loud. The recordings are in `public/sounds/`.
- `src/assets/locomotion.js`: walk, run and jump. Arrow keys move, Shift runs, Space jumps, the mouse aims, a click fires, E hits with the gun and G throws a grenade. Top speed, acceleration, turn rate and jump strength per character are the `gait` values in `characters.js`.
- `src/play/`: what the game and the workshop share: cameras, the fight, the helmet and its display, controller, lighting and picture.
- `src/game/` and `src/maps/`: the game, as above.
- `src/workshop/`: the panels of the workshop and GLB export.
- `public/asset-settings.json`: values written by "Save to project".

## Adding a model
Write an asset object (shape described in `src/assets/index.js`) and add it to `ASSETS`.
Its `params` become the sliders and color pickers. `npm run check` builds the character parts and
weapons without a browser, and warns if a sculpt is clipped by its bounds.

## Drawing weapons

He carries three guns, `KIT` at the top of `src/assets/characters.js`: handgun, rifle and shotgun to begin with. Changing weapon or stance plays a
draw: the hand reaches the mount (the handgun on the right thigh, long guns over either shoulder; `HOME` says which goes where), brings the weapon
round, and the other hand joins. Putting away is the same motion backwards, and a swap does one then the other. Timing and paths are in `DRAW`.

The rifle is worked by hand: after each shot he reaches for the bolt and draws it back (`cycle` in `src/assets/weapons.js`).

## Picking up guns

Standing over a gun he doesn't have, on the ground or by a fallen raider, he is offered it, and the button that changes weapon (L1, R1 or the top
button; Q on the keyboard) takes it. The gun in his hand is dropped and the new one takes its place among the three. How near he has to be (`NEAR`) and
how long before a gun he has just dropped is offered again (`AGAIN`) are at the top of `src/play/fight.js`.
`src/assets/loose.js` is how a gun falls and lies. Explosions throw them about. Return to start puts everything back.

Rounds run out, but there is no reloading. Taking them needs no button: walking past a fallen raider, a dropped gun of a kind he already has or a box
of ammunition tops up the guns he carries, never one he doesn't. Each raider also has one grenade. A gun he drops keeps the rounds it had. How near he
has to pass is `REACH` (`STORE` for a box) in `src/play/fight.js`. Return to start refills all.

The boxes are in `src/assets/ammo.js`: `KINDS` says how much each holds. Where they stand on the practice field, and which guns are lying about from the start, are `stores`, `boxes` and
`left` in `src/maps/range.js`; on the game's maps they go to some of the `shelves` and `hides`, picked afresh each run. What is taken goes from the box, and explosions knock them about.

## Running posture

At a run he moves low: chest pitched forward, hips down and slightly back, eyes level. It fades in with speed, and
eases off on hills and through jumps. The amounts are `hunch` (lean, radians) and `squat` (hip drop, metres) in
`update()` in `src/assets/characters.js`.

## Test play

The Trooper and Mech pages in the field are the play test: walk up the path from the start to the ruins on the ridge and clear them.

- `src/maps/range.js` says what stands there and `src/assets/ruins.js` builds it. Walls, columns, windows and doors are lists, in metres from the middle of the camp; the same
  lists make the stonework, what is solid, the map outline and the raiders' way round the walls. `site` says where it stands, `paths` how you get there.
  The ground is levelled under it in `src/assets/terrain.js`.
- First person: his own arms and weapon, seen from his eyes. Where each weapon sits in view is `SEEN` in `src/assets/characters.js`
  (`tuck` keeps the elbows down out of the way). Parts he sees up close keep their full detail: `close` in the table at the end of `trooper.parts.js`.
  The left hand is a fist, except on the shotgun's pump: there everyone uses `cradle`, a hand laid out on the gun itself with the fingers slanting forward (`src/assets/hold.js`). V, or down on the
  D-pad, switches to third person. Holding the right mouse button raises the sights; a click of the right stick raises them until the next click.
- With the rifle that is the scope: a narrow view (`GLASS` in `src/play/sights.js`, degrees), slower turning, a slight drift, and the distance shown.
- Changing guns, or picking one up, always brings the view back out. To aim again, press again.
  The glass itself is drawn in `src/play/hud.js`.
- `src/play/hud.js`: what the helmet shows: shield, health and compass at the top, the guns with their rounds and the grenades at the
  lower right, the map at the lower left. On the map, raiders are hollow while at ease and solid once they are after you. Colors are at the top of
  the `#hud` block in `src/play/hud.css` (`--lit` is the green, `--low` and `--bad` the warnings). Gun and grenade outlines are `SHAPES`,
  traced from the models; a new gun needs an outline there and a name in `NAMES` and `GIFTS`.
  There are no boxes behind anything, only a soft shade: `--shade` is how dark. The line under the order goes after `NOTE` seconds.
- Everything on it is in one lettering, `public/fonts/visor.ttf`, made by `node scripts/font.mjs` from the strokes listed there. It has capitals,
  figures and common marks; small letters come out as capitals.
- `src/play/helmet.js` and `rim.worker.js`: the inside of the helmet, drawn again for each window size. `FIT` is how much of the window the visor
  takes up, `SEAL`, `SHELL` and `STEP` how the rim is built up, and `WORN` the scratches, nicks, chipped paint and dust.
- Esc brings the workshop panels back; clicking the scene goes back to playing.

## Enemies

Raiders are the regular enemy infantry: grey camo fatigues with light armor, on the same rig as the trooper. Five of them hold the ruins
(the Enemies button hides them), each walking a short beat. They ignore you, however close you come, until you hit one, shoot at or beside
them, fire within 18 m of one, or set off a barrel within 15 m of one. Then all of them fight. They give up if you get 80 m away, and go back to their posts.

Two of the five charge, one works round you from wall to wall, and the other two (one has the launcher) keep behind cover. Who is who changes
every time you return to start. In a fight each man is always doing one thing, and `tactics.js` has them all:

- **Cover**: runs bent low to something solid between you and him, goes down on one knee, comes up or steps out to shoot, and drops back when
  shots land close. After a burst or a few he moves on, and he moves at once if you get round his side.
- **Charge**: comes in by bounds, a run with the gun held across him and then a few slow steps with it up, shooting, and works round you up close.
  No more than two at a time.
- **Dodge**: a sidestep, a sprint or a jump out of the way, when shots pass close, when you hold the sight on him nearby, or when a grenade is coming.
- **From far off** (more than `FAR`, 32 m) their guns are no use, so they get out of sight and work their way in, two at a time, from cover to cover.
  The one with the launcher lobs from up to `LOB`, 54 m.
- The last man left comes out to fight.

`TEMPERS` at the top of `tactics.js` sets how each kind behaves: how easily he flinches, how long he hides, how often he jumps. To make fights
easier or harder all round, change `WEAK` (their damage) or `shaky` in `DRILL` (their aim) in `squad.js`.

They are built and move like ordinary men, unlike the trooper and the mech: step timing, how long a foot stays down, bounce and sway follow typical
human figures and are the `human` values under `raider` in `characters.js`. They lean to get going and to stop, shift their weight, look about and get
out of breath. `MANNERS` in `squad.js` makes each of the five a little different (size, pace, hunch, restlessness).

Posts, weapons, health, damage and distances are at the top of `src/assets/squad.js`. Colors and wear set on the Raider page apply to all of them.
Further away they switch to lighter models (`LEVELS` in `characters.js`).

## Shooting

- `src/play/chase.js`: the first and third person cameras and the mouse. The first click takes the mouse, Esc frees it. The Front, Side, Back
  and Detail buttons leave this view; First person and Follow return to it.
- `src/play/fight.js`: the player's trigger, shield, health and sight.
  How many grenades he can carry is `POCKETS`; hitting somebody with the side of the gun (`CHECK`: reach, the step he takes into it, harm, and more for a man who has not noticed you)
  and the wait between throws (`TOSS`) are at the top. How the gun swings is `MOVES.check` in `characters.js`; with no gun out he uses his fist.
- `src/assets/combat.js`: bullets, grenades and damage, and what each hit sets off. Rate of fire, spread and damage per weapon are in `GUNS`,
  and so are `rounds` (what you set out with, and the most you can carry) and `found` (what is left in one taken off a raider). Raiders never run out.
  `hip` is how much wider a gun shoots without its sights up. A rifle round goes through an arm into the body behind it.
  The grenade thrown by hand is `HAND`: `speed` sets how far it goes (about 20 m at most, half what the launcher does), `fuse` when it goes off.
  It leaves no smoke, bounces and rolls. Its model is `frag.js`; the arm movements of both are `MOVES` in `characters.js`.
- `src/assets/effects.js`: what it looks like. `muzzle`, `shot` (tracer and vapor), `wake` (grenade smoke), `strike` (one kind for each of stone,
  rock, wood, earth, water, armor and the man inside it: a pink mist, larger from further off so a hit can be told from a miss), `burst` (explosions),
  `spout` (a round into water) and `geyser` (an explosion in it). Puffs, lines and marks are each drawn in one go, however many there are.
- Bullet holes stick to the stone they hit and go with it. The newest 220 marks are kept.
- `src/assets/ragdoll.js`: how a body falls: as dead weight, with no bounce. `DRAG` is how well it grips what it lies on (lower slides further down a
  hill), `LIMP` how soon the limbs stop swinging. `RECOIL` in `characters.js` sets the kick of each weapon.

## Speed

- Characters have levels of detail (`LEVELS` in `src/assets/characters.js`): a lighter model for play, lighter still with distance, and a
  simple shape that only casts the shadow. The fixed views, Wire and Export GLB use the full model.
- Ground, trees and pebbles are split into squares, and boulders are checked one by one, so what is out of view is skipped. Ground and boulders
  get coarser with distance; grass thins out and stops where the turf texture can stand in for it.
- What never moves casts its shadows once, into a wide map (`far` in `src/play/stage.js`), drawn again only when something breaks or the sun moves.
  Raiders too far off for the sharp map round the player have one of their own (`folk`), drawn every frame; `ABOUT` is how far it reaches.
- An explosion's heavier work (carving, digging, singeing the grass) is done a piece a frame, behind the flash (`soon` in `field.js`).
- Resolution adjusts itself to keep up with the screen (`adapt` in `src/play/screen.js`).

## The land

`src/assets/field.js` puts it together. Everything grows out of the same ground, so changing the hills moves the rest with them.

- `terrain.js`: the shape of the ground and how its textures blend: turf, soil, gravel, pine litter and bare rock where it is steep.
- `water.js`: the stream and pool. The stream's course is the list `stream` in the map's file; it cuts its own bed, and where it is steep it drops in steps. Foam boils where a drop lands and breaks up as it drifts off, and `buildSpray` adds drops and mist. `ford` there is where the path crosses.
- `grass.js`, `trees.js`: blades round the camera, and pines, birches, heather, bracken and rushes, and the fallen trunk across the stream.
- `air.js`: the wind they all share. Gusts roll across the grass, it parts round people, explosions flatten it.
- `craters.js`: the holes grenades leave. The ground there is swapped for finer cells, so the hole is real: people walk through it, stones roll into it. `printOf` is the shape of one (bowl, lip, rays of earth, scorching, ash); what gets thrown out of it is `crater` in `combat.js`. Restarting puts the ground back.

## Getting about

Characters step up anything under 0.42 m (`STEP` in `src/kit/world.js`) and climb anything they can reach: walk up to it and jump. The hint
"Jump to climb" shows when there is a hold. Jumping toward an edge grabs it. They can't walk through stone, trees or each other, and wading is slower.

## Explosions

Everything that blows up goes through `explode(point, { harm, radius, power })` in `src/assets/combat.js`. A grenade is power 1; a weapon in `GUNS`
can have its own `power`, a barrel is 1.5, and a rocket would call the same thing. It hurts people, then breaks whatever is in reach (`blast` in `field.js`):

- `rubble.js`: boulders. Up to knee height they go at once; bigger ones lose a piece each time until they fall to pieces (`tough`, in grenades).
  The pieces are solid, and can be stood on, hidden behind and blown about again. The newest 120 are kept.
- `timber.js`: trees, every one of them. A hit within a metre of the trunk snaps it; further out the damage adds up (`worn`), two or three grenades
  at a stride and a half. Bullets wear a trunk down too, slowly (`chop`). It falls away from the blast and hurts anyone under it. Fallen trunks are
  solid and split when hit again, and stumps can be blown out. Up to 36 trunks and lengths lie about at once.
- People: scorched at the edge of the blast, set alight closer in, and right beside it arms and legs come off at the joints of the suit (never the head,
  and nothing bleeds). How near is near is in `wreck` in `combat.js`; the player only burns. `cut` in `ragdoll.js` is where a limb can part.
- `barrels.js`: the fuel drums round the ruins. The map's file says where they stand. The first shot or two holes one, then it burns for two or three seconds
  and goes up (`CATCH`, `BURST`, `BURN`); a close shotgun blast or a near grenade sets it off at once, and one takes its neighbors with it. They hurt
  everyone in reach, you included, and leave patches of fire. A blast further off only knocks them over. Raiders keep clear of a burning one.
- `craters.js` digs the ground and `ruins.js` breaks the walls, as below.

Return to start puts everything back.

## Breaking the ruins

Every stone in the ruins is its own piece. Shots wear one down until it is knocked out (`tough` in `ruins.js`), grenades burst the nearest and
throw the rest, and whatever is left with nothing under it falls. Loose stones tumble (`debris.js`), knock into each other, hurt whoever they hit (`blow`: by weight and speed),
and stay as cover, lying the way they fell. Take away what one lies on and it falls again. `EARTH` and `STONE` in `debris.js` say how well they grip.
Stones break: into rough-ended pieces, lumps and crumbs, when a grenade goes off beside them or they land hard (`split`; in `land`, the speeds in m/s
it takes on earth and on stone, and `weak`, which differs from stone to stone). `PIECES` is how much broken stone can lie about at once, and `crowded` in
`debris.js` how many can be falling before they break into less. Bodies and stones push on each other: `LIMBS` in `ragdoll.js` is the shape stones meet.
Flying chips and splinters sting too (`bite` in `combat.js`). Stones that come in a heap count for less one by one, so a collapse hurts badly but does not always kill.
The raiders and the map keep up with the changes. Return to start puts everything back.

## Sound

`src/assets/sound.js` lists every sound with its loudness, how far it carries and how many versions it has. Sounds come from where they happen: they pan
with the view, fade and dull with distance, and arrive late from far off. Nothing plays until the first click or key press, because browsers don't allow it.
M turns the sound off and on, and the Sound slider in the workshop sets the volume.
To swap one, replace its file in `public/sounds/`, keeping the name. To add a version, save it with the next number and raise `files` in the list.
The recordings were made with ElevenLabs, in the flows "Game sound effects" and "Game sound effects, part 2" (horn, flag, tick), which have more takes of each.
The `pin` was made for the thrown grenade. `swing`, `punch`, `check`, `frag-knock`, `frag-soft`, `rifle`, `bolt` and `empty` were cut from recordings that were already there.
The `stone-thud`, `stone-knock`, `stone-crumble`, `rubble` and `collapse` files were cut from its `stone-fall`, `stone-break` and `debris`, which are no longer played.

## Picture

`src/play/picture.js` draws the scene, then adds glow, sun shafts, sharpening and color. The Sun slider moves the light, haze and shadows together.

## Controller

`src/play/gamepad.js` reads any controller the browser can see. Stick speeds and the button map are at the top; what each button does is in
`LAYOUT` there and `createGamepad` in `src/game/main.js` and `src/workshop/main.js`. Buttons go by position, not by the letters printed on them.
L1 and R1 go round the guns he carries; left, right and up on the D-pad go straight to one. On the keyboard that is Q, and 1 to 3.
