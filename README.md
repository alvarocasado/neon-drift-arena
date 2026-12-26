# Neon Drift Arena

A neon car game that runs in the browser on a phone, tablet or laptop.

**Play:** https://alvarocasado.github.io/neon-drift-arena/

Race three laps against three computer drivers, or take the arena to yourself in free drive.

## Controls

| | Touch | Keyboard |
| --- | --- | --- |
| Steer | Left thumb | Left and right arrows, or A and D |
| Accelerate | Automatic | Up arrow or W |
| Brake, then reverse | Brake button | Down arrow or S |
| Fire | Fire button | Space |
| Boost | Boost button | Shift |
| Use a power-up | The button with its name | E or Enter |
| Change view | Button at the top | C |
| Pause | Button at the top | Esc or P |
| Restart, or exit to the start screen | In the pause menu | R restarts |

To drift, brake while you turn, let go of the brake, and keep steering into the slide. Straighten up to leave it. Boost refills as you drive, about twice as fast while drifting. A shot slows a car and shoves it aside.

Drive over a glowing sign to pick up a power-up. You hold one at a time.

- Nitro: a short burst of extra speed
- Shield: takes the next hit, then breaks
- Missile: follows the road to the next car ahead
- Oil: a slick behind you that makes cars slide
- EMP: a shock wave that scrambles nearby cars for two seconds

## Use a phone as the joystick

Open the game on a tablet or laptop, press **Use phone as joystick** and scan the QR code with the phone. Both need internet to find each other, and it works best with both on the same wifi. The keyboard keeps working.

## Install it

- **iPhone and iPad:** open the link in Safari, tap Share, then Add to Home Screen.
- **Mac:** in Safari choose File, then Add to Dock. In Chrome use the install icon in the address bar.

After the first visit it also opens without internet.

## Working on it

There is no build step. Serve the folder with any static server, for example `python3 -m http.server`, and open it. GitHub Pages publishes the `main` branch as it is.

- `src/car.js`: how the car drives and drifts. The numbers to tune are at the top.
- `src/arena.js`: the free drive arena
- `src/track.js`: the race track. Its shape is the list of points at the top.
- `src/driver.js`: the computer drivers. They follow a level set by your last five races, the newest counting most (your first race adjusts lap by lap). If the track or car changes, measure `LAPS_AT` again.
- `src/weapons.js`: the gun and the boost. The numbers to tune are at the top.
- `src/powerups.js`: the pick-ups and what each does. The numbers to tune are at the top.
- `src/vehicles.js`: the four vehicles, as lists of points. They are our own designs, and they all drive the same.
- `src/cars.js`: builds the vehicles from those points, with their glow, flames and shield
- `src/sound.js`: all the sound, made from waves and noise
- `src/awake.js`: keeps the screen on while playing
- `src/sim.js`: the game and race rules without any drawing
- `src/hud.js`: race information, map and results
- `src/view.js`: puts the picture together, and both cameras. `src/scenery.js` has the places and the city, `src/effects.js` what comes and goes (shots, trails, smoke, power-ups), and `src/paint.js` the colours and glowing materials they share.
- `src/math.js`, `src/page.js`: small helpers
- `src/input.js`: touch and keyboard
- `src/remote.js` and `joystick/`: the game's end and the phone's end of the joystick. `src/link.js` is what they share.
- `sw.js`: offline copy. Add new files to its list.
- `vendor/`: Three.js 0.188.0 (MIT), Rapier 0.21.0 (Apache 2.0), PeerJS (MIT) and qrcode-generator (MIT)

Run the tests with `node --test`.
