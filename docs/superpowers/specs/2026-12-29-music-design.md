# Music: design

Status: Alvaro asked for original neon-style music on 2026-12-29, and listens before it goes live. The details below are the builder's calls.

## What the player hears

- Six original songs: the menu, the three kinds of race map (city, beach, swamp), the arenas, and football. The road of the day has the song of its setting, and free drive that of the beach.
- Muffled in the pause menu, during the countdown and in a replay. A little faster in the last lap, and in the last half minute of a fight or a match. Ghost mode never speeds up.
- No new button. The sound button now has three positions: music and sound (note), only sound (speaker), silent (crossed out). Whoever had silence keeps it.
- Silence while the game is in the background, and when CrazyGames asks for it.

## Approaches

1. **Write the songs as notes and make the samples on the device, in a worker (chosen).** Nothing to download, no rights of others, the same on every device, and playing costs nothing as the finished song simply loops.
2. Audio files: about 7 MB more to download, over three times today's CrazyGames copy.
3. Play every note live with Web Audio: starts at once, but it stutters when the game is busy building a place.

Cost of the choice: about a second of work before a song starts the first time, and 15 to 21 MB of memory for each of the two songs that are kept.
