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
  function next() {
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
    text.textContent = line;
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
