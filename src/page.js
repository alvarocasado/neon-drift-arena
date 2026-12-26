// Small helpers for the page itself.
export const $ = (id) => document.getElementById(id);

// Things kept on this device, or only until the tab closes. In private browsing nothing is kept, and the game goes on.
const box = (name) => ({
  get(key) { try { return window[name].getItem(key); } catch { return null; } },
  set(key, value) { try { window[name].setItem(key, value); } catch { /* private browsing */ } },
  remove(key) { try { window[name].removeItem(key); } catch { /* private browsing */ } },
});
export const kept = box('localStorage'), tab = box('sessionStorage');
