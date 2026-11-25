// Capturas da página real. Instrumenta apenas drawImage para observar o quadro em tela.
const { chromium } = require('playwright');
const assert = require('node:assert/strict'),
  path = require('node:path'),
  fs = require('node:fs');
const base = process.env.ELDORIA_URL || 'http://localhost:8130/';
const out = process.argv[2];
if (!out) throw Error('Informe uma pasta para as capturas');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox'],
  });
  try {
    for (const [width, ratio] of [
      [640, '16-9'],
      [720, '18-9'],
      [800, '20-9'],
      [840, '21-9'],
    ]) {
      const p = await browser.newPage({
        viewport: { width, height: 360 },
        deviceScaleFactor: 1.5,
        hasTouch: true,
        isMobile: true,
      });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      const dir = path.join(out, ratio);
      fs.mkdirSync(dir, { recursive: true });
      await p.addInitScript(() => {
        const original = CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage = function (im, ...args) {
          const result = original.call(this, im, ...args),
            m = this.getTransform(),
            src = im.src || '';
          if (/\/(quarto|sala|corredor|largo)\.webp$/.test(src)) window.world = m;
          if (world && src.endsWith('/menino.webp'))
            window.boy = {
              x: (m.e - world.e) / world.a,
              y: (m.f - world.f) / world.d,
              row: args[1],
              scale: world.a,
            };
          if (src.endsWith('/despertar.webp')) window.pose = args[0];
          if (src.endsWith('/passaro.webp')) {
            window.bird ??= new Set();
            bird.add(args[0]);
          }
          return result;
        };
      });
      async function scene(stage, room, x, woke = true) {
        await p.goto(base + 'game/prologue/layout.js');
        await p.evaluate((v) => localStorage.setItem('eldoria_prologue_v1', JSON.stringify(v)), {
          room,
          stage,
          x: (x * 1152) / [690, 642, 628, 1751][room],
          woke,
        });
        await p.goto(base + 'game/prologue/index.html');
        await p.waitForFunction(() => document.querySelector('#loading').hidden && window.world);
      }
      async function shot(name) {
        await p.screenshot({ path: path.join(dir, name + '.jpg'), quality: 89 });
      }
      async function lines() {
        while (await p.locator('#speech').isVisible()) await p.locator('#speech').click();
      }
      await scene(0, 0, 264, false);
      await p.waitForTimeout(1150);
      await shot('01-deitado');
      await lines();
      await p.waitForFunction(() => window.pose === 540);
      await shot('02-sentado');
      await p.waitForFunction(
        () => window.boy?.y === 300 && !document.querySelector('main').classList.contains('bedside'),
      );
      await shot('03-ao-lado-da-cama');
      await scene(1, 0, 337);
      await shot('04-janela');
      await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => bird.size), 1);
      await shot('05-ave-imovel');
      await scene(4, 0, 337);
      await p.waitForFunction(() => bird.size >= 2);
      await shot('06-ave-em-voo');
      await p.waitForTimeout(1400);
      await shot('06b-ave-no-peitoril');
      await scene(1, 1, 248);
      await p.keyboard.down('ArrowRight');
      await p.waitForTimeout(280);
      await p.keyboard.up('ArrowRight');
      assert(Math.abs((await p.evaluate(() => boy.x)) - 261) < 0.05);
      await shot('07-banco-lateral');
      await p.keyboard.down('ArrowRight');
      await p.keyboard.press('Space');
      await p.waitForFunction(() => window.boy?.x >= 281);
      await p.keyboard.up('ArrowRight');
      await shot('08-salto');
      await p.waitForFunction(() => Math.abs(boy.y - 263) < 0.01);
      await shot('08b-pes-no-assento');
      await p.keyboard.down('ArrowRight');
      await p.waitForFunction(() => boy.x > 318 && Math.abs(boy.y - 300) < 0.01);
      await p.keyboard.up('ArrowRight');
      await scene(4, 1, 127);
      await shot('09-lareira');
      await scene(4, 1, 354);
      await shot('10-avo');
      await scene(5, 2, 543);
      await shot('11-porta-azul');
      await p.keyboard.press('KeyE');
      await p.waitForFunction(
        () =>
          document.querySelector('#room').textContent.includes('Largo') &&
          document.querySelector('#loading').hidden,
      );
      await shot('11b-soleira');
      await scene(5, 3, 755);
      await shot('12-poco');
      await scene(5, 3, 1278);
      await shot('13-moradora');
      await p.locator('[data-fullscreen]').click();
      await p.waitForFunction(() => document.fullscreenElement);
      await p.locator('#journal').click();
      await shot('14-hud-tela-cheia');
      await p.keyboard.press('KeyE');
      await p.locator('#speech').waitFor();
      await p.locator('#speech').tap();
      await p.waitForTimeout(180);
      await shot('15-dialogo');
      const savedX = await p.evaluate(() => boy.x);
      await p.evaluate(() => document.exitFullscreen());
      await p.setViewportSize({ width: width - 30, height: 340 });
      assert(Math.abs((await p.evaluate(() => boy.x)) - savedX) < 0.1);
      assert.deepEqual(errors, []);
      console.log('PASS', ratio, 'poses, ave, banco, porta, fullscreen, resize e capturas');
      await p.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
