// As quatro linhas conservam a ordem dos PNG oficiais. A base da célula é a sola.
const houseCast = { src: 'art/menino.webp' };
function drawBoy(c, atlas, x, y, facing, action, phase, wake) {
  const row = { idle: 0, walk: 1, run: 2, jump: 3 }[action];
  const frame =
    action === 'jump' ? Math.max(0, Math.min(5, Math.floor(phase * 6))) : Math.floor(phase) % 6;
  c.save();
  c.translate(x, y);
  c.rotate(-wake * 1.45);
  c.scale(facing, 1);
  c.drawImage(atlas, frame * 229, row * 229, 229, 229, -39, -78, 78, 78);
  c.restore();
}
function drawFarmer(c, atlas, x, feet, frame, right) {
  const w = atlas.width / 4;
  c.save();
  c.translate(x, feet);
  c.scale(right ? -1 : 1, 1);
  c.drawImage(atlas, frame * w, 0, w, atlas.height, -55, -110, 110, 110);
  c.restore();
}
