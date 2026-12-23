const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const url = process.env.ELDORIA_URL || 'http://127.0.0.1:8130/';
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox'],
  });
  try {
    const p = await b.newPage({ viewport: { width: 800, height: 360 }, hasTouch: true });
    await p.addInitScript(() => {
      window.attempts = 0;
      Element.prototype.requestFullscreen = async function () {
        attempts++;
        throw new DOMException('denied', 'NotAllowedError');
      };
    });
    await p.goto(url + 'Index.html');
    await p.getByRole('button', { name: 'Novo Jogo', exact: true }).click();
    assert.equal(await p.evaluate(() => attempts), 1);
    await p.getByText('Sim, Iniciar').click();
    await p.locator('#skip').click();
    await p.locator('#speech').waitFor();
    await p.locator('[data-fullscreen]').click();
    assert(await p.evaluate(() => attempts > 0));
    assert(await p.locator('#speech').isVisible());
    for (const [room, x, label, dest] of [
      [0, 646, 'Sala', 1],
      [1, 31, 'Quarto', 0],
      [1, 600, 'Corredor', 2],
      [2, 31, 'Sala', 1],
      [2, 543, 'Porta azul', 3],
      [3, 102, 'Porta azul', 2],
    ]) {
      await p.goto(url + 'game/prologue/layout.js');
      await p.evaluate(
        ([room, x, w]) =>
          localStorage.setItem(
            'eldoria_prologue_v1',
            JSON.stringify({ woke: true, stage: 5, room, x: (x * 1152) / w }),
          ),
        [room, x, [690, 642, 628, 1751][room]],
      );
      await p.goto(url + 'game/prologue/index.html');
      await p.waitForFunction((label) => document.querySelector('#use').textContent === label, label);
      await p.locator('#use').tap();
      await p.waitForFunction(
        (dest) => JSON.parse(localStorage.eldoria_prologue_v1).room === dest,
        dest,
      );
    }
    console.log('PASS 6 ligações de ida/volta, fullscreen negado e nova tentativa manual');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
