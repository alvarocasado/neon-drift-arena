// The copy of the game for CrazyGames, made by tools/crazygames.mjs. Everywhere else on is false and nothing here does anything.
// Their SDK hears when someone is really playing, and can ask for silence. The game goes on without it, for example when it is blocked.
const SILENT = 'muteAudio';

export function createPortal({ onMute = () => {} } = {}) {
  const portal = { on: document.documentElement.dataset.portal === 'crazygames', playing };
  let game = null, wanted = false, told = false;

  const tell = () => {
    if (!game || wanted === told) return;
    told = wanted;
    try { if (wanted) game.gameplayStart(); else game.gameplayStop(); } catch (error) { console.warn('CrazyGames', error); }
  };
  function playing(yes) { wanted = yes; tell(); }

  async function meet() {
    const sdk = window.CrazyGames?.SDK;
    if (!sdk) return;
    await sdk.init();
    if (sdk.environment === 'disabled') return; // on a site that isn't theirs
    game = sdk.game;
    const listen = (settings) => onMute(settings?.[SILENT] === true);
    listen(game.settings);
    game.addSettingsChangeListener?.(listen);
    tell();
  }
  if (portal.on) meet().catch((error) => console.warn('CrazyGames', error));
  return portal;
}
