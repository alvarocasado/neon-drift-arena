// Puts the picture together: the scene, the cars where the race has them, and both cameras.
import * as THREE from '../vendor/three.module.js';
import { buildFootball } from './ball.js';
import { CAR } from './car.js';
import { buildCar, buildGhost, reflections } from './cars.js';
import { DRIFT_COLORS, buildDriftGlow, buildHealth, buildMarks, buildPowerups, buildShots, buildSmoke, buildTrails } from './effects.js';
import { turnTo } from './math.js';
import { NIGHT, calm, discard, rainbow } from './paint.js';
import { buildPlace, buildThings } from './scenery.js';

const mix = (a, b, t) => a + (b - a) * t;

// The part of the screen each player gets: left, top, width and height as shares of it.
export function layout(players, aspect) {
  if (players < 2) return [[0, 0, 1, 1]];
  if (players === 2) return aspect > 1 ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] : [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]];
  return [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]].slice(0, players);
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps the neon colours, and stops shiny paint from burning out to white
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(NIGHT);
  scene.fog = new THREE.Fog(NIGHT, 70, 190);
  scene.add(new THREE.HemisphereLight('#dff6ff', '#1c2a44', 0.9));
  const sun = new THREE.DirectionalLight('#ffffff', 1);
  sun.position.set(3, 8, -4);
  scene.add(sun);

  const reflect = reflections(renderer);

  // Where the pictures of the vehicles for the menu are taken
  const studio = new THREE.Scene(), showroom = {}, lens = new THREE.PerspectiveCamera(16, 1, 0.3, 40);
  studio.background = scene.background;
  studio.add(new THREE.HemisphereLight('#dff6ff', '#1c2a44', 0.9), sun.clone());
  lens.position.set(0, 3.4, 11.5);
  lens.lookAt(0, 0.45, 0);
  const marks = buildMarks(scene);
  const smoke = buildSmoke(scene);
  const moveShots = buildShots(scene), trails = buildTrails(scene), driftGlow = buildDriftGlow(scene);
  let sim, stage, models = [], ghost = null, ghostCar = '', surround, moveThings, powerups, moveHealth, moveBall;

  // From above, a bridge would hide you while you drive under it. Then everything over this height is left out.
  const lid = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
  renderer.clippingPlanes = [lid];

  // Each player on this screen has a view of their own.
  const eyes = Array.from({ length: 4 }, () => ({ camera: new THREE.PerspectiveCamera(60, 1, 0.3, 320), mode: 'chase', camYaw: 0, blend: 0, shake: 0, wide: 0, fly: 0 }));
  let views = [[0, 0, 1, 1]], parade = false;
  let ratio = Math.min(devicePixelRatio || 1, 2), slow = 0;

  let across = 0, down = 0;
  const resize = () => {
    across = Math.max(1, canvas.clientWidth);
    down = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(ratio);
    renderer.setSize(across, down, false);
    views = layout(sim?.players.length ?? 1, across / down);
    views.forEach(([, , w, h], i) => { eyes[i].camera.aspect = (across * w) / (down * h); eyes[i].camera.updateProjectionMatrix(); });
  };
  // Ask the canvas for its size on every frame. When an iPhone turns, the resize event can come
  // while the window still reports its old size, and the picture then stays squashed.
  const fit = () => { if (canvas.clientWidth !== across || canvas.clientHeight !== down) resize(); };
  resize();

  const chaseAt = new THREE.Vector3(), topAt = new THREE.Vector3(), lookChase = new THREE.Vector3(), lookTop = new THREE.Vector3();
  const look = new THREE.Vector3(), up = new THREE.Vector3();

  function moveCar(model, car, pose, n, braking, dt) {
    const fx = Math.sin(pose.heading), fz = Math.cos(pose.heading);
    model.car.position.set(pose.x, pose.y, pose.z);
    model.car.rotation.set(-pose.climb, pose.heading, 0);
    // The body leans away from the push, which is what makes the car look heavy.
    model.shell.rotation.x = THREE.MathUtils.clamp(-car.pull * 0.006, -0.06, 0.09);
    model.shell.rotation.z = THREE.MathUtils.clamp(-car.side * 0.008, -0.13, 0.13);
    model.brake(braking);
    for (const { w, roll, front } of model.wheels) {
      if (front) w.rotation.y = -car.steer;
      roll.rotation.x += (car.speed / model.radius) * dt;
    }
    const sliding = car.sliding > 0.5 && Math.hypot(car.vx, car.vz) > 6 && Math.abs(car.slip) > 0.1;
    [-0.85, 0.85].forEach((side, i) => {
      if (!sliding) return marks.lift(n * 2 + i);
      const x = pose.x - fx * CAR.axle + fz * side, z = pose.z - fz * CAR.axle - fx * side;
      marks.draw(n * 2 + i, x, pose.y, z);
      if (Math.random() < dt * 26) smoke.puff(x, pose.y + 0.3, z);
    });
  }

  // Everything that moves, where the game has it. from: the game, or a replay of it
  function place(from, poses, braking, dt) {
    models.forEach((model, n) => {
      const { gear, out, car, rainbow: all } = from.racers[n], { flames, bubble, car: body } = model;
      moveCar(model, car, poses[n], n, braking(n), dt);
      if (all) model.paint(sim.racers[n].color = rainbow(performance.now() / 5000));
      flames.visible = gear.boosting || gear.nitro > 0;
      const size = gear.nitro ? 1.2 : 1;
      if (flames.visible) flames.scale.set(size, size, size * (0.75 + Math.random() * 0.5));
      bubble.visible = gear.shield;
      if (gear.jam && Math.random() < dt * 30) smoke.puff(poses[n].x, poses[n].y + 1, poses[n].z, 2);
      // Blink while nothing can hit this car
      body.visible = !out && (!gear.safe || calm || Math.floor(gear.safe * 12) % 3 > 0);
    });
    moveShots(from);
    powerups.move(dt, from);
    trails.move(poses, from.racers, models, dt);
    driftGlow.move(poses, from.racers, dt);
    smoke.move(dt);
    moveThings(from.things);
  }

  // Your best lap, driving along in ghost mode. It gets thinner close to you, so it is never in the way.
  function moveGhost(pose, { x, z }, dt) {
    if (pose && ghostCar !== sim.record.car) {
      if (ghost) { stage.remove(ghost.car); discard(ghost.car); }
      ghostCar = sim.record.car;
      ghost = buildGhost(ghostCar, reflect);
      stage.add(ghost.car);
    }
    if (!ghost) return;
    ghost.car.visible = Boolean(pose);
    if (!pose) return;
    const { car, wheels, radius, fade } = ghost, went = Math.hypot(pose.x - car.position.x, pose.z - car.position.z);
    for (const { roll } of wheels) roll.rotation.x += Math.min(went, 60 * dt) / radius;
    car.position.set(pose.x, pose.y, pose.z);
    car.rotation.set(-pose.climb, pose.heading, 0);
    fade(THREE.MathUtils.clamp(Math.hypot(pose.x - x, pose.z - z) / 7, 0.3, 1));
  }

  // Over the start, looking slowly left and right, to show the place itself. lift: how much higher up the picture is, from 0 to 1.
  function lookAround(camera, { x, y, z, heading }, lift = 1) {
    const tall = camera.aspect < 1, turn = heading + (calm ? 0 : Math.sin(performance.now() / 4500) * 0.5);
    const fx = Math.sin(turn), fz = Math.cos(turn);
    camera.up.set(0, 1, 0);
    camera.position.set(x - fx * 9, y + 6.5, z - fz * 9);
    camera.lookAt(x + fx * 20, y + 2, z + fz * 20);
    camera.fov = tall ? 72 : 55;
    camera.setViewOffset(across, down, 0, down * (tall ? 0.2 : 0.16) * lift, across, down); // higher up, where no card covers it
  }

  // From the menu's view to the one you drive with, in a small arc.
  const seat = new THREE.Vector3(), aim = new THREE.Quaternion();
  function flyIn(eye, pose, dt) {
    const { camera } = eye, { fov } = camera;
    eye.fly = Math.max(0, eye.fly - dt / 1.3);
    if (!eye.fly) { camera.clearViewOffset(); return; }
    const left = eye.fly * eye.fly * (3 - 2 * eye.fly), arc = Math.sin(left * Math.PI) * 2.2;
    seat.copy(camera.position);
    aim.copy(camera.quaternion);
    lookAround(camera, pose, left);
    camera.position.lerp(seat, 1 - left);
    camera.position.x += Math.cos(pose.heading) * arc;
    camera.position.z -= Math.sin(pose.heading) * arc;
    camera.quaternion.slerp(aim, 1 - left);
    camera.fov = mix(fov, camera.fov, left);
    camera.updateProjectionMatrix();
  }

  // In football the camera leans a little towards the ball.
  function toBall({ x, z, heading }) {
    if (!sim.match || sim.match.stopped) return 0;
    const p = sim.match.ball.translation(), dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz);
    return THREE.MathUtils.clamp(turnTo(heading, Math.atan2(dx, dz)) * 0.35, -0.45, 0.45) * Math.min(1, far / 12);
  }

  function follow(eye, { car }, pose, dt) {
    const { camera, mode } = eye, speed = Math.hypot(car.vx, car.vz);
    // Camera: follow where the car is going more than where it points, so a drift shows its side.
    const slide = car.speed > 4 ? turnTo(pose.heading, Math.atan2(car.vx, car.vz)) : 0;
    eye.camYaw += turnTo(eye.camYaw, pose.heading + slide * 0.55 + toBall(pose)) * (1 - Math.exp(-dt * (mode === 'top' ? 2.6 : 5.5)));
    eye.blend += ((mode === 'top' ? 1 : 0) - eye.blend) * (1 - Math.exp(-dt * 6));
    eye.wide += (Math.min(1, speed / 36) - eye.wide) * (1 - Math.exp(-dt * 3));
    if (parade) {
      for (const { car: other } of models) other.visible = false; // they would block the view
      lookAround(camera, pose);
      return;
    }
    const cx = Math.sin(eye.camYaw), cz = Math.cos(eye.camYaw);
    const tall = camera.aspect < 1 ? 1 : 0;

    const back = mix(7.4, 9, eye.wide) + tall * 2.5;
    chaseAt.set(pose.x - cx * back, pose.y + 3.3 + tall * 1.4, pose.z - cz * back);
    lookChase.set(pose.x + cx * 5, pose.y + 1.1 + Math.tan(pose.climb) * 5, pose.z + cz * 5);
    const high = 40 + eye.wide * 8 + tall * 14;
    topAt.set(pose.x - cx * 5, pose.y + high, pose.z - cz * 5);
    lookTop.set(pose.x + cx * 5, pose.y, pose.z + cz * 5);
    camera.position.lerpVectors(chaseAt, topAt, eye.blend);
    look.lerpVectors(lookChase, lookTop, eye.blend);
    up.set(cx * eye.blend, 1 - eye.blend * 0.9, cz * eye.blend).normalize();
    camera.up.copy(up);
    if (eye.shake > 0.002) {
      const s = eye.shake * (1 + eye.blend * 2);
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
      camera.position.z += (Math.random() - 0.5) * s;
      eye.shake *= Math.exp(-dt * 8);
    }
    camera.lookAt(look);
    const fov = mix(mix(60, calm ? 62 : 74, eye.wide), 52, eye.blend) + tall * 10;
    if (Math.abs(fov - camera.fov) > 0.05) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (eye.fly) flyIn(eye, pose, dt);
  }

  // The camera of a replay stands still and turns with what happens, closer when that is far away.
  const cinema = new THREE.PerspectiveCamera(50, 1, 0.3, 320), watched = new THREE.Vector3();

  return {
    renderer,
    get views() { return views; },
    // n: whose view, for the players on this screen
    toggle(n = 0) { const eye = eyes[n]; eye.mode = eye.mode === 'chase' ? 'top' : 'chase'; },
    mode: (n = 0) => eyes[n].mode,
    jolt(size, n = 0) { if (!calm) eyes[n].shake = Math.min(0.7, eyes[n].shake + size * 0.05); },
    burst(x, y, z) { for (let i = 0; i < 10; i++) smoke.puff(x, y + 0.8, z, 4); },
    spark(x, y, z) { for (let i = 0; i < 4; i++) smoke.puff(x, y + 0.8, z, 2.5); },
    wave(x, y, z) { powerups.wave(x, y, z); },
    // A drift paid out, this many steps up.
    paid(x, y, z, level) { powerups.wave(x, y, z, DRIFT_COLORS[level], 2 + level); },
    // A knocked out car goes up in a ring of its own colour.
    boom(x, y, z, color) {
      powerups.wave(x, y, z, color, 11);
      for (let i = 0; i < 26; i++) smoke.puff(x, y + 0.8, z, 7);
    },
    // Car n is somewhere else now.
    moved(n) {
      trails.forget(n);
      eyes[n].camYaw = sim.racers[n].car.heading;
    },
    restart() { sim.players.forEach(({ car }, n) => { eyes[n].camYaw = car.heading; }); marks.clear(); trails.clear(); powerups.clear(); },

    // In the menu the camera shows the place instead of following you.
    show(on) {
      if (parade && !on) {
        eyes[0].fly = calm || views.length > 1 ? 0 : 1;
        if (!eyes[0].fly) eyes[0].camera.clearViewOffset();
      }
      parade = on;
    },

    // Draw one vehicle by itself, turned this far, on a canvas in the page.
    portrait(paper, vehicle, turn, color) {
      const w = paper.clientWidth, h = paper.clientHeight;
      if (!w || h > down || w > across) return;
      const W = Math.round(w * ratio), H = Math.round(h * ratio);
      if (paper.width !== W || paper.height !== H) { paper.width = W; paper.height = H; }
      const { car, paint } = (showroom[vehicle] ??= buildCar(vehicle, reflect));
      paint(color);
      car.rotation.y = turn;
      studio.add(car);
      lens.aspect = w / h;
      lens.updateProjectionMatrix();
      renderer.setViewport(0, 0, w, h);
      renderer.render(studio, lens);
      renderer.setViewport(0, 0, across, down);
      studio.remove(car);
      paper.getContext('2d').drawImage(canvas, 0, canvas.height - H, W, H, 0, 0, W, H);
    },

    // Give every racer a new car of the vehicle it picked.
    dress() {
      for (const { car } of models) { stage.remove(car); discard(car); }
      models = sim.racers.map(({ vehicle, color }) => {
        const model = buildCar(vehicle, reflect, color);
        stage.add(model.car);
        return model;
      });
    },

    // Clear the last place and build this one.
    load(next) {
      sim = next;
      if (stage) {
        scene.remove(stage);
        discard(stage);
        models = [];
        ghost = null;
        ghostCar = '';
      }
      stage = new THREE.Group();
      scene.add(stage);
      surround = buildPlace(stage, sim);
      moveThings = buildThings(stage, sim.things);
      powerups = buildPowerups(stage, sim, smoke);
      moveBall = sim.match ? buildFootball(stage, sim) : null;
      moveHealth = sim.fight ? buildHealth(stage, sim.racers) : null;
      this.dress();
      resize();
      this.restart();
    },

    // poses: where to draw each racer, the players on this screen first. braking: which of those brake. late: seconds that is behind the game.
    draw(poses, braking, dt, late) {
      fit();
      place(sim, poses, (n) => (n >= sim.players.length ? sim.racers[n].car.pull < -3 : braking[n]), dt);
      moveGhost(parade ? null : sim.ghostPose(late), poses[0], dt);
      const split = !parade && views.length > 1;
      renderer.setScissorTest(split);
      eyes.slice(0, split ? views.length : 1).forEach((eye, n) => {
        const { camera } = eye, pose = poses[n], racer = sim.racers[n];
        if (split) {
          const [x, y, w, h] = views[n], part = [x * across, (1 - y - h) * down, w * across, h * down];
          renderer.setViewport(...part);
          renderer.setScissor(...part);
        } else renderer.setViewport(0, 0, across, down);
        surround(pose, n ? 0 : dt);
        moveBall?.(pose, late, !parade, camera);
        const under = eye.blend > 0.5 && sim.track?.list[racer.at.index].deck === 2;
        lid.constant = under ? 4.6 : 1e4;
        follow(eye, racer, pose, dt);
        moveHealth?.(poses, camera, !parade, n);
        renderer.render(scene, camera);
      });
      renderer.setScissorTest(false);
    },

    // One picture of a replay, over the whole screen. See replay.js. cut: the first one
    film({ film, poses, dt, from, at }, cut) {
      fit();
      place(film, poses, (n) => film.racers[n].car.pull < -3, dt);
      if (ghost) ghost.car.visible = false;
      cinema.aspect = across / down;
      cinema.position.set(from.x, from.y, from.z);
      const to = look.set(at.x, (at.y || 0) + 0.8, at.z);
      if (cut) watched.copy(to); else watched.lerp(to, 1 - Math.exp(-dt * 22));
      cinema.lookAt(watched);
      const far = cinema.position.distanceTo(watched), tall = cinema.aspect < 1 ? 1.35 : 1;
      cinema.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(6.5 / far)), 24, 56) * tall;
      cinema.updateProjectionMatrix();
      lid.constant = 1e4;
      renderer.setViewport(0, 0, across, down);
      surround(poses[0], dt);
      moveBall?.(poses[0], 0, false, cinema, film.match);
      moveHealth?.(poses, cinema, false, 0);
      renderer.render(scene, cinema);
    },

    // Drop the resolution one notch when a device can't keep up.
    pace(dt) {
      slow = dt > 1 / 45 && dt < 0.2 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 50 && ratio > 1) {
        ratio = Math.max(1, ratio - 0.35);
        slow = 0;
        resize();
      }
    },
  };
}
