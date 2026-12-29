// Plays the songs. A worker makes the samples of each when it is first needed, and the song then runs in a loop by itself.
// Without workers, or when one fails, the game simply has no music.
const LEVEL = 0.5, OPEN = 14000, FAR = 520; // FAR: how muffled it is in the pause menu, before the start and in a replay

export function createMusic(ctx, out) {
  const ready = new Map(), filter = ctx.createBiquadFilter();
  let worker = null, broken = false, wanted = null, now = null; // now: the song you hear
  filter.type = 'lowpass';
  filter.frequency.value = OPEN;
  filter.connect(out);

  const make = (name) => {
    if (broken || ready.has(name)) return;
    for (const old of ready.keys()) if (old !== 'menu' && old !== now?.name && old !== wanted) ready.delete(old); // they are big
    ready.set(name, null);
    try {
      if (!worker) {
        worker = new Worker(new URL('./band.js', import.meta.url), { type: 'module' });
        worker.onerror = () => { broken = true; };
        worker.onmessage = ({ data: { name, rate, sides } }) => {
          if (!ready.has(name)) return;
          const buffer = ctx.createBuffer(2, sides[0].length, rate);
          sides.forEach((side, i) => buffer.copyToChannel(side, i));
          ready.set(name, buffer);
        };
      }
      worker.postMessage(name);
    } catch { broken = true; }
  };

  const stop = () => {
    const { from, gain } = now;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    from.stop(ctx.currentTime + 1);
    now = null;
  };

  return {
    // Called every frame. name: null for no music. far: muffled. fast: a little quicker and higher. soon: a song to have ready.
    play(name, { far = false, fast = false, soon = null } = {}) {
      wanted = name;
      if (now && now.name !== name) stop();
      if (!name) return;
      make(name);
      if (soon && ready.get(name)) make(soon);
      if (!now && ready.get(name)) {
        const from = ctx.createBufferSource(), gain = ctx.createGain();
        from.buffer = ready.get(name);
        from.loop = true;
        gain.gain.value = 0;
        gain.gain.setTargetAtTime(LEVEL, ctx.currentTime, 0.15);
        from.connect(gain).connect(filter);
        from.start();
        now = { name, from, gain, far: null, fast: false };
      }
      if (!now) return;
      if (now.far !== far) { now.far = far; filter.frequency.setTargetAtTime(far ? FAR : OPEN, ctx.currentTime, 0.12); }
      if (now.fast !== fast) { now.fast = fast; now.from.playbackRate.setTargetAtTime(fast ? 2 ** (1 / 12) : 1, ctx.currentTime, 0.2); }
    },
    get now() { return now?.name ?? null; },
  };
}
