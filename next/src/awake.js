// Keeps the screen on while wanted() is true. Shared by the game and the phone joystick page.
//
// Safari only allows the first request right after a tap on this page. Later ones need no tap, so
// a race started from the phone keeps the big screen on once "Use phone as joystick" was pressed.
// The system drops the lock whenever the page is hidden, so it is asked for again on return.
export function keepAwake(wanted) {
  if (!navigator.wakeLock) return () => {};
  let lock = null, asking = false;
  const check = async () => {
    if (!wanted()) { lock?.release(); lock = null; return; }
    if (asking || document.hidden || (lock && !lock.released)) return;
    asking = true;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => setTimeout(check, 500));
    } catch { /* not allowed yet: the next tap asks again */ }
    asking = false;
  };
  for (const type of ['click', 'pointerup', 'keydown']) document.addEventListener(type, () => setTimeout(check));
  document.addEventListener('visibilitychange', check);
  setInterval(check, 5000);
  return check;
}
