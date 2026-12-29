# Daily track: design

Status: waiting for approval. Size: a small change (one new file, small edits to the menu, results and friends code).

## Intent

A reason to come back tomorrow: one extra card among the race maps, whose road has a new shape every day. Barriers, scenery and rules are the ones the game already has.

## Decided with the owner

- One extra card among the race maps. No new menu item.
- The shape is generated automatically and changes daily.
- The daily star keeps moving between the five fixed maps.
- Also in: the same track for everyone, only good roads, fair rivals, a different setting each day, and a fresh best time and ghost each day.

## What the player sees

- The card shows today's road as a small drawing, a calendar icon with the day of the month as its name, and today's best time.
- It works in Race and Ghost, alone, with a second player on the same screen, and with friends.
- At midnight on the player's device the card changes. A race that has started is finished on its own track.
- Yesterday's track is gone, with its best time and ghost.
- Races bring the usual 3, 2 or 1 stars. The daily bonus star never lands on this card.

## Approaches

1. **Grow a new loop from the date, check it, and try again if it is bad (chosen, builder's call).** Endless, truly new shapes and no server. The checks must be strict.
2. Bend the five existing maps. Safest, but the days would soon look alike.
3. Prepare a long list of tracks in advance. Every track is known to be good, but the list runs out and it is not really generated.

## How it works

- New file `src/daily.js`: the day number (as `goalOf` in `src/rewards.js` counts it) seeds the generator, which returns a map in the same form as those in `src/maps.js`. Its id holds the day, such as `day-20816`.
- **Same everywhere.** Points are rounded to whole metres, and choosing and checking a shape uses only sums, products and square roots, because browsers may differ in the last digits of sines and cosines.
- **Good roads.** A shape is kept only if it is 850 to 1,050 m long (close to the current maps), fits the ground, never comes within 21 m of itself, has no bend tighter than the tightest on the current maps, and has a straight long enough for the start grid. No bridges at first.
- **Setting.** City, beach and swamp in turn. On the beach, the shore follows from the easternmost point of the road.
- **Power-ups and loose things** go at shares of the lap like those of the current maps, with loose things at bends.
- **Rivals.** The 14 lap times that set the drivers' level are estimated from the racing line and the speeds the drivers plan. A first rough estimate was up to 20% off on the current maps. The goal is within 5%. If tuning can't reach that, the game measures the lap in small steps while the card is shown.
- **Best time and ghost** are kept for one day only; older ones are deleted.
- **Friends.** The host sends the day. A friend's device accepts only a whole number within two days of its own date, so a stranger can't make it build anything else. The message version goes up, so an older copy asks to reload.

## Not in this change

Online rankings, an archive of past tracks, bridges, and tracks for arenas or football.

## What would make it a failure

A day with a bad or impossible track, two friends on different roads, or rivals that are suddenly far too easy or too hard.

## Checks before it goes live

- Every day of the next two years gives a sound road, by the same test the current maps pass.
- On a sample of days in all three settings, all four cars finish a race without leaving the road.
- The estimated lap times are within 5% of measured ones, on the current maps and on the sample.
- The change of day, the friends' message and the deletion of old times each have a test.
- One pull request, merged only on the owner's word. The CrazyGames upload needs a new zip afterwards, before 2027-01-10.
