// Friends who play along from their own devices. One device invites and runs the game, up to three others join by its link.
// Everything is sent as it is now, many times a second, so a message that gets lost doesn't matter.
import { ARENAS } from './arenas.js';
import { LONG, PARTY, cleanCode, drawQr, loadScript, newCode, peerOptions, testPort } from './link.js';
import { isNear } from './daily.js';
import { MAPS } from './maps.js';
import { createGuest, createHost, packInput, readRound } from './net.js';
import { $, tab } from './page.js';
import { isLook } from './rewards.js';
import { CARS } from './vehicles.js';
import { BUSY, fill, pic, slots } from './icons.js';

const VERSION = 3;       // raise it when the messages change, so devices with different copies of the game don't play together
const CODE_KEY = 'neon-drift-party', ME_KEY = 'neon-drift-me';
const MOST = 3;          // friends
const EACH = 1000 / 31;  // ms between two pictures of the game
const CALM = 250;        // and between two signs of life when nobody drives
const SILENCE = 4000;    // ms without a word before someone counts as gone
const BEHIND = 60;       // pictures of the game a friend's device keeps while it can't show them
const PLACES = ['arena', 'pitch', ...MAPS.map(({ id }) => id), ...ARENAS.map(({ id }) => id)];

// onFriends: someone came or went. The others are for a friend's device: onStatus says how it stands before a game,
// onRound starts one, and onMode follows the other device to the menu, into a pause and back.
export function createParty({ onFriends, onStatus, onRound, onMode }) {
  const joining = document.documentElement.dataset.portal ? '' : cleanCode(new URLSearchParams(location.search).get('join'), LONG);
  const party = { guest: joining.length === LONG, size: 0, look: [0, 0, 0], cars: [], invite, join, leave, gather, begin, now, stepped, tell, follow, send };
  let peer = null, code = '', mode = 'menu', net = null, sent = 0;

  // The device that invites
  let friends = [], round = 0, seats = null, playing = null;
  const link = () => {
    const url = new URL(location.href.split(/[?#]/)[0]);
    url.searchParams.set('join', code);
    if (testPort) url.searchParams.set('ps', testPort);
    return url.href;
  };
  const count = () => {
    party.size = friends.length;
    fill($('joined'), slots('you', friends.length, MOST));
    onFriends();
  };

  async function invite() {
    if (peer && !peer.destroyed) { if (peer.disconnected) peer.reconnect(); return; }
    fill($('joined'), BUSY);
    try {
      await Promise.all([loadScript('vendor/peerjs.min.js'), loadScript('vendor/qrcode.js')]);
      meet();
    } catch { fill($('joined'), pic('lost')); }
  }

  function meet() {
    code ||= tab.get(CODE_KEY) ?? '';
    if (code.length !== LONG) code = newCode(LONG);
    tab.set(CODE_KEY, code);
    const p = peer = new window.Peer(PARTY + code, peerOptions);
    p.on('open', () => {
      drawQr($('partyQr'), link());
      $('share').hidden = !navigator.share && !navigator.clipboard;
      count();
    });
    p.on('connection', (c) => {
      c.on('data', (m) => hear(c, m));
      c.on('close', () => { const f = friends.find((o) => o.c === c); if (f) lose(f); });
    });
    p.on('disconnected', () => setTimeout(() => { if (p === peer && !p.destroyed && p.disconnected) p.reconnect(); }, 1500));
    p.on('error', (e) => {
      if (p !== peer) return;
      if (e.type === 'unavailable-id') { // our own code can stay taken for a moment after a reload
        p.destroy();
        code = '';
        tab.remove(CODE_KEY);
        meet();
      } else if (!friends.length) fill($('joined'), BUSY, pic('lost'));
    });
  }

  $('share').onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Glowdrift Arena', text: 'Join my game', url: link() });
      else { await navigator.clipboard.writeText(link()); fill($('share'), pic('check')); setTimeout(() => fill($('share'), pic('share')), 1500); }
    } catch { /* closed without sending */ }
  };

  function hear(c, m) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || m.id.length > 40) return;
    let f = friends.find((o) => o.id === m.id);
    if (m.v !== VERSION) return c.send({ v: VERSION });
    if (m.bye) return f && lose(f);
    if (!f) {
      if (friends.some((o) => o.c === c)) return; // one connection is one friend
      if (friends.length >= MOST) return c.send({ v: VERSION, full: true });
      f = { id: m.id, c, look: [0, 0, 0] };
      friends.push(f);
      count();
    }
    f.c = c;
    f.heard = performance.now();
    if (isLook(m.look)) f.look = m.look;
    const seat = seats?.indexOf(f.id) ?? -1;
    if (seat < 0 || !playing || m.round !== round) return;
    playing.bySeat[seat].human = true; // also when it was away for a while
    if (Number.isFinite(m.n)) net.hear(seat, m.n, m.i);
  }

  function lose(f) {
    friends = friends.filter((o) => o !== f);
    const seat = seats?.indexOf(f.id) ?? -1;
    if (seat > 0 && playing) playing.bySeat[seat].human = false; // a computer driver takes over
    count();
  }

  // Before a game: who sits where, and in what. mine: the looks of those who play on this device, one or more. Two in the same colour get different ones, and the computer drivers take what is left.
  function gather(mine) {
    const others = friends.slice(0, 4 - mine.length);
    seats = [...mine.map(() => null), ...others.map((f) => f.id)];
    const looks = [...mine, ...others.map((f) => f.look)], picked = looks.map(([car]) => car), colors = [];
    for (let i = 0; i < 4; i++) {
      picked[i] ??= CARS.findIndex((_, n) => !picked.includes(n));
      if (picked[i] < 0) picked[i] = i;
    }
    for (const [i, car] of picked.entries()) {
      const color = looks[i]?.[1] ?? car;
      colors.push(!colors.includes(color) ? color : !colors.includes(car) ? car : CARS.findIndex((_, n) => !colors.includes(n) && !picked.includes(n)));
    }
    colors.forEach((c, i) => { if (c < 0) colors[i] = CARS.findIndex((_, n) => !colors.includes(n)); });
    party.cars = picked.map((car, i) => [car, colors[i], looks[i]?.[2] ?? 0]);
    round = Math.floor(Math.random() * 1e9);
    return { humans: seats.map(() => true), seat: 0, ghost: false, locals: mine.length };
  }

  // A friend's device
  let host = null, heard = 0, inbox = [], current = null, began = -1e9, me = '';
  async function join() {
    me = tab.get(ME_KEY) ?? newCode() + newCode();
    tab.set(ME_KEY, me);
    onStatus('connecting');
    connect();
    setInterval(() => {
      const quiet = performance.now() - heard;
      if (document.hidden || host === 'over') return;
      if (quiet > SILENCE && host?.open !== undefined) say('lost');
      if (quiet > (host?.open ? SILENCE : 9000)) connect();
    }, 500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && performance.now() - heard > 2500) connect(); });
  }

  const say = (next) => {
    if (next === 'lost') onStatus('looking');
    if (next === 'lost' && !current) return;
    onMode(next);
  };

  async function connect() {
    heard = performance.now();
    try { await loadScript('vendor/peerjs.min.js'); } catch { return onStatus('offline'); }
    peer?.destroy();
    const p = peer = new window.Peer(peerOptions);
    p.on('open', () => {
      if (p !== peer) return;
      const c = host = p.connect(PARTY + joining, { reliable: false, serialization: 'json' });
      c.on('open', () => { if (c === host) { heard = performance.now(); hello(); } });
      c.on('data', (m) => { if (c === host) listen(m); });
    });
    p.on('error', (e) => { if (p === peer) onStatus(e.type === 'peer-unavailable' ? 'looking' : 'connecting'); });
  }

  const hello = (more) => { if (host?.open) host.send({ v: VERSION, id: me, look: party.look, ...more }); };

  function listen(m) {
    if (!m || typeof m !== 'object') return;
    if (m.v !== VERSION || m.full) {
      onStatus(m.full ? 'full' : 'reload');
      peer.destroy();
      host = 'over';
      return;
    }
    heard = performance.now();
    if (m.mode === 'menu' || !(m.seat > 0)) { // or a game that began before you came
      current = null;
      onStatus('waiting');
      return onMode('menu');
    }
    if (m.round !== current) {
      const next = (PLACES.includes(m.place) || isNear(m.place)) && readRound(m, isLook);
      if (!next || heard - began < 1000) return; // building a place takes a while, so not many times a second
      began = heard;
      current = m.round;
      inbox = [];
      party.cars = next.cars;
      onRound(m.place, { humans: next.humans, seat: next.seat, ghost: true });
    }
    if (m.game) inbox.push(m.game);
    if (inbox.length > BEHIND) inbox.shift();
    if (m.mode === 'driving' || m.mode === 'paused') say(m.mode);
  }

  // Both sides
  function begin(sim) { playing = sim; net = sim.ghost ? createGuest(sim) : createHost(sim); }
  function now(next) { mode = next; sent = 0; if (next === 'menu' && !party.guest) { playing = net = seats = null; } }
  function stepped() { net?.stepped(); }
  function tell(event) { if (net && friends.length && !party.guest) net.tell(event); }
  function follow() { return party.guest && net ? inbox.splice(0).flatMap((m) => net.follow(m)) : []; }

  function send(drive) {
    const time = performance.now();
    if (party.guest) {
      if (time - sent < (net && current ? 15 : CALM)) return;
      sent = time;
      hello(net && current ? { round: current, n: net.steps, i: packInput(drive) } : {});
    } else if (friends.length) {
      if (time - sent < (mode === 'driving' ? EACH - 4 : CALM)) return;
      sent = time;
      for (const f of friends.filter((o) => time - o.heard > SILENCE)) lose(f);
      const all = { v: VERSION, mode, round, place: playing?.place, humans: playing?.party.humans, cars: party.cars, game: net?.pack() };
      for (const f of friends) if (f.c.open) f.c.send({ ...all, seat: seats?.indexOf(f.id) ?? -1 });
    }
  }

  function leave() {
    if (party.guest) hello({ bye: true });
    peer?.destroy();
    peer = null;
    friends = [];
    count();
  }
  return party;
}
