# Glowdrift Arena

A neon car game that runs in the browser on a phone, tablet or laptop.

**Play:** https://alvarocasado.github.io/neon-drift-arena/

Race three laps against three computer drivers, chase the ghost of your own best lap, fight them in one of five arenas, play car football, or take the place to yourself in free drive.

In the arena everyone fights everyone for three minutes. Shots, missiles and ramming take health. An empty health bar is a knockout, the car is back three seconds later, and the most knockouts wins.

Football is two against two in the stadium: you and a computer team mate against two computer drivers. Push the ball into the pink goal with your car, or fire at it. There are no power-ups. The most goals in three minutes wins, and after a draw the next goal does.

A goal is shown again in slow motion from the side of the pitch, and so is the last knockout when a fight is over. A tap, Space or a button on the phone joystick skips it. With friends everyone can skip their own, and the kick-off comes at the same time for all.

The game speaks in pictures, so it needs no translation: only the names of places, cars and drivers are words. The question mark on the start screen shows how to play. The start screen has Race, Ghost, Arena, Football and Free drive. A race and Ghost then ask for a map, a fight for an arena, and all five ask for a car. The maps are City Loop, three along Miami Beach at night, and a glowing swamp. Ocean Sprint is fast, Palm Twist is full of bends, Sunset Bridge crosses over itself, and Glow Glades has long bends to slide through. The game keeps your best times for each. The card with the calendar is the road of the day.

## The road of the day

Every day has a road of its own, made by the game from the date, so everyone gets the same one. City, beach and swamp take turns. At midnight there is a new one, and your best time and ghost start afresh. A friend you invite gets the road of your device, also when it is already tomorrow where they are.

## Ghost

You are alone on the map with a see-through copy of your car that drives your best lap there. A run-up before the line lets all three laps start at full speed, and the only power-up is nitro. While you drive you see how many seconds you are ahead (−) or behind (+). A quicker lap becomes the new ghost at once, so the next lap is against that one. The first time on a map there is no ghost yet, unless you have raced there: the second and third lap of a race count too. Your ghosts stay on your device. With friends or a second player, Ghost is a normal race.

## Stars

A race or a fight gives three stars for the first place, two for the second and one for the third. A football match gives three for a win and one for a defeat. Every day another race map has a gold star on its card: the first race you win there that day gives three stars more. Stars unlock five colours for the car and five light trails, which you pick under the cars. They only change the look. In football your car has the colour of your team. Ghost, free drive and games with friends give no stars, but friends do see your colour and trail.

## Controls

| | Touch | Keyboard |
| --- | --- | --- |
| Steer | Left thumb | Left and right arrows, or A and D |
| Accelerate | Automatic | Up arrow or W |
| Brake, then reverse | Brake button | Down arrow or S |
| Fire | Fire button. A thumb between Fire and Boost presses both | Space |
| Boost | Boost button | Shift |
| Use a power-up | The button with its picture | E or Enter |
| Change view | Button at the top | C |
| Pause | Button at the top | Esc or P |
| Music and sound, only sound, or silent | The button with the note, also in the pause menu | |
| Restart, or exit to the start screen | In the pause menu | R restarts |

To drift, brake while you turn, let go of the brake, and keep steering into the slide. Straighten up to leave it. Boost refills as you drive, about twice as fast while drifting. Hold a drift for 0.7 seconds or more and you get extra boost when you come out of it: the longer the drift, the bigger the glow and the more you get. It can go over a full meter, which shows in pink. A crash or a hit loses it. A shot slows a car and shoves it aside.

Drive over a glowing sign to pick up a power-up. You hold one at a time.

- Nitro: a short burst of extra speed
- Shield: takes the next hit, then breaks
- Missile: follows the road to the next car ahead
- Oil: a slick behind you that makes cars slide
- EMP: a shock wave that scrambles nearby cars for two seconds

## Play with friends

Press the button with **two people** and let up to three friends scan the QR code, or send them the link. They pick a car on their own phone, tablet or laptop, and drive in whatever you start: a race, a fight, football or free drive. In football the first friend is on your team. Computer drivers take the empty places, and take over for a friend who leaves. Your device runs the game, so keep it open. Everyone needs internet, and some strict networks block the connection between devices. Games with friends don't count for your best times or for how good the drivers are.

## Use a phone as the joystick

Open the game on a tablet or laptop, press the button with the **gamepad** and scan the QR code with the phone. Two players can share the big screen: the second phone scans the same code, and the screen is split. The first phone works the menus, colours and trails, and each player picks a car on their own phone. A computer driver takes over while a phone is away. All devices need internet to find each other, and it works best with both on the same wifi. The keyboard keeps working.

The phone remembers the screen. The next time the game is open on both, the phone's start screen shows a button with the **tablet or laptop and the gamepad**: one tap and it is the joystick again. The cross beside it forgets that screen. On the big screen, the button with the **gamepad and a cross** under the QR code forgets all phones. Safari and an app on the home screen remember separately. The QR code opens Safari, so in the app press the gamepad button and type the code once.

## Install it

- **iPhone and iPad:** open the link in Safari, tap Share, then Add to Home Screen.
- **Mac:** in Safari choose File, then Add to Dock. In Chrome use the install icon in the address bar.

After the first visit it also opens without internet.

## The CrazyGames copy

`node tools/crazygames.mjs` puts a copy for CrazyGames in `dist/crazygames`. It has no install, offline copy, friends or phone joystick, and a newcomer drives after one click. `src/portal.js` talks to the CrazyGames SDK.

## Working on it

There is no build step. Serve the folder with any static server, for example `python3 -m http.server`, and open it. GitHub Pages publishes the `main` branch as it is.

The game was called Neon Drift Arena until December 2026. Its address, the saved settings (`neon-drift-…`) and the phone codes keep that name, so nothing anyone has stops working.

- `src/car.js`: how the car drives and drifts. The numbers to tune are at the top.
- `src/arenas.js`: the five arenas as lists: walls, blocks, loose things, pick-ups and starting places. Free drive uses the first.
- `src/arena.js`: builds an arena, and finds the way round what stands in it
- `src/stages.js`: how the Miami arenas look: the stadium, the port, the rooftop and the art deco street
- `src/fight.js`: the rules of arena mode: health, ramming, knockouts and the clock. The numbers to tune are at the top.
- `src/hunter.js`: the computer drivers in arena mode. How you did in earlier fights sets how good they are.
- `src/football.js`: the pitch, the ball and the rules of car football. The numbers to tune are at the top.
- `src/kicker.js`: the computer drivers in football, your team mate among them. How you did in earlier matches sets how good they are.
- `src/ball.js`: how the ball, the goals and the arrow look
- `src/maps.js`: the five maps. Each is a list of points the road runs through, with its pick-up spots, look and lap times.
- `src/daily.js`: makes the map of the day, and decides what a good road is (`LIMITS`). It tries shapes until one passes, and the tests check two years of them. All devices must get the same road, so it and `src/curve.js` only use sums, products and square roots. After a change that gives other roads, raise `VERSION` in `src/party.js`.
- `src/curve.js`: the smooth line through the points of a map
- `src/track.js`: turns a map into a road with walls, and tells where on it a car is. A bridge is only drawn high: the cars drive on flat ground, and those on it and under it can't touch.
- `src/lap.js`: writes down your best lap on a map and lets the ghost drive it again. A lap that doesn't fit the road, for example after the map changed, is ignored.
- `src/driver.js`: the computer drivers in a race. They follow a level set by your last five races, the newest counting most (your first race adjusts lap by lap). If a map or the car changes, measure the map's `laps` again (see below). For the road of the day `lapsOf` works them out, within 5% of measured ones.
- `src/weapons.js`: the gun and the boost. The numbers to tune are at the top.
- `src/powerups.js`: the pick-ups and what each does. The numbers to tune are at the top.
- `src/vehicles.js`: the four vehicles, as lists of points. They are our own designs, and they all drive the same.
- `src/cars.js`: builds the vehicles from those points, with their glow, flames and shield
- `src/sound.js`: all the sound effects, made from waves and noise
- `src/songs.js`: the music, written down as notes: one song for the menu, one for each kind of race map, one for the arenas and one for football. They are our own.
- `src/synth.js`: turns a song into sound, about a second of work, which `src/band.js` does in a worker so the game doesn't stutter
- `src/music.js`: plays the song that belongs to the place, muffled in the pause menu and faster at the end of a game
- `src/awake.js`: keeps the screen on while playing
- `src/cheer.js`: the paper that flies when you win. How the screens move is at the end of `style.css`.
- `src/sim.js`: the game and race rules without any drawing
- `src/replay.js`: the slow-motion replays: what is kept of the last seconds, where the camera stands and how slow it goes. The game goes on underneath, so `cheer` in `src/football.js` has to be long enough for one.
- `src/party.js`: friends who join from their own devices: the invitation, who sits where, and what is sent when. Raise `VERSION` there when the messages change.
- `src/net.js`: packs the game for the friends' devices, and keeps their copies in line with it. A friend's own car answers at once and is nudged to where the game has it.
- Anyone can send a link with a code in it, so nothing that arrives from another device is trusted: `readRound` and `readGame` in `src/net.js` check what a friend's device is told, `readInput` what it sends. A new field in a message needs a check there too.
- The first lines of both pages list where scripts and connections may come from (a content security policy). After changing the script inside `index.html`, run the tests: they give the new `sha256` to put there.
- `src/hud.js`: what you see while driving, the results and your best scores
- `src/icons.js`: every picture in the menus and while driving. `fill` puts pictures and texts in an element, and `data-icon` in the pages does the same for one picture. Give a button without a text an `aria-label`, which screen readers say.
- `src/rewards.js`: the stars, and the colours and trails they unlock. To add one, add it to `PAINTS` or `TRAILS` with the stars it takes. Also the map of the day.
- `src/help.js`: how to play, in pictures
- `src/menu.js`: the carousels in the menu, what is drawn on their cards, and the colours and trails. The steps of the menu are in `src/main.js`.
- `src/view.js`: puts the picture together, and both cameras. `src/scenery.js` has the roads, the bridge and the city, `src/beach.js` Miami Beach at night with its made-up hotels, `src/glades.js` the glowing swamp, `src/effects.js` what comes and goes (shots, trails, smoke, power-ups), and `src/paint.js` the colours and glowing materials they share.
- `src/math.js`, `src/page.js`: small helpers
- `src/input.js`: touch and keyboard
- `src/remote.js` and `joystick/`: the game's end and the phones' end of the joystick. `MOST` in `src/remote.js` is how many phones can play. `src/finder.js` lets a phone find the screens it knows: each waits under a long code of its own, and only once a phone has been paired. `src/link.js` is what they share, and `src/screen.js` checks what a phone is told to show.
- `sw.js`: offline copy. Add new files to its list.
- `vendor/`: Three.js 0.188.0 (MIT), Rapier 0.21.0 (Apache 2.0), PeerJS (MIT) and qrcode-generator (MIT)

**To add a map:** give it points, pick-up spots and a look in `src/maps.js`, run `node tools/measure-laps.mjs <map id>`, copy its line in as `laps`, and run the tests. They check that the road is sound and that all four cars finish.

**To add an arena:** describe it in `src/arenas.js`, give it a look in `src/stages.js`, and run the tests. They check that every start is in the open, that a driver can reach every pick-up, and that a whole fight ends with nobody stuck.

Run the tests with `node --test`.
