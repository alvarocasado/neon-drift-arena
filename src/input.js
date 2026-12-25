// Everything that can drive the car ends up in one shape: { steer, throttle, brake }.
// The phone joystick will be one more source that fills in the same shape.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createInput({ stick, brake, touchLayer, onCamera, onReset, onPause }) {
  const keys = new Set();
  const touch = { steer: 0, brake: false };
  let mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let keySteer = 0, active = false;

  const setMode = (next) => {
    mode = next;
    touchLayer.hidden = !active || mode !== 'touch';
  };

  // Keyboard
  const used = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (used.includes(e.code)) {
      e.preventDefault();
      keys.add(e.code);
      if (mode !== 'keys') setMode('keys');
    } else if (!e.repeat && e.code === 'KeyC') onCamera();
    else if (!e.repeat && e.code === 'KeyR') onReset();
    else if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) onPause();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  // Thumb stick: it appears wherever the thumb lands, and only left and right matter.
  const [ring, knob] = stick.children;
  const reach = 58;
  let finger = null, fromX = 0, fromY = 0;
  const place = (el, x, y) => { el.style.left = `${x}px`; el.style.top = `${y}px`; };
  const rest = () => {
    finger = null;
    touch.steer = 0;
    const x = Math.min(130, stick.clientWidth / 2), y = stick.clientHeight - 108;
    place(ring, x, y);
    place(knob, x, y);
  };
  stick.addEventListener('pointerdown', (e) => {
    if (finger !== null) return;
    finger = e.pointerId;
    stick.setPointerCapture(finger);
    const box = stick.getBoundingClientRect();
    fromX = e.clientX - box.left;
    fromY = e.clientY - box.top;
    place(ring, fromX, fromY);
    place(knob, fromX, fromY);
  });
  stick.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger) return;
    const box = stick.getBoundingClientRect();
    const pull = clamp((e.clientX - box.left - fromX) / reach, -1, 1);
    const past = Math.max(0, Math.abs(pull) - 0.08) / 0.92;
    touch.steer = Math.sign(pull) * past ** 1.25;
    place(knob, fromX + pull * reach, fromY);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(type, (e) => { if (e.pointerId === finger) rest(); });
  }

  const press = (on) => { touch.brake = on; brake.classList.toggle('on', on); };
  brake.addEventListener('pointerdown', (e) => { brake.setPointerCapture(e.pointerId); press(true); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) brake.addEventListener(type, () => press(false));

  // Coming back to touch after using a keyboard on an iPad.
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && mode !== 'touch') { setMode('touch'); rest(); } });

  const release = () => { keys.clear(); rest(); press(false); };
  addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  addEventListener('resize', rest);
  addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    // The controls show only while driving.
    show(on) {
      if (on !== active) { keySteer = 0; release(); }
      active = on;
      setMode(mode);
      rest();
    },
    read(dt) {
      if (mode === 'touch') return { steer: touch.steer, throttle: touch.brake ? 0 : 1, brake: touch.brake ? 1 : 0 };
      const down = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
      const want = down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA');
      // Keys are all or nothing, so ease into full steering and let taps be gentle.
      const rate = want === 0 || want * keySteer < 0 ? 9 : 4.5;
      keySteer += clamp(want - keySteer, -rate * dt, rate * dt);
      return { steer: keySteer, throttle: down('ArrowUp', 'KeyW'), brake: down('ArrowDown', 'KeyS') };
    },
  };
}

// Two thumbs on the glass look like a pinch, and Safari zooms the page even where the styles
// say not to. Cancel the touches themselves, but let menus scroll and buttons be tapped.
export function blockZoom() {
  const own = { passive: false }; // Safari ignores preventDefault without this
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  document.addEventListener('touchstart', (e) => { if (!e.target.closest('.cover, #tools')) stop(e); }, own);
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || !e.target.closest('.cover')) stop(e); }, own);
  for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(type, stop, own);

  // If the page is zoomed in anyway, setting the viewport again puts it back.
  const meta = document.querySelector('meta[name=viewport]'), usual = meta.content;
  let turn = 0;
  visualViewport?.addEventListener('resize', () => {
    if (visualViewport.scale > 1.01) meta.content = `${usual},minimum-scale=1${(turn ^= 1) ? '' : '.0'}`;
  });
}

// Runs as soon as a finger lands. A normal click may never come while the other thumb is steering.
export function onPress(button, act) {
  let last = -1e9;
  button.addEventListener('pointerdown', (e) => { if (!e.button) { last = e.timeStamp; act(); } });
  button.addEventListener('click', (e) => { if (e.timeStamp - last > 800) act(); button.blur(); });
}
