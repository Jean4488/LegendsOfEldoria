// Cada entrada é uma fala do protagonista ou [nome, texto, retrato opcional].
function createDialogue(button) {
  const name = button.querySelector('small'),
    text = button.querySelector('span');
  const portrait = new Image();
  portrait.alt = '';
  portrait.style.cssText = 'float:left;width:42px;height:42px;object-fit:contain';
  button.prepend(portrait);
  let queue = [],
    finish;
  let timer = 0,
    full = '',
    count = 0;
  const segmenter =
    typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter('pt-BR', { granularity: 'grapheme' })
      : null;
  let letters = [];
  function reveal() {
    clearTimeout(timer);
    count = letters.length;
    text.textContent = full;
  }
  function type() {
    if (document.hidden) {
      timer = setTimeout(type, 180);
      return;
    }
    text.textContent = letters.slice(0, ++count).join('');
    if (count < letters.length) timer = setTimeout(type, /[.,!?…]/.test(letters[count - 1]) ? 175 : 24);
  }
  window.addEventListener('pagehide', () => clearTimeout(timer));
  function next() {
    if (count < letters.length) {
      reveal();
      return;
    }
    if (!queue.length) {
      button.hidden = true;
      const done = finish;
      finish = null;
      if (done) done();
      return;
    }
    const entry = queue.shift();
    const [who, line, art] = Array.isArray(entry) ? entry : ['Menino', entry];
    name.textContent = who;
    full = line.normalize('NFC');
    letters = segmenter ? Array.from(segmenter.segment(full), (g) => g.segment) : Array.from(full);
    count = 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) reveal();
    else type();
    portrait.hidden = !art;
    if (art) portrait.src = art;
  }
  return {
    get active() {
      return !button.hidden;
    },
    next,
    show(lines, done) {
      queue = lines.slice();
      finish = done;
      button.hidden = false;
      next();
    },
  };
}
