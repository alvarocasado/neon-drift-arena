# Daily Track Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One extra card among the race maps whose road has a new generated shape every day.

**Architecture:** `src/daily.js` turns a day number into a map like those in `src/maps.js`. `trackOf` builds it by its id (`day-20816`), so race, ghost, friends and scenery need no special cases. The road curve moves to `src/curve.js`, which both use.

**Tech Stack:** plain ES modules, Three.js, Rapier, `node --test`. No build step.

**Spec:** `docs/superpowers/specs/2026-12-29-daily-track-design.md`

## Global Constraints

- Shapes use only sums, products, divisions and square roots, on points rounded to whole metres. No sine, `hypot` or `**`.
- Length 850 to 1,050 m, at least 21 m between two parts of the road, no bend tighter than the tightest on the five maps, no bridge.
- Pictures and numbers on screen, no words. Buttons get an English `aria-label`.
- The daily star stays with the five maps in `MAPS`, so the daily map is not in that list.
- Nothing from another device is trusted.

## Review Focus

- Midnight while the menu is open: the card, its drawing and the place behind it move on together (Task 3).
- Yesterday's ghost or best time on the device: ignored, never driven on today's road (Task 3).
- A friend in another time zone: gets the host's road (Task 4).
- A message with an odd place (`day-1e9`, `day--1`, `day-20816x`): refused (Task 4).
- A device whose clock is far off: still gives a sound road (Task 1).

### Task 1: A road for every day

**Files:** create `src/curve.js`, `src/daily.js`, `test/daily.test.mjs`; modify `src/track.js`, `sw.js`.

**Produces:** `curve(points) -> { list, length, gap }`, `bends(at, count, step = 3) -> number[]`; `dayOf(date) -> number`, `idOf(day) -> string`, `dayIn(id) -> number | null`, `dailyMap(day) -> map`. `trackOf(id)` also takes a daily id.

- [ ] Tests: the same day twice gives equal maps; 730 days from 2026-12-29 all meet the limits above, differ from each other, and take the settings in turn; days 0 and 40000 are sound; `dayIn` gives null for every odd id.
- [ ] Shape: grow a block of squares without holes or corners that only touch, follow its outline, move every point a little, turn it all, round, check, and try again. The start is in the middle of the longest straight.
- [ ] Test: on 12 days, four in each setting, everyone finishes a race within `ROAD + 0.3` of the middle.
- [ ] Run `node --test test/daily.test.mjs test/maps.test.mjs`, then commit.

### Task 2: Rivals that fit the road

**Files:** modify `src/driver.js`, `src/sim.js`, `tools/measure-laps.mjs`; test in `test/daily.test.mjs`.

**Produces:** `lapsOf(track) -> number[14]`, falling, used where a track has no `laps`.

- [ ] Test: within 5% of the measured `laps` of all five maps at every level, and of laps measured on a sample of days.
- [ ] Commit.

### Task 3: The card, best time and ghost of the day

**Files:** modify `src/daily.js`, `src/icons.js`, `src/menu.js`, `src/hud.js`, `src/main.js`.

**Produces:** `slotOf(map) -> 'daily' | map`; `ofDay(map, saved) -> saved | null`, null when `saved.day` is another day; `stamp(map, value) -> value` with `day` added on a daily map. Carousel: `redraw(item)`.

- [ ] Tests for the three functions. One slot on the device holds the newest day, so older ones are overwritten.
- [ ] The card comes first; a new player still starts on City Loop. `neon-drift-map` holds `daily`, so the choice lasts past midnight.
- [ ] `newDay()` in `src/main.js` runs whenever a menu opens or the page comes back, never during a race.
- [ ] Check in a browser with a changed clock: today, past midnight in the menu, past midnight in a race. Commit.

### Task 4: Friends

**Files:** modify `src/daily.js`, `src/party.js`; test in `test/daily.test.mjs`.

**Produces:** `isNear(id, now = new Date()) -> boolean`: a daily id within two days of this device's date. `VERSION` in `src/party.js` becomes 3.

- [ ] Tests: yesterday, today and tomorrow are fine; three days off and odd ids are not. Commit.

### Task 5: Finish

- [ ] README; whole test suite; pictures of a race in each setting and of the menu; a game with a friend in two browsers; a fresh reviewer on the whole branch; pull request.
