import RAPIER from '../vendor/rapier.mjs';
import { keepAwake } from './awake.js';
import { cheer } from './cheer.js';
import { LAPS, STEP, createSim } from './sim.js';
import { createView } from './view.js';
import { auto, createInput, blockZoom, onPress } from './input.js';
import { createFinder } from './finder.js';
import { createHud } from './hud.js';
import { JOIN_KEY, testPort } from './link.js';
import { createRemote } from './remote.js';
import { REPLAY, createReplay } from './replay.js';
import { ARENAS } from './arenas.js';
import { TEAMS } from './football.js';
import { MAPS } from './maps.js';
import { dailyMap, dayOf, slotOf } from './daily.js';
import { isTrial, mapOf, trialOf } from './lap.js';
import { MODES, createCarousel, createDot, drawArena, drawLooks, drawRoad, drawSteps, nameOf } from './menu.js';
import { drawHelp } from './help.js';
import { BUSY, dress, fill, icon, pic } from './icons.js';
import { turnTo } from './math.js';
import { calm, rainbow } from './paint.js';
import { $, kept, tab } from './page.js';
import { createParty } from './party.js';
import { createPortal } from './portal.js';
import { BONUS, COLORS, PAINTS, TRAILS, createRewards } from './rewards.js';
import { songOf } from './songs.js';
import { createSound } from './sound.js';
import { CARS, lineup } from './vehicles.js';

const CAR_KEY = 'neon-drift-car', SECOND_KEY = 'neon-drift-car-2', MAP_KEY = 'neon-drift-map', ARENA_KEY = 'neon-drift-place', SEEN_KEY = 'neon-drift-seen';
const go = $('go');
dress();

async function boot() {
  await RAPIER.init();
  const sims = {}; // each place is built the first time you go there
  const view = createView($('view'));
  const hud = createHud(), sound = createSound();
  const portal = createPortal({ onMute: (yes) => sound.mute(yes) });
  const rewards = createRewards();
  let sim, replay, prev, now, left = 0, last = 0, quiet = 0, after = 0;
  // start, then maps for a race or a fight, then cars, then driving. Also paused, finished and pairing.
  let state = 'start';
  let goal = null; // the map of the day when this game began, so midnight doesn't take it away
  let used = 0; // when the state last changed or the phone last pressed something

  // Your vehicle, remembered on this device. The others get different ones.
  let mine = Math.max(0, CARS.findIndex((c) => c.id === kept.get(CAR_KEY)));
  // The second player on this screen picks one on the phone.
  let second = Math.max(0, CARS.findIndex((c) => c.id === (kept.get(SECOND_KEY) ?? 'bruiser')));
  // How your car looks: the vehicle, its colour and its trail, as numbers. In football the colour is that of the team.
  const myLook = () => [mine, rewards.color(mine), rewards.on.trail];
  const wear = (r, [car, color, trail]) => {
    const team = TEAMS[r.team]?.color;
    Object.assign(r, { vehicle: CARS[car].id, color: team ?? COLORS[color].color, rainbow: !team && Boolean(COLORS[color].rainbow), trail });
  };
  const handOut = () => {
    if (sim.party) return party.cars.forEach((look, seat) => { if (sim.bySeat[seat]) wear(sim.bySeat[seat], look); });
    lineup(CARS[mine].id, sim.racers.length).forEach((car, i) => wear(sim.racers[i], i ? [CARS.indexOf(car), CARS.indexOf(car), 0] : myLook()));
  };

  // The map you race on and the arena you fight in, remembered too
  const today = dailyMap(dayOf()); // the road of the day, which newDay below changes
  const remembered = (places, key) => (places.find(({ id }) => slotOf(id) === kept.get(key)) ?? places[0]).id;
  const where = { race: remembered([...MAPS, today], MAP_KEY), fight: remembered(ARENAS, ARENA_KEY), arena: 'arena', football: 'pitch' };
  where.trial = trialOf(where.race); // ghost mode and a race share the map you picked

  const poses = () => sim.racers.map((r) => sim.pose(r));
  const startAgain = () => {
    if (sim.track && !sim.party) sim.setRecord(hud.lap(mapOf(sim.place)));
    goal = rewards.goal();
    sim.reset();
    prev = now = poses();
    left = after = 0;
    replay.clear();
    hud.replay(null);
    view.restart();
  };
  // friends: who drives which seat, when friends play along. Such a game is made anew each time.
  const goTo = (place, friends = null) => {
    if (sim?.place !== place || sim.party || friends) {
      const old = sim;
      sim = friends ? createSim(RAPIER, place, Math.random, friends) : (sims[place] ??= createSim(RAPIER, place));
      replay = createReplay(sim);
      if (sim.track) sim.setRaces(hud.races());
      if ((sim.fight || sim.match) && hud.skill(sim) !== undefined) sim.setSkill(hud.skill(sim));
      handOut();
      view.load(sim);
      hud.enter(sim);
      if (old && sims[old.place] !== old) old.world.free(); // a game with friends, or the road of a day that is over
      if (window.game) window.game.sim = sim;
    }
    startAgain();
  };

  const screens = { start: ['start', 'go'], maps: ['maps', 'choose'], cars: ['cars', 'drive'], paused: ['menu', 'resume'], finished: ['results', 'again'], pairing: ['pair', 'unpair'], help: ['help', 'gotIt'], inviting: ['party', 'ready'], hold: ['hold', 'quit'] };
  // What the phone joystick shows in each state: buttons that press the ones here, or move the carousel.
  const phoneButtons = { start: ['go', 'last', 'next'], maps: ['choose', 'last', 'next', 'toHome'], cars: ['drive', 'last', 'next', 'paint', 'trail', 'undo'], paused: ['resume', 'restart', 'sound', 'exit'], finished: ['again', 'change', 'leave'], driving: ['camera', 'pause'], pairing: ['go'], inviting: ['ready'], help: ['gotIt'], hold: [] };
  // Their pictures, and a text where there is a name to show.
  const viewIcon = (n = 0) => (view.mode(n) === 'top' ? 'car' : 'above'), changeIcon = () => (places[modes.item.id] ? 'map' : 'car'), soundIcon = () => ({ on: 'music', effects: 'sound', off: 'mute' })[sound.choice];
  const PICTURES = { go: () => modes.item.icon, choose: () => (row().item.date ? 'day' : 'check'), drive: 'play', next: 'next', last: 'back', toHome: 'undo', undo: 'undo', paint: 'paint', trail: 'trail', resume: 'play', restart: 'again', again: 'again', change: changeIcon, sound: soundIcon, exit: 'home', leave: 'home', camera: viewIcon, pause: 'pause', ready: 'next', gotIt: 'check' };
  const NAMES = { choose: () => String(row().item.date ?? row().item.name), drive: () => garage.item.name };
  const phoneButton = (id) => [id, NAMES[id]?.() ?? '', typeof PICTURES[id] === 'function' ? PICTURES[id]() : PICTURES[id]];
  const sharing = () => !party.guest && remote.players[1].on; // two players on this screen
  // The second player's phone picks a car while the first one's works the menu.
  const other = {
    show() {
      const { name } = CARS[second], playing = sim?.players[1], driving = state === 'driving';
      fill($('also'), sharing() && [pic('phone'), 'P2', name]);
      const screen = driving && playing ? { driving, buttons: [['camera', '', viewIcon(1)], ['pause', '', 'pause']] }
        : driving || (state === 'paused' && !playing) ? { icon: 'wait', buttons: [] } // in from the next game
          : state === 'paused' ? { icon: 'pause', buttons: [phoneButton('resume')] }
            : state === 'finished' ? { icon: 'trophy', title: String(hud.place), buttons: [] }
              : { icon: 'car', title: name, buttons: [phoneButton('last'), phoneButton('next')] };
      remote.show(1, { driving: false, who: 'P2', color: playing?.color, ...screen });
    },
    press(id) {
      if (state === 'driving' && sim.players[1]) {
        if (id === 'camera') changeCamera(1); else if (id === 'pause') pause();
      } else if (state === 'paused' && id === 'resume') $('resume').click();
      else if (inMenu() && (id === 'next' || id === 'last')) {
        second = (second + (id === 'next' ? 1 : CARS.length - 1)) % CARS.length;
        kept.set(SECOND_KEY, CARS[second].id);
        tellPhone();
      }
    },
  };
  const press = (id, n) => {
    used = performance.now();
    if (n) return other.press(id);
    if (!phoneButtons[state].includes(id)) return;
    if (id === 'next' || id === 'last') row().step(id === 'next' ? 1 : -1);
    else if (id === 'paint' || id === 'trail') { rewards.cycle(id); restyle(); }
    else $(id).click();
  };
  const tellPhone = () => {
    remote.show(0, {
      driving: state === 'driving',
      who: sim?.players[1] ? 'P1' : '',
      color: sim?.racers[0].color,
      icon: { paused: 'pause', finished: 'trophy', maps: 'map', cars: 'car', help: 'help', inviting: 'friends', hold: 'wait' }[state] ?? 'phone',
      title: state === 'finished' ? String(hud.place) : '',
      buttons: phoneButtons[state].map(phoneButton),
    });
    other.show();
  };
  const inMenu = () => ['start', 'maps', 'cars', 'pairing', 'inviting', 'help'].includes(state);
  // Which way the next screen comes in: from the right, from the left on the way back, or from the middle. See .cover in style.css.
  const ORDER = ['start', 'maps', 'cars'];
  const wayTo = (next) => {
    const from = ORDER.indexOf(state), to = ORDER.indexOf(next);
    return from < 0 || to < 0 ? 'in' : to < from ? 'back' : 'on';
  };
  // The picture jumps to another moment, so it comes back from the dark.
  const cut = () => { if (!calm) $('view').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' }); };
  const show = (next) => {
    if (next !== state) document.body.dataset.way = wayTo(next);
    state = next;
    used = performance.now();
    for (const [name, [id]] of Object.entries(screens)) $(id).hidden = state !== name;
    $('hud').hidden = state !== 'driving';
    input.show(state === 'driving');
    if (state === 'driving') document.activeElement?.blur(); // so the keyboard keeps driving the car
    else $(screens[state][1]).focus({ preventScroll: true });
    view.show(inMenu());
    if (state === 'start') fill($('stars'), pic('star', { color: '#ffd35a' }), rewards.stars);
    if (state === 'cars') drawPaints();
    if (state === 'finished') fill($('change'), pic(changeIcon()));
    if ((state === 'maps' || state === 'cars') && !party.guest) drawSteps($(state).querySelector('.steps'), modes.item, Boolean(places[modes.item.id]), state, places[modes.item.id] && nameOf(places[modes.item.id].item));
    showPlace();
    tellPhone();
    finder?.want(state === 'start');
    if (state === 'pairing') $('forget').hidden = !remote.known;
    portal.playing(state === 'driving');
    party.now(inMenu() ? 'menu' : state === 'paused' ? 'paused' : 'driving');
  };
  const changeCamera = (n = 0) => {
    if (state === 'driving') view.toggle(n);
    fill($('camera'), pic(viewIcon()));
    tellPhone();
  };
  const restart = () => {
    if (inMenu() || party.guest) return;
    cut();
    if (party.size || sharing() || sim.players[1]) return start();
    startAgain();
    show('driving');
  };
  const leave = () => { party.leave(); location.href = location.href.split(/[?#]/)[0]; };
  const exit = () => {
    if (party.guest) return leave();
    cut();
    goTo(where[modes.item.id]);
    show('start');
  };

  // The menu: what to play, then the map or the arena, then the car. Each step is a carousel.
  const play = () => {
    const mode = modes.item.id;
    // CrazyGames wants newcomers to play after one click. The next time they pick a map and a car.
    if (portal.on && !kept.get(SEEN_KEY)) {
      kept.set(SEEN_KEY, 1);
      goTo(where[mode]);
      $('hint').hidden = false;
      return start();
    }
    if (!places[mode]) return pickCar();
    $('tracks').hidden = mode === 'fight';
    $('arenas').hidden = mode !== 'fight';
    places[mode].set(mapOf(where[mode]));
    show('maps');
  };
  const choose = () => {
    const mode = modes.item.id, { id } = places[mode].item;
    if (mode === 'fight') where.fight = id;
    else Object.assign(where, { race: id, trial: trialOf(id) });
    kept.set(mode === 'fight' ? ARENA_KEY : MAP_KEY, slotOf(id));
    pickCar();
  };
  const pickCar = () => {
    const { id } = modes.item, place = where[id];
    goTo(place);
    fill($('going'), !places[id] && hud.best(place)); // a map or an arena is named above, and its card showed the best
    show('cars');
  };
  const start = () => {
    if (party.guest) return;
    if (party.size || sharing()) {
      goTo(mapOf(where[modes.item.id]), party.gather([myLook(), ...(sharing() ? [[second, second, 0]] : [])]));
      if (party.size) party.begin(sim);
      return show('driving');
    }
    if (sim.party) goTo(where[modes.item.id]);
    handOut();
    view.dress();
    show('driving');
  };
  const back = () => (party.guest ? leave() : show(state === 'cars' && places[modes.item.id] ? 'maps' : 'start'));

  const placeOf = ({ id }) => (modes.item.id === 'trial' ? trialOf(id) : id);
  // Behind the carousels you see the place you are about to pick. Fade out, build it while nobody sees, and fade in.
  const behind = () => (state === 'start' ? where[modes.item.id] : state === 'maps' ? placeOf(row().item) : sim.place);
  const showPlace = () => {
    const place = behind();
    $('view').classList.toggle('dim', sim.place !== place);
    if (sim.place !== place) setTimeout(() => {
      if (behind() !== place) return; // you went on, and the next stop shows it
      goTo(place);
      requestAnimationFrame(() => requestAnimationFrame(showPlace));
    }, 160);
  };

  // The colours and trails under the cars. A new one shows on the cards, on a game that just ended, and at the friends'.
  const drawPaints = () => drawLooks($('looks'), rewards, CARS[mine].color, restyle);
  const restyle = () => {
    party.look = myLook();
    papers.forEach((paper) => { paper.drawn = false; });
    if (state === 'cars') drawPaints();
    if (state === 'finished' && !sim.party) { handOut(); view.dress(); }
  };

  // Friends. On the device that invites, the game goes on as always and everyone else follows it.
  // A friend's device goes from picking a car to driving when the game starts, and back.
  const party = createParty({
    onFriends() { fill($('friends'), pic('friends'), party.size > 0 && `+${party.size}`); roads.write(); },
    onStatus(how) {
      const signs = { connecting: BUSY, looking: [BUSY, pic('lost')], offline: pic('lost'), full: [pic('friends'), pic('close')], reload: [pic('screen'), pic('again'), pic('screen')], waiting: pic('wait') };
      fill($('drive'), signs[how]);
      $('drive').setAttribute('aria-label', how);
      $('drive').disabled = true;
    },
    onRound(place, friends) { goTo(place, friends); party.begin(sim); show('driving'); },
    onMode(mode) {
      if (mode === 'menu') { if (state !== 'cars') { goTo(where.race); show('cars'); } return; }
      if (mode === 'driving') { if (state === 'hold') show(sim.racers[0].finish ? 'finished' : 'driving'); return; }
      fill($('holding'), mode === 'lost' ? [pic('lost'), BUSY] : [pic('friends'), pic('pause')]);
      if (state !== 'hold') show('hold');
    },
  });

  // The star on the map of the day. Not where a game brings no stars: in ghost mode, with friends or with a second player.
  const daily = ({ id }) => modes.item.id === 'race' && !party.size && !sharing() && rewards.goal()?.map === id && [pic('star'), `+${BONUS}`];
  const best = (item) => hud.best(placeOf(item)), moving = { onMove() { sound.tap('move'); tellPhone(); }, onStop: showPlace };
  const modes = createCarousel($('modes'), MODES, { ...moving, named: false, art: ({ art }) => art, note: ({ about }) => about, onPick: play });
  const roads = createCarousel($('tracks'), [today, ...MAPS], { ...moving, art: drawRoad, note: best, badge: daily, onPick: choose });
  const places = {
    race: roads, trial: roads,
    fight: createCarousel($('arenas'), ARENAS, { ...moving, art: drawArena, note: best, onPick: choose }),
  };
  const garage = createCarousel($('garage'), CARS, {
    art: () => '<canvas></canvas>', onPick: start, onStop() {},
    onMove() { sound.tap('move'); mine = CARS.indexOf(garage.item); kept.set(CAR_KEY, garage.item.id); restyle(); tellPhone(); },
  });
  const row = () => (state === 'cars' ? garage : state === 'maps' ? places[modes.item.id] : modes);

  // After midnight there is another road of the day. Once you have picked the old one you still get to drive it.
  const newDay = () => {
    const { id } = today, day = dayOf();
    if (day === today.day || !inMenu() || state === 'cars') return;
    Object.assign(today, dailyMap(day));
    for (const place of [id, trialOf(id)]) {
      if (sims[place] && sims[place] !== sim) sims[place].world.free();
      delete sims[place];
    }
    if (where.race === id) Object.assign(where, { race: today.id, trial: trialOf(today.id) });
    roads.redraw(today);
    showPlace();
    tellPhone();
  };

  // The cars on their cards. The one in the middle turns.
  const papers = $('garage').querySelectorAll('canvas');
  const drawCars = (time) => CARS.forEach(({ id }, i) => {
    const paint = COLORS[rewards.color(i)];
    if (i === mine || !papers[i].drawn) view.portrait(papers[i], id, 0.75 + (calm || i !== mine ? 0 : Math.sin(time / 1600) * 0.7), paint.rainbow ? rainbow(time / 5000) : paint.color);
    papers[i].parentElement.style.setProperty('--tone', paint.rainbow && i === mine ? rainbow(time / 5000) : paint.color);
    papers[i].drawn = i !== mine && papers[i].width > 0 && state === 'cars';
  });
  const pause = () => { if (state === 'driving') show('paused'); };
  const showPhones = () => fill($('joystick'), pic('phone'), remote.count > 0 && [pic('check', { color: '#28f0e0' }), remote.count > 1 && remote.count]);
  // A phone is too small to be the big screen for another phone. It can be the joystick of a screen it knows.
  const small = Math.min(screen.width, screen.height) < 500;
  const beJoystick = (home) => {
    if (home) tab.set(JOIN_KEY, home); else tab.remove(JOIN_KEY);
    location.href = `joystick/${testPort ? `?ps=${testPort}` : ''}`;
  };
  const finder = small && !portal.on && !party.guest ? createFinder({ box: $('offer'), onPick: beJoystick }) : null;
  const remote = createRemote({
    onPress: press,
    onChange: (n, on) => {
      if (!on) pause(); // the phone went away mid-race
      if (!on && inMenu()) remote.close();
      showPhones();
      roads.write();
      if (on && state === 'pairing') show('start'); else tellPhone();
      if (state === 'driving') input.show(true);
    },
  });
  if (party.guest) remote.most = 1;
  const input = createInput({
    remote: remote.players[0],
    stick: $('stick'), pads: { brake: $('brake'), boost: $('boost'), fire: $('fire'), use: $('use') }, both: $('both'), touchLayer: $('touch'), onCamera: () => changeCamera(), onReset: restart,
    onPause: () => (state === 'paused' ? show('driving') : inMenu() ? back() : pause()),
  });
  onPress($('camera'), () => changeCamera());
  onPress($('pause'), pause);
  $('resume').onclick = () => show('driving');
  $('restart').onclick = $('again').onclick = restart;
  const nameSound = () => { for (const id of ['sound', 'soundToo']) { fill($(id), pic(soundIcon())); $(id).setAttribute('aria-label', { on: 'Music and sound', effects: 'Sound without music', off: 'Silent' }[sound.choice]); } };
  nameSound();
  $('sound').onclick = $('soundToo').onclick = () => { sound.toggle(); sound.tap('tap'); nameSound(); tellPhone(); };
  // Every button of the menu makes a sound, also when the phone presses it. The carousels do that by themselves when they move.
  document.addEventListener('click', ({ target }) => {
    const button = target.closest?.('.cover button');
    if (!button || button.disabled || button.matches('.arrow, .cards button:not(.on), #sound, #soundToo')) return;
    sound.tap(button.matches('.locked') ? 'no' : button.matches('.main, .cards button') ? 'pick' : button.matches('#toHome, #undo, #unpair, #exit, #leave, #disband, #quit') ? 'back' : 'tap');
  }, true);
  // The ring around the button that Enter presses is for whoever uses the keys.
  const ring = (yes) => document.documentElement.classList.toggle('noring', !yes);
  ring(false);
  addEventListener('keydown', () => ring(true), true);
  addEventListener('pointerdown', () => ring(false), true);
  $('exit').onclick = $('leave').onclick = exit;
  // Another map or car, without going all the way back
  $('change').onclick = () => { cut(); goTo(where[modes.item.id]); play(); };
  $('how').onclick = () => show('help');
  $('gotIt').onclick = () => show('start');
  drawHelp($('howto'));
  fill($('camera'), pic(viewIcon()));
  fill($('use'), pic('item'));
  fill($('share'), pic('share'));
  fill($('friends'), pic('friends'));
  fill($('forget'), pic('phone'), pic('close'));
  showPhones();
  $('friends').onclick = () => { show('inviting'); party.invite(); };
  $('ready').onclick = () => show('start');
  $('disband').onclick = () => { party.leave(); show('start'); };
  $('quit').onclick = leave;
  go.onclick = play;
  $('choose').onclick = choose;
  $('drive').onclick = start;
  $('toHome').onclick = $('undo').onclick = $('unpair').onclick = back;
  $('joystick').onclick = () => { if (small) return beJoystick(); show('pairing'); remote.open(); };
  $('forget').onclick = () => { remote.forget(); $('forget').hidden = true; };
  addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.code];
    if (by && ['start', 'maps', 'cars'].includes(state)) row().step(by);
    if (portal.on && e.code.startsWith('Arrow')) e.preventDefault(); // or the page around the game scrolls
  });
  // Switching app, locking the phone or taking a call pauses the game.
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else roads.write(); }); // it may be another day

  // Awake while driving or pairing. With a phone connected, also through the menus, for ten minutes.
  keepAwake(() => state === 'driving' || state === 'pairing' || ((remote.count || party.guest || party.size) && performance.now() - used < 6e5));

  // The replay of a goal or of the last knockout. A tap anywhere, a key or a button on a phone skips it.
  let pressed = 0;
  const onPhones = () => remote.players.reduce((sum, p) => sum + p.brake + p.boost + p.fire + p.use, 0);
  const startReplay = () => {
    replay.start();
    view.restart();
    hud.replay(replay.event, sim);
    pressed = onPhones();
  };
  const endReplay = () => {
    replay.stop();
    view.restart();
    hud.replay(null);
    if (!party.guest && !party.size) sim.match?.goOn(); // with friends the kick-off waits, as they may still be watching
  };
  const skip = () => { if (state === 'driving' && replay.sure) endReplay(); };
  addEventListener('pointerdown', (e) => { if (!e.target.closest?.('#tools')) skip(); }, true);
  addEventListener('keydown', (e) => { if (!e.repeat && ['Space', 'Enter'].includes(e.code)) skip(); });
  const showReplay = (dt) => {
    const was = pressed;
    pressed = onPhones();
    if (pressed > was) skip();
    const { on, fresh } = replay, shown = on && replay.move(dt);
    if (!shown) { if (on) endReplay(); return false; }
    for (const event of shown.events) {
      const { kind, x, y, z, racer } = event;
      sound.again(event);
      if (kind === 'out') view.boom(x, y, z, racer.color);
      else if (kind === 'goal') view.boom(x, y, z, TEAMS[event.team].color);
      else if (kind === 'hit') view.burst(x, y, z);
      else if (kind !== 'kick' || event.size > 12) view.spark(x, y, z);
    }
    view.film(shown, fresh);
    return true;
  };

  const idle = { steer: 0, throttle: 0, brake: 0 };

  // Run the game in small, equal steps, however fast the screen is.
  const advance = (drive, dt) => {
    left += dt;
    quiet -= dt;
    while (left >= STEP) {
      prev = now;
      if (sim.players[1]) Object.assign(sim.players[1], { human: remote.players[1].on, input: auto(remote.players[1]) }); // the computer drives while the phone is away
      sim.step(drive);
      party.stepped();
      now = poses();
      replay.stepped(now);
      left -= STEP;
      sim.players.forEach(({ bump }, n) => {
        if (replay.on) return;
        if (bump > 1.2) view.jolt(bump, n);
        if (bump > 3 && quiet <= 0) { sound.bump(bump); view.burst(now[n].x, now[n].y, now[n].z); quiet = 0.3; }
      });
    }
  };

  // Show and sound what just happened in the game.
  const react = () => {
    for (const event of sim.news.splice(0)) {
      const { kind, x, y, z, racer, item } = event, n = sim.players.indexOf(racer), you = n >= 0; // n: which player on this screen
      party.tell(event);
      replay.hear(event);
      if (kind === 'kickoff' && replay.on) endReplay();
      if (kind === 'back') {
        const at = sim.racers.indexOf(racer);
        prev[at] = now[at]; // it jumped, so there is nothing in between
        if (!replay.on) view.moved(at);
      }
      if (replay.on) continue; // you see and hear something else
      sound.hear(event, sim);
      if (kind === 'hit') {
        view.burst(x, y, z);
        if (you) { view.jolt(8, n); hud.hurt(n); }
      } else if (kind === 'spark' || kind === 'burst' || kind === 'block') view.spark(x, y, z);
      else if (kind === 'ram') { view.spark(x, y, z); if (you) hud.hurt(n); }
      else if (kind === 'out') {
        view.boom(x, y, z, racer.color);
        const by = sim.players.indexOf(event.by);
        if (you) view.jolt(12, n);
        if (by >= 0) hud.knockedOut(racer, sim, by);
      } else if (kind === 'lap') {
        if (event.saved) hud.keepLap(mapOf(sim.place), event.saved);
      } else if (kind === 'kick') {
        if (event.size > 12) view.spark(x, y, z);
      } else if (kind === 'goal') {
        view.boom(x, y, z, TEAMS[event.team].color);
        sim.players.forEach((_, i) => view.jolt(10, i));
      } else if (kind === 'kickoff') {
        prev = now; // everyone jumped back
        view.restart();
      } else if (kind === 'use' && item === 'emp') view.wave(x, y, z);
      else if (kind === 'drift') { if (you) { view.paid(x, y, z, event.size); hud.paid(n); } }
      else if (kind === 'jam' && you) hud.hurt(n);
    }
  };

  // Where everyone is between the last two steps, so the motion is smooth at any screen refresh rate.
  const between = (t) => now.map((b, i) => {
    const a = prev[i], mix = (key) => a[key] + (b[key] - a[key]) * t;
    return { x: mix('x'), y: mix('y'), z: mix('z'), climb: mix('climb'), heading: a.heading + turnTo(a.heading, b.heading) * t };
  });

  // The last lap, or the last half minute of a fight or a match. The music goes faster.
  const last30 = (rules) => rules.left(sim.clock) < 30;
  const hurry = () => {
    if (sim.track) return !isTrial(sim.place) && sim.clock > 0 && !sim.racers[0].finish && sim.lap() === LAPS;
    return sim.fight ? last30(sim.fight) : Boolean(sim.match) && last30(sim.match);
  };
  const playMusic = () => {
    if (inMenu()) return sound.song('menu', { soon: state === 'cars' ? songOf(sim) : null });
    sound.song(songOf(sim), { far: state !== 'driving' || sim.clock < 0 || replay.on, fast: hurry() });
  };

  // In a race everyone on this screen gets to finish.
  const done = () => (sim.track ? sim.players : sim.racers.slice(0, 1)).every((r) => r.finish);

  const frame = (time) => {
    const real = last ? (time - last) / 1000 : 0;
    last = time;
    // A friend's own pause menu doesn't stop the game of the others.
    const moving = state === 'driving' || state === 'finished' || Boolean(party.guest && state === 'paused');
    const dt = moving ? Math.min(real, 0.05) : 0;
    const drive = state === 'driving' && !replay.on ? input.read(dt) : idle;

    for (const n of moving ? party.follow() : []) prev[n] = now[n] = sim.pose(sim.racers[n]); // it jumped to its place
    advance(drive, dt);
    react();
    party.send(drive);
    if (state === 'cars') drawCars(time); else newDay();
    if (state === 'driving' && replay.ready && sim.match?.cheer > 0 && replay.waited > REPLAY.wait) startReplay();
    if (!showReplay(dt)) view.draw(between(left / STEP), [drive.brake > 0, remote.players[1].brake], dt, STEP - left);
    sound.update(sim, moving && !replay.on, drive.throttle);
    playMusic();
    if (moving) view.pace(real);

    if (state === 'driving') {
      hud.draw(sim, view.views);
      if (sim.clock > 7) $('hint').hidden = true;
      sim.players.forEach(({ gear }, n) => remote.hold(n, hud.held(n, gear.item, remote.players[n].on ? '' : 'E')));
    }
    if (state === 'finished') hud.results(sim);
    // Let the finish sink in for a moment before the results cover it.
    // After a fight you first see the last knockout again.
    if (state === 'driving' && !replay.on && done() && (after += dt) > 1.2 && sim.fight && replay.ready) startReplay();
    else if (state === 'driving' && !replay.on && after > 1.2) {
      hud.save(sim);
      hud.results(sim);
      const got = hud.stars(sim, rewards, goal, (prize) => {
        const { kind } = prize, i = (kind === 'paint' ? PAINTS : TRAILS).findIndex(({ id }) => id === prize.id), dot = createDot(prize, rewards.open(kind, i), () => {
          if (!rewards.pick(kind, i)) return;
          dot.classList.add('on');
          restyle();
        });
        return dot;
      });
      sound.stars(got);
      show('finished');
      if (!calm) [...$('order').children].forEach((line, i) => line.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 260, delay: 220 + i * 80, easing: 'ease-out', fill: 'backwards' }));
      if (hud.place === 1) cheer($('results'));
    }
    requestAnimationFrame(frame);
  };

  modes.set('race');
  places.race.set(where.race);
  garage.set(CARS[mine].id);
  goTo(where.race);
  view.show(true);
  if (party.guest) {
    fill($('going'), pic('friends'), pic('check', { color: '#28f0e0' }));
    $('undo').innerHTML = icon('home');
    $('undo').setAttribute('aria-label', 'Leave');
    $('restart').hidden = $('again').hidden = $('change').hidden = true;
    party.look = myLook();
    show('cars');
    party.join();
  }
  requestAnimationFrame(frame);
  go.disabled = false;
  go.classList.remove('busy');
  go.innerHTML = icon('play');
  $('start').classList.remove('loading');
  cut();
  if (!party.guest) show('start');
  // An app on the home screen of an iPhone doesn't know what Safari remembers, and a QR code opens Safari. So there a phone
  // gets the button too: it leads to where you type the code, and from then on the app knows the screen.
  const installed = navigator.standalone === true || !matchMedia('(display-mode: browser)').matches;
  $('joystick').hidden = portal.on || (small && !installed);
  if (small) $('joystick').setAttribute('aria-label', 'Use this phone as the joystick of a bigger screen');
  else if (!portal.on) remote.wait();
  go.focus({ preventScroll: true });
  tab.remove('refreshed'); // see startFailed in index.html
  window.game = { sim, view, remote, party }; // handy for tuning from the browser console
}

blockZoom();
boot().catch((error) => {
  console.error(error);
  window.startFailed(error);
});

// Lets the game be installed and played offline. See sw.js.
if ('serviceWorker' in navigator && !document.documentElement.dataset.portal) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Offline play is unavailable', error));
}
