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

// Aviso de orientação: em retrato sugere girar o aparelho, sem travar o
// jogo. Quem preferir continuar em retrato dispensa o aviso (vale pela
// sessão) e segue jogando normalmente.
(() => {
  const KEY = 'eldoria_rotate_dismissed';
  let dismissed = false;
  try {
    dismissed = sessionStorage.getItem(KEY) === '1';
  } catch {}
  const hint = document.createElement('div');
  hint.id = 'rotate-hint';
  hint.setAttribute('role', 'status');
  hint.hidden = true;
  const text = document.createElement('span');
  text.textContent = '↻ Gire o aparelho para jogar em paisagem';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Continuar assim';
  close.setAttribute('aria-label', 'Dispensar aviso e continuar em retrato');
  close.addEventListener('click', () => {
    dismissed = true;
    hint.hidden = true;
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {}
  });
  hint.append(text, close);
  document.body.append(hint);
  const portrait = window.matchMedia('(orientation: portrait)');
  function sync() {
    hint.hidden = dismissed || !portrait.matches || window.innerWidth >= 1024;
  }
  portrait.addEventListener?.('change', sync);
  window.addEventListener('resize', sync);
  window.addEventListener('orientationchange', sync);
  sync();
})();
