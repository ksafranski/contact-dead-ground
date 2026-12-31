# Kontakt

Quick fights in the browser. Run `npm run dev` and open http://localhost:5180.

- `/` is the game: play a campaign, or pick a map, play for a few minutes, see how it went, go again.
- `/stage` is the workshop: everything can be looked at, tuned and tried out there, on the old practice field or on any of the game's maps
  (the Map list, top left).

## The game

Nine maps, from careful to loud, each with one goal, three dares and a best score:

- **Long Shot** (skill): a sniper rifle, sixteen rounds and six officers across a glen, in tan uniforms and peaked caps with their own guards about them. Once the
  alarm goes up they hide, look out now and then, and in the end run for it. No more than two may get away.
- **Counter-Battery** (tactical): four mortars on your side of a wide river, four raider howitzers on theirs. Fire, get clear of the answer, move to the next. A sniper rifle and a rocket launcher are there for their crews and guns.
- **Lights Out** (stealth): a logging camp in the woods at dusk. Blow up three fuel dumps and get out. They only fight once they have seen or heard you.
- **Take the Ridge** (capture): clear the ruins, raise the flag, hold them when the rest come back.
- **Hold the Crossing** (defence): a mill and a broken bridge, five waves over the river. On either side of the ruins stands a heavy machine gun with 300 rounds, and no more to be had. A rocket launcher lies in view of where you start, and its box is filled up again after each wave. They come on in a broad line, each man straight ahead of him (`abreast` and `waves` in `src/maps/crossing.js`).
- **The Hard Road** (advance): five raider posts along a road through a pine wood, over a ford, past a farm, across open moor and up into a pass. All five have a mortar; nobody is at the ones in the wood and at the farm.
  Clear one, take what is there, and get on to the next: stay too long and more come up behind you.
- **The Convoy** (ambush): four vehicles come along a road below a thick pine wood, and you are in the wood with a grenade launcher and a rifle: a jeep with a machine gun, a truck full of raiders,
  a supply truck that some of them stay to defend, and a fuel truck. They don't stop for being shot at. Shoot a driver, or put a grenade into one or right beside it, and it runs off the road or breaks down; then the rest stop and fight. If the first gets past you, it is lost. After that, burn every one.
- **The Big Gun** (assault): storm the hill under fire from a howitzer, take it, and turn it on what is in the valley behind. A rocket launcher lies on the way up (`rocket` in its `starts`).
- **Free Fire** (rampage): a rocket launcher, ammunition that never runs out, thirty-six raiders and a village to knock down.

Every run is laid out afresh from a number: who is where and with what, where guns, ammunition and drums are, where you set out from, the time of
day and one twist. "Same layout" plays that number again. Dares open armor paint and visors, whichever maps they are done on.

**Campaigns** are several maps played as one story. *Dead Ground* is the first: Lights Out, The Hard Road, The Big Gun and Long Shot, in four legs from one evening to the next. `src/game/campaign.js` holds them:

- **What he carries** goes with him: guns, rounds and grenades, though never fewer rounds than lie by a gun that is found. For the last leg he is given a sniper rifle in place of one of his guns (`issue`).
- **Marks**: each leg has one or two things to try, shown in its briefing. Whether he did them changes a later leg (`change`), and its briefing says so (`yes`, `no`):
  blow the first dump unseen, and nobody comes up behind him on the road; shoot the officer on the moor, and Sorokin is marked at the keep; reach the pass within eight minutes, and there are fewer men on the hill; leave twelve shells, and the keep has fewer guards and one officer less.
- **Going down** starts the leg again, laid out the same, with what he had then. Progress is kept in this browser after each leg. Dares count, but a leg is no best score for its map.
- To write another, add it to `CAMPAIGNS`. `npm run check` goes through it on paper (`scripts/check-campaigns.js`), and tries each leg with every mix of marks (`check-maps.js`).

**Build your own** makes a campaign out of any three to six maps, in any order. `src/game/build.js` joins them by fixed rules, so the same maps and number always give the same campaign:

- **Order**: the maps are put in the order the sun goes, until he moves one. Where it would have to go back, it is the next day.
- **Marks**: each map leaves one mark, felt in the next leg: they are not on the look-out (`unaware`), there are fewer of them (`fewer`), or he sets out with all he can carry (`stores`). Each map says in `ROLES` what it leaves and how it feels the first two, so no map needs to know another.
- **The commander** is in the last leg, whichever map that is, and it can't be won while he lives.
- One is kept at a time, in this browser. Putting another together takes its place.
- A new map needs an entry in `ROLES`; `npm run check` says so if it is missing. It puts together every order of three or four maps, and every five or six in their usual order.

- `src/maps/`: one file for each map: how the land lies, what is built on it, where things may be put, and how it is played. `range.js` is the practice
  field and names every part. To add a map, write another and list it in `index.js`; its picture for the front screen is `public/maps/<id>.jpg`.
  `homes.js` builds ruined houses from a few numbers, for any map, and `grounded` in it stands walls on whatever ground they are on. `isles` are gravel bars in a river. `sort` is the word beside the name in the list, `heavy` says where mortars and howitzers stand, and `kit`, `rounds` and `endless` what you set out with.
- A long map, like `hardroad.js`: `road` is the line of its road (`layRoad` in `place.js`; the land is leveled for it and gets ruts), `stops` the posts along it, each with its own men, boxes and guns,
  and `grounds` the level places besides the first. `grain` is how fine the land is drawn, `cells` and `walk` how much of it raiders can find their way about on.
  On Long Shot, `officers` says who stands where, with whom, how many come later, and how long they hide before they run (`skulk`).
- `src/game/plan.js`: lays out a run from its number, and holds the twists. How many raiders and drums there can be is in the map's own file.
- `src/game/run.js`: how each kind of goal goes, step by step. `score.js`: what earns style points.
- `src/game/battery.js`: how the raiders work their howitzers: who they shell, how fast they find the range, and how long the whistle warns you (`WHISTLE`). A map's `battery` says how hard: how soon the first shells come, how close each one lands (`wide`), whether they remember where you have been (`recall`), and how many men can take over from a crew you have shot (`relief`). What gives you away is in `guns()` in `run.js` (`LOUD`).
- `src/game/convoy.js`: the men of the convoy: where each sits, how they get down, the gun on the jeep, and those who stay by the supplies. How soon it comes, how fast, how much faster under fire, and where it has got away is `convoy` in `src/maps/convoy.js`.
- `src/game/records.js`: bests, dares and what they open (`GIFTS`), kept in this browser only.
- `src/game/screens.js` and `game.css`: the front screen, briefing, pause and result.
- `src/game/opener.js`: the opener, each time the page is loaded. КОНТАКТ turns into CONTACT a letter at a time, with DEAD GROUND under it, and then the
  menu comes. Any key, click or button skips it. `opener.worker.js` draws it, on a thread of its own because the soldiers are being made at the same time;
  when each letter turns, and how long it all lasts, is at the top (`TURN`, `LAST`, `SUB`, `END`).
- How soon raiders notice you is `KEEN` in `plan.js`, or a map's own `keen` (as in `lights.js`): how far they see and hear, how far a shout carries, and how long before they give up. Low light and fog shorten what they see, and more so together (`keenness`, `DARK`). The Big Gun and The Hard Road have a twist, Last light, for going in after sunset.

## Adding to the game

Whatever you add, run `npm run check` afterwards. It takes about 12 seconds, needs no browser, and says in plain words what has been left out or stands in a
wall, on a slope or in the water. To check only some of it, name it: `npm run check -- ridge guns`.

**A map.** Copy the file in `src/maps/` that is most like it, give it a new `id`, and add it to `index.js`; its place in that list is its place in the menu.
`range.js` explains every part. Its `goal` is one of those in `GOALS` in `src/game/run.js`: `flag` (clear, raise it, hold), `waves`, `dumps` (blow them up and get out),
`marks` (the officers), `guns` (their howitzers), `gun` (take one and use it), `road` (post after post) or `rampage`. Each reads a few parts of its own from the file; the map that has that goal now shows which.
It needs three `dares` (what earns them is `done.add('…')` in `run.js`) and a picture, 1600 × 900, in `public/maps/<id>.jpg`. Have a look round it at `/stage` first.

**A gun.** Start with its line in `GUNS` in `src/assets/combat.js`, then run `npm run check -- guns`: it lists everything else the gun needs, table by table, and in which file.
Its shape goes in `src/assets/arms.us.js` or `arms.ru.js` and is entered in `weapons.js`. One that is carried and drawn like another needs only a line in `LIKE` in `kinds.js` for that; a table then holds it only where it differs. If raiders are to carry it, it also needs a line in `DRILL` in `src/assets/squad.js`.

**A goal.** Another function in `GOALS` in `src/game/run.js`. It returns `update(dt)`, `task()` (what the display says and points to), `last()` (whether the one who
has just fallen was the last) and `dispose()`; `finish(won, why)` ends the run. `rampage` is the shortest to start from.

**A sound.** Put the files in `public/sounds/` as `name-1.mp3`, `name-2.mp3` and so on, and add a line to `SOUNDS` in `src/assets/sound.js`.

**A surface.** Four short steps, all named at the top of `src/kit/textures.js`: a name in `LAYER`, how it is painted in `PAINT`, its depth and roughness in `RELIEF`, and its
name and size in `SURFACES` in `src/assets/surfaces.js`. It then shows at `/stage` under Surfaces, on a slab, a wall, a post and a ball, with moss and soot to try on it.
Each takes about 11 MB of graphics memory.

**Something built.** A map's `built(put)` sets out pieces of concrete, brick, steel and iron: `put('beam', [x, z], { yaw, size, of, moss, soot })`. The kinds are `PIECES` in `src/assets/surfaces.js`,
and `of` is any surface. `src/maps/steelwork.js` has some ready made: a `shelter`, `hedgehogs` and dragon's `teeth`. They stop bullets and people, but nothing breaks them yet.
`npm run check` says if one hangs in the air or stands on a path.

**Is it still fast enough?** See Speed, below: about 12 ms a frame at the worst moment is the limit.

## Where things live
- `src/kit/sdf.js`: sculpting kit (blend, cut, plate, groove). Used for the body and armor.
- `src/kit/hardsurface.js`: beveled extrusions and lathed parts. Used for weapons.
- `src/kit/materials.js`: weathered materials (paint chips, grime, dust, mud). `letGo` clears up after a map that has been left; without it every map ever loaded stays in memory.
- `src/kit/textures.js`: every surface, painted by the graphics card at start-up: ground, rock and bark, and what people build with. No image files.
- `src/kit/light.js`: haze, cloud shade and the shadow maps, for every material at once.
- `src/kit/world.js`: what is solid: standing, bumping, climbing, bullets, falling stones and falling bodies all ask it.
- `src/kit/contact.js`: where two tilted blocks touch. Loose stones lie on each other by this.
- `src/assets/`: the models, and everything that moves and breaks. The game and the workshop both use them.
- `src/assets/characters.js`: the rig all characters share. Their bodies are in `trooper.parts.js`, `mech.parts.js`, `raider.parts.js` and `officer.parts.js`.
- `src/assets/arms.us.js`, `arms.ru.js`: the American guns and the Russian ones, with the parts they share in `arms.parts.js`. `kinds.js`: which gun is handled like which. `charge.js`: how C4, a mine and the detonator look.
- `src/assets/squad.js`: the enemy soldiers in the field. `watch.js`: what they notice, and what they do about it. `tactics.js`: how they fight.
- `src/assets/sound.js`: what is heard, and how loud. The recordings are in `public/sounds/`.
- `src/assets/locomotion.js`: walk, run and jump. Arrow keys move, Shift runs, Space jumps, C crouches, the mouse aims, a click fires, E hits with the gun and G throws a grenade. Top speed, acceleration, turn rate and jump strength per character are the `gait` values in `characters.js`.
- `src/play/`: what the game and the workshop share: cameras, the fight, the helmet and its display, controller, lighting and picture.
- `src/game/` and `src/maps/`: the game, as above.
- `src/workshop/`: the panels of the workshop and GLB export.
- `public/asset-settings.json`: values written by "Save to project".

## Adding a model
Write an asset object (shape described in `src/assets/index.js`) and add it to `ASSETS`.
Its `params` become the sliders and color pickers. `npm run check` builds the character parts and
weapons without a browser, and warns if a sculpt is clipped by its bounds; it tries out the maps as well.

## Drawing weapons

He carries three guns, `KIT` at the top of `src/assets/characters.js`: 9 mm pistol, M16 and shotgun to begin with. Changing weapon or stance plays a
draw: the hand reaches the mount (the handgun on the right thigh, long guns over either shoulder; `HOME` says which goes where), brings the weapon
round, and the other hand joins. Putting away is the same motion backwards, and a swap does one then the other. Timing and paths are in `DRAW`.

| His side | | The raiders | |
| --- | --- | --- | --- |
| 9 mm pistol (`handgun`) | one shot a pull | Makarov (`makarov`) | one shot a pull, weaker |
| M16 (`rifle`) | three rounds a pull | AK (`ak`) | automatic, harder hitting, less exact |
| M249 (`m249`) | automatic, 200 rounds on a belt | RPK (`rpk`) | automatic, long barrel |
| Mk 14 (`mk14`) | one heavy round a pull, no scope | SVD (`svd`) | quick to fire again, scope |
| .300 Magnum (`sniper`) | bolt action, scope, muzzle brake; kills with one hit to the body | | |

The M16 goes on in threes while the trigger is held (`burst`, `every` and `pause` in `GUNS`, `src/assets/combat.js`); a gun with `auto` fires for as long as it is held, wider the longer it goes on.
The .300 is worked by hand: after each shot he reaches for the bolt and draws it back (`cycle` in `src/assets/weapons.js`). Its brake throws the flash out to both sides.

## Picking up guns

Standing over a gun he doesn't have, on the ground or by a fallen raider, he is offered it, and the button that changes weapon (R1 or the top
button; Q on the keyboard) takes it. The gun in his hand is dropped and the new one takes its place among the three. How near he has to be (`NEAR`) and
how long before a gun he has just dropped is offered again (`AGAIN`) are at the top of `src/play/fight.js`.
A sniper rifle lies near every start with a box of rounds beside it (`rifle` in each map's `starts`), on every map but Long Shot, where you set out with one. Next to it lies an M249 or an Mk 14, by the number of the layout.
What the raiders drop can be taken like any other gun. One box serves several: `box` in `GUNS` says which kind, and `per` how the rounds are counted.
`src/assets/loose.js` is how a gun falls and lies. Explosions throw them about. Return to start puts everything back.

Rounds run out, but there is no reloading. Taking them needs no button: walking past a fallen raider, a dropped gun of a kind he already has or a box
of ammunition tops up the guns he carries, never one he doesn't. Each raider also has one grenade and `SPARE` rifle rounds on him, whatever he was shooting with. A gun he drops keeps the rounds it had. How near he
has to pass is `REACH` (`STORE` for a box) in `src/play/fight.js`. Return to start refills all.

The boxes are in `src/assets/ammo.js`: `KINDS` says how much each holds. Where they stand on the practice field, and which guns are lying about from the start, are `stores`, `boxes` and
`left` in `src/maps/range.js`; on the game's maps they go to some of the `shelves` and `hides`, picked afresh each run. What is taken goes from the box, and explosions knock them about.

Off the way in, others have left things behind: an abandoned camp, a burnt-out jeep, an old trench, a crate that came down by parachute. They are always there, three to five on a map; what lies in them is dealt out each run,
about two guns and two or three boxes among three of them, and at least one of each. Where they are is `finds` in each map; how the land lies there, which guns suit which and how often is in `src/maps/finds.js` (`FINDS`, `dealt`), and what they look like in `src/assets/finds.js`.
Raiders can pick up what lies there too. `npm run check` says so if one stands on a path, in water, against something else, or where its guns can't be reached.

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
- With the M16 he looks through the rear sight: a ring at the back, a post at the front, nothing drawn on the screen but a dot.
- With the .300 and the SVD that is the scope: a narrow view (`GLASS` in `src/play/sights.js`, degrees), slower turning, a slight drift, and the distance shown.
- Changing guns, or picking one up, always brings the view back out. To aim again, press again.
  The glass itself is drawn in `src/play/hud.js`.
- Each gun has its own marker in the middle of the screen (`#sight[data-gun=…]` in `src/play/hud.css`), as wide as the gun really shoots. It turns red only
  when the shot would hit somebody and he is near enough for it to count: `sure` in `GUNS`, in metres (two numbers: from the hip, and with the sights up).
- `src/play/hud.js`: what the helmet shows: shield, health and compass at the top, the guns with their rounds and the grenades at the
  lower right, the map at the lower left. On the map, raiders are hollow while at ease, yellow once they are uneasy (filled when they go to see or stand guard) and solid red once they are after you. Until then two gauges over the map say how plain you are to see and to hear, and an arc round the sight points to each man who is about to make you out (`drawHush`). Colors are at the top of
  the `#hud` block in `src/play/hud.css` (`--lit` is the green, `--low` and `--bad` the warnings). Gun and grenade outlines are `SHAPES`,
  traced from the models; a new gun needs an outline there and a name in `NAMES` and `GIFTS`.
  There are no boxes behind anything, only a soft shade: `--shade` is how dark. The line under the order goes after `NOTE` seconds.
- A red grenade beside the sight points to one of theirs lying near enough to hurt you (`#frag`; `DANGER` in `hud.js` is how much further out it warns).
- Everything on it is in one lettering, `public/fonts/visor.ttf`, made by `node scripts/font.mjs` from the strokes listed there. It has capitals,
  figures and common marks; small letters come out as capitals.
- `src/play/helmet.js` and `rim.worker.js`: the view out of the helmet, drawn again for each window size. `OPENING` is the edge of the helmet over and
  beside the glass, `GLASS` the shield, which stops short of the bottom so there is clear air under it. `FIT` is how much of the window they take up,
  `SEAL`, `SHELL` and `STEP` how the rim is built up, `HEM` the binding along the edge of the glass, `ARM` what it hangs from, and `WORN` the scratches,
  nicks, chipped paint and dust. The display and the menus have to stay on the glass: `--edge` and `--foot` in `hud.css`, the padding of `.page` in `game.css`.
- The same helmet from outside is `head` and `shield` at the top of `trooper.parts.js`.
- Esc brings the workshop panels back; clicking the scene goes back to playing.

## Enemies

In the game, raiders who have no idea you are there have to notice you first: see Going unseen. What follows about ignoring you is the workshop.

Raiders are the regular enemy infantry: grey camo fatigues with light armor, on the same rig as the trooper. Five of them hold the ruins
(the Enemies button hides them), each walking a short beat. They ignore you, however close you come, until you hit one, shoot at or beside
them, fire within 18 m of one, or set off a barrel within 15 m of one. Then all of them fight. A shot that strikes within `QUIET` (7.5 m) of one who had no idea
makes him duck, turn towards it and go for cover. They give up if you get 80 m away, and go back to their posts.

Two of the five charge, one works round you from wall to wall, and the other two (one has the launcher) keep behind cover. Who is who changes
every time you return to start. In a fight each man is always doing one thing, and `tactics.js` has them all:

- **Cover**: runs bent low to something solid between you and him, goes down on one knee, comes up or steps out to shoot, and drops back when
  shots land close. He stays there as long as it does its job: `stay` is how many times he shoots before he thinks of moving, and he doesn't go back to a
  place he has just left (`BACK`, seconds). He moves at once if you get round his side.
  With a trunk or a wall right in front of him he draws his gun in across his chest, upright in a corner, and raises it once he has stepped clear
  (`cramp` and the `near` holds in `characters.js`).
- **Standing his ground**: with no cover worth having he goes down on one knee, or stands, and shoots from there.
- **Grenades**: one or two each (`frags`), thrown from behind cover, over it if he must, or as he steps out. `TOSS` says from how far, how often for all of them together,
  how far wide, how strong and how long until it goes off.
- **Charge**: comes in by bounds, a run with the gun held across him and then a few slow steps with it up, shooting, and works round you up close.
  No more than two at a time.
- **Dodge**: down on one knee, a sidestep, a sprint or now and then a jump out of the way, when shots pass close, when you hold the sight on him nearby, or when a grenade is coming.
- **From far off** (more than `FAR`, 32 m) their guns are no use, so they get out of sight and work their way in, two at a time, from cover to cover. So do those who were sent in after you and haven't seen you for 12 s (`astray` in `tactics.js`).
  The one with the launcher lobs from up to `LOB`, 54 m.
- **Falling back**: a man who has had a lot come close in a short time (`HEAT` in `tactics.js`; the bold stand more of it than the wary) gets out of it, to cover farther from you. While you can see each other he goes backward, his gun on you and firing, and only turns and runs when you are out of sight, far off, or the way there leads past you (`BACKING`: how fast, how far off).
- **Going round**: now and then one goes wide of you to come at you from the side (`ROUND`). They keep off each other's cover, and a few metres apart on the move (`APART` in `squad.js`).
- **Snipers** keep their distance: one or two on most maps (`marksman()` in `plan.js`). They change places after a shot or two, and draw back if you come within `SHY`, 20 m.
- **Looking for you**: they only know where one of them last saw or heard you. Shooting and running close by give you away; keeping low and moving on do not. After `SEEK.after` seconds
  some of them come and look, wider and wider, and they get warmer the longer it takes. How well they see somebody who keeps low is `TRACK` in `squad.js`. In the first moments after losing you they are still watching the place.
- **Taking over what you leave**: a rocket or grenade launcher on the ground, or a mortar or machine gun with nobody at it, is theirs if they are nearer to it than you are. A launcher lasts as long as
  its rounds, and a mortar uses up its own shells. On The Big Gun they take back the howitzer. How far they go for one is `WORTH` in `src/play/spoils.js`.
- The last man left comes out to fight.

`TEMPERS` at the top of `tactics.js` sets how each kind behaves: how easily he flinches, how long he hides and stays, how often he jumps, how many grenades he has. To make fights
easier or harder all round, change `WEAK` (their damage) or `shaky` in `DRILL` (their aim) in `squad.js`.

They are built and move like ordinary men, unlike the trooper and the mech: step timing, how long a foot stays down, bounce and sway follow typical
human figures and are the `human` values under `raider` in `characters.js`. They lean to get going and to stop, shift their weight, look about and get
out of breath. `MANNERS` in `squad.js` makes each of the five a little different (size, pace, hunch, restlessness).

They stand and aim upright; at a run the upper back rounds and the head goes down over the gun, with the hips under him (`fore`, the whole trunk, and `curl`, the upper back, in
`update()` in `characters.js`). Where their legs go in a jump is `LEAP` in `locomotion.js`.

What they shout is in `src/assets/voices.js`: fourteen lines in Russian (`LINES` has the words), each recorded by four men. Every raider keeps one of the four voices for his
lines and his own cries; the shorter grunts, and the sounds they make as they go down, are shared. `QUIET`, `AGAIN` and `OWN` keep them from talking over one another. An explosion leaves them no time to make a sound.

Posts, weapons, health, damage and distances are at the top of `src/assets/squad.js`. Colors and wear set on the Raider page apply to all of them.
Further away they switch to lighter models (`LEVELS` in `characters.js`).

## Shooting

- `src/play/chase.js`: the first and third person cameras and the mouse. The first click takes the mouse, Esc frees it. The Front, Side, Back
  and Detail buttons leave this view; First person and Follow return to it.
- `src/play/fight.js`: the player's trigger, shield, health and sight.
  How many grenades he can carry is `POCKETS`; hitting somebody with the side of the gun (`CHECK`: reach, `lunge`, the step he takes into it from as far as 2.8 m, harm, and more for a man who has not noticed you)
  and the wait between throws (`TOSS`) are at the top. How the gun swings is `MOVES.check` in `characters.js`; with no gun out he uses his fist.
- `src/assets/combat.js`: bullets, grenades and damage, and what each hit sets off. Rate of fire, spread and damage per weapon are in `GUNS`,
  and so are `rounds` (what you set out with, and the most you can carry) and `found` (what is left in one taken off a raider). Raiders never run out.
  `hip` is how much wider a gun shoots without its sights up. A sniper's round goes through an arm into the body behind it.
  Barrels smoke after firing, more the longer it goes on (`barrels` and `cool`). The raiders' sniper gives himself away with a wink of his scope just before he fires
  (`WINK` in `src/game/run.js`).
  The grenade thrown by hand is `HAND`: it is thrown flat and hard, like a ball: `speed` sets how far it goes (about 40 m at most), `rise` how high it goes on the way, `fuse` when it goes off.
  It leaves no smoke, bounces and rolls. Its model is `frag.js`; the arm movements of both are `MOVES` in `characters.js`.
- `src/assets/effects.js`: what it looks like. `muzzle`, `shot` (tracer and vapor), `wake` (grenade smoke), `strike` (one kind for each of stone,
  rock, wood, earth, water, armor and the man inside it: a pink mist, larger from further off so a hit can be told from a miss), `burst` (explosions),
  `spout` (a round into water) and `geyser` (an explosion in it). Puffs, lines and marks are each drawn in one go, however many there are.
- A round is stopped by a fallen or leaning stone, plank or drum exactly where it lies (`strike` in `src/kit/world.js`), so one can shoot under what has come to rest on something. `check-maps.js` knocks walls about on every map and says so if a round is stopped by nothing one can see.
- Bullet holes stick to the stone they hit and go with it. The newest 220 marks are kept.
- `src/assets/ragdoll.js`: how a body falls: as dead weight, with no bounce. `DRAG` is how well it grips what it lies on (lower slides further down a
  hill), `LIMP` how soon the limbs stop swinging. `RECOIL` in `characters.js` sets the kick of each weapon.

## Speed

- Characters have levels of detail (`LEVELS` in `src/assets/characters.js`): a lighter model for play, lighter still with distance, and a
  simple shape that only casts the shadow. The fixed views, Wire and Export GLB use the full model.
- Ground, trees and pebbles are split into squares, and boulders are checked one by one, so what is out of view is skipped. Ground and boulders
  get coarser with distance; grass thins out and stops where the turf texture can stand in for it.
- `src/kit/slim.js` takes triangles out of a finished shape where nobody can tell. Characters, trees, boulders and what guns cast shadows with go through it.
  Everybody carrying the same gun shares one set of shapes (`SHAPES` in `src/assets/weapons.js`).
- What never moves casts its shadows once, into a wide map (`far` in `src/play/stage.js`), drawn again only when something breaks or the sun moves.
  The sharp map round the player fades out a little way behind whatever casts into it (`SHARP` in `light.js`), and hills stop its shadows, so yours can't turn up again further down the slope.
  The crowns of the trees have a map of their own (`crowns`), drawn again only when a tree comes down.
  Raiders too far off for the sharp map round the player have one of their own (`folk`), drawn every frame; `ABOUT` is how far it reaches.
- An explosion's heavier work (carving, digging, singeing the grass) is done a piece a frame, behind the flash (`soon` in `field.js`).
- While a map loads, the game times a few frames flat out and picks how sharp the picture can be (`gauge` in `src/play/screen.js`). In play it only
  gets less sharp if frames really come late, and sharpens again by itself (`adapt`).
- Before and after a run the picture is drawn half as often, and after 40 seconds it holds still (`SLOWER` and `STILL` in `src/game/main.js`), so the computer is cool when the next fight starts.
- The worst fight should cost the graphics chip no more than about 12 ms a frame; on a MacBook Air M5 it is 8 to 11 ms now, The Hard Road being the heaviest map. Something new (a weapon,
  a map) is best measured by switching it on and off by turns, since the chip changes its own speed.

## The land

`src/assets/field.js` puts it together. Everything grows out of the same ground, so changing the hills moves the rest with them.

- `terrain.js`: the shape of the ground and how its textures blend: turf, soil, gravel, pine litter and bare rock where it is steep.
  A map's `land` can change it: `rock` (`slate` or `sandstone`, for boulders and crags), `bank` (what lies along the water) and `patch` (what shows here and there), each of the last two
  `{ of, much, within }` with `of` one of `COVER`: `sand`, `mud`, `cobbles`, `dirt` or `moss`.
- `bushes.js`: gorse, juniper and bramble. `bushes: { gorse: 30 }` in a map's file is how many at most; they keep off paths, camps and water. People push through them, and explosions clear them away.
- `surfaces.js`: the list of surfaces, and what is built of concrete, brick, steel and iron.
- `water.js`: the stream and pool. The stream's course is the list `stream` in the map's file; it cuts its own bed, and where it is steep it drops in steps. Foam boils where a drop lands and breaks up as it drifts off, and `buildSpray` adds drops and mist. `ford` there is where the path crosses.
- `grass.js`, `trees.js`: blades round the camera, and pines, birches, heather, bracken and rushes, and the fallen trunk across the stream. From 52 m (`FEW`) a crown has half as many leaves, each a little larger, and so has every crown's shadow.
- `air.js`: the wind they all share. Gusts roll across the grass, it parts round people, explosions flatten it.
- `craters.js`: the holes grenades leave. The ground there is swapped for finer cells, so the hole is real: people walk through it, stones roll into it. `printOf` is the shape of one (bowl, lip, rays of earth, scorching, ash); what gets thrown out of it is `crater` in `combat.js`. Restarting puts the ground back.

## Getting about

Characters step up anything under 0.42 m (`STEP` in `src/kit/world.js`) and climb anything they can reach: walk up to it and jump. The hint
"Jump to climb" shows when there is a hold. Jumping toward an edge grabs it. They can't walk through stone, trees or each other, and wading is slower.

**Crouching**: C, or Y on a controller, puts him down on one knee, and again brings him up. On the move he stays bent low, at 2 m/s (`PROWL` in `locomotion.js`). Running always stands him up, and so do jumping, climbing, a jeep and a big gun. A wall that comes to his chest hides him then; those who don't know of him yet have to be much nearer to notice him (see Going unseen), and his aim is steadier, from the hip and through the scope. On a controller, holding X (or whichever of X and Y doesn't crouch) runs, as clicking the left stick does.

## Going unseen

All of this is in `src/assets/watch.js`, and only in the game, not in the workshop.

- **Being seen** (`SHOW`): down on one knee they have to be a good third nearer to make you out, nearer still if you don't move or a bush stands between. Running does the opposite. In front of a man counts most, behind his back hardly at all. In the dark, a fire close by or your own muzzle flash shows you up.
- **Being heard** (`STEPS`): bent low you make next to no noise, a walk carries a few metres, a run much further, and wading adds to it. A loud fight drowns some of it.
- **What they do** (`MOOD`): one who half notices something looks up. If there is more of it, he goes to see, looks about and goes back. One who knows there is trouble gets behind something with his gun up and keeps watch. After a while they settle.
- **How many come** (`UPROAR`): every shot and explosion adds to the noise, and it dies down when it is quiet. One pistol shot makes them look up. Rifle fire brings about a third of those who can leave their posts, and a machine gun nearly all. The rest hold where they are, and come later if it goes on.
- **From one to the next**: a man who has seen you shouts, and those in earshot come or take cover. One who sees another fighting does the same, and so does one who finds a body.
- **Explosions** say where they were, not who set them off. A couple of men run to look, and the others get down. So C4 set off from far away, or a mine, doesn't tell them where you are. Somebody close by does hear C4 land. A man killed that way before he knew of you counts as "Never knew".

## Heavy weapons

The rocket launcher is carried like any other gun (`rocket` in `GUNS`): one shot, then a slow reload, and what comes out of the back burns whoever stands there.
The mortar, the howitzer and the heavy machine gun stay where they are. Stand beside one and press the button that changes weapon to take it, and again (or jump) to leave.

- Mortar: the movement keys or the left stick lay it, sideways to turn it and forward or back for the range; Shift is quicker. A ring on the ground shows where the bomb will come down, with how far off that is; it lights up when somebody is inside it.
- Howitzer: it turns to where you look, as fast as its wheels can be cranked. If you take it with your back to where it points, the view swings round to it.
- Machine gun: it follows your eyes, all the way round, and fires for as long as you hold the trigger. The longer the burst, the wider it goes. How many rounds it has is `shells` where the map puts it down (`heavy`).
- The sandbags round them come apart. A grenade against them makes a gap, and farther off only takes the top ones (`blast` in `heavy.js`); what lay on a bag comes down after it. Those hit hard burst (`tear`), as stones do. What is left is mostly their sand, spilled over the ground (`spills.js`: patches that follow the ground, and grow when more runs into them), with a torn sack or a scrap here and there. Shots wear a bag down (`chip`): it leaks, and after about seven from the rifle it bursts (`TOUGH`). A jeep goes through them, at any speed, and knocks over a mortar or a machine gun that stands in its way, but not the howitzer (`ram`).
- `src/assets/heavy.js`: how they look, turn, and what is left when one is hit. `shells.js`: what they fire. `HEAVY` in `combat.js`: speed, reach, spread, wait and force.
- `src/play/spoils.js`: what the raiders make of guns nobody is at, and of launchers left lying about.
- `src/play/crew.js`: stepping up, laying, firing, leaving. How fast they turn is `CRANK` and `PACE` at the top.

## Vehicles

The four of the convoy. `src/assets/trucks.js` has how they look, `vehicles.js` how they drive, break and burn, and what each can take (`MADE`: `stout`, in grenades; `burns`, in seconds).

- They keep to the road until one of them can't go on, and faster once they are shot at. With its driver gone, or a grenade beside it, one runs off to the side until the rough ground or whatever stands there stops it (`VEER` and what follows it, `adrift`, `meet`). A thin tree goes down, a drum flies. The rest stop then.
- A driver at the wheel falls to one good burst (`FRAIL` in `src/game/convoy.js`), and stays slumped in his seat.
- A grenade right on the jeep cripples it and a second destroys it. A truck catches fire at the second, and is gone a while later or at the third. A near miss counts for less, bullets for very little, and those in the engine for more.
- The fuel truck goes up at once if a grenade hits the tank. Hit anywhere else, its cab catches fire, and the fire works its way back to the tank. About a dozen bullets in the tank set it alight too. What stands next to it is damaged as well.
- Men on board are hurt with it. The gunner on the jeep stays at his gun until it burns under him. The rest get down as soon as it stands still, and keep away from anything on fire.
- A wreck stays where it is and burns for the better part of a minute.

### A jeep to drive

`cars: [{ kind: 'jeep', at: [x, z], yaw }]` in a map's file stands one there that the player can take. The Hard Road has one just past the start. Stand beside it and press the button that changes weapon to get in, and again (or jump) to get out: it brakes first.

- Keys: W drives, S brakes and then reverses, A and D steer. Controller: R2 drives, L2 brakes and reverses, the left stick steers and drives as well. The view turns with it, and back to the front when you haven't looked about for a moment.
- He can't shoot while he drives. At the tail he climbs up to the gun instead, which is worked like any other heavy machine gun and has 240 rounds.
- It is old and slow: about 35 km/h on the road and 25 off it, and it takes its time, with a pause at each change of gear (`HIS` and `GEARS` in `vehicles.js`: speed, pull, brakes, lock, grip). Water slows it. Walls, boulders and thick trees stop it, thin trees, drums and sandbags give way, and off a ledge it flies.
- It climbs, slowly: off the road about 17 km/h up 15 degrees, 11 up 30, and 7 up 45 (`climb`). Steeper than about 46 degrees its tires lose hold (`clings`) and it is a matter of luck: at 50 it seldom gets up, and at 53 it slews round and goes over. A bank it can't get its nose up stops it dead (`steep`).
- It turns over (`topple`): along a slope of about 33 degrees, on a gentler one if he turns on it, too fast round a bend on uneven ground, off a jump, or from an explosion. It rolls from side to side for as long as the hill lets it. He is thrown out and a little hurt. Beside it, the button that changes weapon pushes it up again. How easily it goes is `MIDDLE`, how high its weight sits.
- An explosion throws it about (`toss`, `TOSS`): a grenade close beside it puts it on its side, one in front sends its nose up, and farther off it only jumps.
- Raiders hear it from far off and get out of the way. Those who don't are run down. They shoot at it, and at him in it.
- Damaged, it smokes and goes slower; then it catches fire, and there are some seconds left to get out before it blows up. If he is still in it, he lands beside it, hurt.
- Its engine is three recordings at different speeds, mixed by how fast it turns and how hard it pulls, with a fourth of everything on it rattling, louder on rough ground (`motor` in `combat.js`). `node scripts/engine.mjs` makes them. The rattle is all short bursts of noise: knocks that ring at a pitch of their own sound like a xylophone.
- `src/play/drive.js`: getting in and out (`createSeat`, which the gun uses too), the wheel and pedals, and running people down (`RAM`). `trail` in `chase.js` is the view.
- `npm run check` drives it along the map's road and into a wall both ways, sets off grenades by it and pushes it up again, and says if it gets stuck, turns over on the road or ends up inside something. It also drives it up made-up hills and through sandbags.

## C4 and mines

He sets out with three of each (`PACK` in `src/play/charges.js`), and there is one more of each with every box of grenades.

On a controller L1 goes round what he has of these: grenade, C4, the detonator (only while there is C4 out) and mine. L2 throws, lays or sets off whichever is picked (`extra`, `next` and `use` in `fight.js`). The helmet underlines it. Once all the C4 has gone off, the detonator gives way to C4 again. The D-pad still does each of them directly.

- **C4**: X, or left on the D-pad, tosses it where he looks, up to about nine metres. It stays on whatever it meets: the ground, a wall, the side of a truck, which takes it along. T, or right on the D-pad, sets off all of it, one after another.
- **Mine**: B, or up on the D-pad. He goes down on one knee and lays it in front of him. It is live after about a second (`ARM`), and then waits for a raider's boot or the wheel of his truck (`TREAD`, `WHEEL`). It doesn't go off under the player.
- An explosion close by sets off either. How strong they are is `DOES`; the map in the helmet shows where they lie. The raiders have none, and don't look out for them.

## Explosions

Everything that blows up goes through `explode(point, { harm, radius, power })` in `src/assets/combat.js`. A grenade is power 1; a weapon in `GUNS`
can have its own `power`, a barrel is 1.5, a rocket 2, a mortar bomb 2.7 and a howitzer's shell 4.4. It hurts people, then breaks whatever is in reach (`blast` in `field.js`):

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

## Things made of wood

`boards.js` has the roofs, sheds, fences, log piles and the mill wheel, a plank or a pole at a time; `src/maps/woodwork.js` builds them. Each piece knows what holds it
up and where along it: other pieces (`on`), stones and the ground. It needs something on both sides of its middle, so when a post is shot away or a wall is blown out,
whatever lay on that swings down from the end that is still held, and what lay on it follows. One that comes to rest with nothing under one side works loose and falls on (`shrug`).
Shots wear a piece down (`tough`), and so does a blow with a gun. Bullets and grenades meet a roof as it slopes (`plank` in `world.js`), but nobody bumps his head on it.
In a new map, look at the `firm` pieces after it is laid out: those are held up by nothing.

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
The recordings were made with ElevenLabs, in the flows "Game sound effects", "Game sound effects, part 2" (horn, flag, tick) and "Raider voices", which have more takes of each.
The `ru-` files are the raiders' lines, numbered by voice; `raider-cry` goes by voice too, and `CRIES` in `voices.js` says how many each has.
The `rifle` shots were made for the assault rifle. `ak`, `rpk`, `saw` (the M249), `makarov`, `heavy` (Mk 14 and SVD) and `magnum` are made from recordings that were already there.
The `rocket`, `shell`, `mortar`, `incoming`, `breech` and `crank` files, for the heavy weapons, are from "Game sound effects", and so are `mounted`, `brakes`, `hiss`, `tank-blast` and `engine`, for the convoy. The four `jeep-` files are not recordings: `scripts/engine.mjs` works them out.
The `pin` was made for the thrown grenade. `swing`, `punch`, `check`, `frag-knock`, `frag-soft`, `bolt` and `empty` were cut from recordings that were already there.
The `stone-thud`, `stone-knock`, `stone-crumble`, `rubble` and `collapse` files were cut from its `stone-fall`, `stone-break` and `debris`. `stone-fall` and `debris` are kept for that, and never played.

## Picture

`src/play/picture.js` draws the scene, then adds glow, sun shafts, sharpening and color. The Sun slider moves the light, haze and shadows together.

## Controller

`src/play/gamepad.js` reads any controller the browser can see. Stick speeds are at the top, then which button is where (`KNOWN`) and what each make calls them (`MAKES`): Nintendo
(8BitDo pads mostly show up as one), PlayStation, and Xbox for the rest. The screens and the helmet display use those names; `labels` is the list of what does what.

- A always hits with the gun and B always jumps, wherever the make has put them; on a PlayStation pad that is Circle and Cross. Y always crouches (Triangle on a PlayStation pad), and the last of the four runs while it is held. Everything else goes by position.
- R2 fires, R1 goes round the guns he carries or takes what is on the ground. L1 picks grenade, C4, detonator or mine, and L2 uses it. On the keyboard, Q changes guns and 1 to 3 go straight to one. On the D-pad, left tosses C4, right sets it off and up lays a mine.
- Clicking the right stick steadies the aim, clicking the left one runs. Running ends the steady aim, and the other way about.
- Start pauses, carries on, and starts whatever is waiting to be started. Select changes between first and third person, and so does down on the D-pad. At `/stage` Start goes back to the start and Select shows the list.
- In a menu A and B wait half a second when it comes up (`CALM`), so that a blow struck just then doesn't pick something.

`npm run check -- controller` plays with make-believe pads of eight kinds and says which button does the wrong thing. Run it after changing any of this.
