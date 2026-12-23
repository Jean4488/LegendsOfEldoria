// A ativação pertence ao documento atual. Tentar uma vez no gesto de entrada;
// o botão explícito permite nova tentativa após recusa ou saída pelo navegador.
(() => {
  const manual = document.querySelector('[data-fullscreen]');
  const menu = document.getElementById('game-container');
  let automatic = true,
    pending = false;
  function sync() {
    if (manual) manual.hidden = !!document.fullscreenElement || !document.fullscreenEnabled;
    if (document.fullscreenElement && screen.orientation?.lock) {
      try {
        screen.orientation.lock('landscape').catch(() => {});
      } catch {}
    }
  }
  async function enter() {
    if (pending || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    pending = true;
    try {
      await document.documentElement.requestFullscreen();
    } catch {
    } finally {
      pending = false;
    }
  }
  function gesture(event) {
    if (
      !event.isTrusted ||
      !automatic ||
      event.target.closest('[data-fullscreen],#quick-fullscreen,#btn-fullscreen')
    )
      return;
    if (
      menu &&
      !event.target.closest('.hit-new,.hit-continue,#screen-newgame .panel-buttons button:first-child')
    )
      return;
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    automatic = false;
    enter();
  }
  manual?.addEventListener('click', enter);
  document.addEventListener('click', gesture, Boolean(menu));
  if (!menu) {
    document.addEventListener(
      'pointerup',
      (e) => {
        if (e.target.closest('#left,#right,#jump')) gesture(e);
      },
      true,
    );
    document.addEventListener(
      'keydown',
      (e) => {
        if (!e.repeat && !['Escape', 'Tab'].includes(e.key)) gesture(e);
      },
      true,
    );
  }
  document.addEventListener('fullscreenchange', sync);
  sync();
})();
