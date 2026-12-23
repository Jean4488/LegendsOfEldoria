const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const url = process.env.ELDORIA_URL || 'http://127.0.0.1:8104/';
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox'],
  });
  try {
    await Promise.all(
      [640, 720, 800, 840].map(async (width) => {
        const p = await b.newPage({
          viewport: { width, height: 360 },
          deviceScaleFactor: 1.5,
          hasTouch: true,
        });
        const errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        p.on('response', (r) => {
          if (r.status() >= 400) errors.push(r.url());
        });
        await p.goto(url + 'Index.html');
        await p.getByRole('button', { name: 'Novo Jogo', exact: true }).click();
        await p.getByText('Sim, Iniciar').click();
        await p.waitForURL('**/cutscene/index.html');
        await p.locator('#skip').click();
        await p.waitForURL('**/prologue/index.html*');
        const speak = p.locator('#speech'),
          use = p.locator('#use');
        async function lines() {
          while (await speak.isVisible()) await speak.click();
        }
        async function walk(id, dir = 1) {
          const key = dir === 1 ? 'ArrowRight' : 'ArrowLeft';
          await p.keyboard.down(key);
          const hop = setInterval(() => p.keyboard.press('Space').catch(() => {}), 800);
          try {
            await p.waitForFunction(
              (id) =>
                document.querySelector('#use').textContent === id &&
                !document.querySelector('#use').disabled,
              id,
              { timeout: 23000 },
            );
          } finally {
            clearInterval(hop);
            await p.keyboard.up(key);
          }
        }
        async function examine(id, dir = 1) {
          await walk(id, dir);
          await p.keyboard.press('KeyE');
          await lines();
        }
        await speak.waitFor();
        await lines();
        await examine('Cama');
        await p.locator('#jump').tap();
        await p.waitForTimeout(750);
        await walk('Janela');
        await p.keyboard.press('KeyE');
        await lines();
        await examine('Brinquedo');
        await examine('Lareira');
        await examine('Mesa');
        await examine('Retrato');
        await examine('Porta azul');
        await use.waitFor();
        await walk('Sete marcas');
        await p.keyboard.press('KeyE');
        await p.locator('#fit').click();
        assert.match(await p.locator('#angle').textContent(), /balança/);
        for (let i = 0; i < 6; i++) await p.locator('#turn').click();
        await p.locator('#fit').click();
        await lines();
        await p.keyboard.down('ArrowRight');
        await speak.waitFor({ timeout: 15000 });
        await p.keyboard.up('ArrowRight');
        await lines();
        await p.waitForFunction(() =>
          document.querySelector('#quest').textContent.includes('Encontre seu avô'),
        );
        await lines();
        await p.locator('#menu').click();
        await p.getByRole('button', { name: 'Continuar', exact: true }).click();
        await p.waitForURL('**/prologue/index.html');
        await p.waitForFunction(() => document.querySelector('#loading').hidden);
        await examine('Janela');
        await examine('Lareira');
        await walk('Avô');
        await p.keyboard.press('KeyE');
        await lines();
        await walk('Porta azul');
        await p.keyboard.press('KeyE');
        await p.waitForFunction(() =>
          document.querySelector('#room').textContent.includes('Brumavale ·'),
        );
        await p.waitForFunction(() => document.querySelector('#loading').hidden);
        await examine('Poço');
        await examine('Erguer balde');
        await examine('Moradora');
        // Continuação: broa da moradora, entrega ao avô e gancho no largo.
        await examine('Moradora');
        assert(
          await p.evaluate(() => JSON.parse(localStorage.eldoria_prologue_v1).seen.broa === true),
        );
        await examine('Porta azul', -1);
        await examine('Sala', -1);
        await examine('Avô', -1);
        assert(
          await p.evaluate(
            () => JSON.parse(localStorage.eldoria_prologue_v1).seen.delivered === true,
          ),
        );
        await examine('Porta azul');
        await p.waitForFunction(() => document.querySelector('#loading').hidden);
        await p.keyboard.down('ArrowRight');
        await speak.waitFor({ timeout: 15000 });
        await p.keyboard.up('ArrowRight');
        await lines();
        assert(
          await p.evaluate(() => JSON.parse(localStorage.eldoria_prologue_v1).seen.hook === true),
        );
        await p.locator('#journal').click();
        assert(await p.locator('#quest').isVisible());
        assert((await p.locator('#quest').textContent()).includes('continua'));
        await p.locator('#menu').click();
        await p.evaluate(() => localStorage.setItem('eldoria_save_data', '{"checkpointId":"legacy"}'));
        await p.getByRole('button', { name: 'Continuar', exact: true }).click();
        await p.waitForURL('**/prologue/index.html');
        await p.waitForFunction(() => document.querySelector('#room').textContent.includes('Largo'));
        assert(await p.locator('#quest').isVisible());
        assert.equal(
          await p.evaluate(() => localStorage.eldoria_save_data),
          '{"checkpointId":"legacy"}',
        );
        assert.deepEqual(errors, []);
        console.log(
          'PASS',
          width,
          'menu, cutscene skip, six objects + toys/portrait, quests, two worlds, save, disc, village, journal, narrative continue with legacy save',
        );
        await p.close();
      }),
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
