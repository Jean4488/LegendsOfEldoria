const houseCast = { src: 'art/menino.webp' };
function drawBoy(c, atlas, x, y, facing, action, phase, squash = 0) {
  const row = { idle: 0, walk: 1, run: 2, jump: 3 }[action];
  const frame =
    action === 'jump' ? Math.min(5, Math.floor(Math.max(0, phase) * 6)) : Math.floor(phase) % 6;
  const size = houseLayout.childHeight;
  c.save();
  c.translate(x, y);
  // Squash do pouso: comprime na vertical mantendo os pés no chão.
  c.scale(facing, 1 - squash);
  c.drawImage(atlas, frame * 229, row * 229, 229, 229, -size / 2, -size, size, size);
  c.restore();
}
function drawFarmer(c, atlas, x, feet, frame, right) {
  const w = atlas.width / 4,
    h = houseLayout.adultHeight;
  c.save();
  c.translate(x, feet);
  c.scale(right ? -1 : 1, 1);
  c.drawImage(atlas, frame * w, 0, w, atlas.height, -h / 2, -h, h, h);
  c.restore();
}
// Poses suplementares registradas na superfície: cabeça no travesseiro, quadril no
// colchão e depois sola no piso. Não transformam o quadro oficial de idle em pose de sono.
function drawWaking(c, atlas, boy, t) {
  function pose(rect, x, base, height) {
    const [sx, sy, w, h] = rect;
    c.drawImage(atlas, sx, sy, w, h, x, base - height, (w / h) * height, height);
  }
  if (t < 0.32) pose([5, 140, 230, 98], 139, 266, 30);
  else if (t < 0.8) pose([245, 98, 230, 140], 145, 266, 42);
  else if (t < 1.12) pose([540, 8, 120, 230], 177, 287, 60);
  else if (t < 2.04) drawBoy(c, boy, 188 + (t - 1.12) * 72, 265, 1, 'walk', (t - 1.12) * 9);
  else {
    const u = Math.min(1, (t - 2.04) / 0.46);
    drawBoy(c, boy, 254 + 10 * u, 265 + 35 * u * u, 1, 'jump', 0.55 + u * 0.44);
  }
}
function drawRobin(c, atlas, t, real) {
  const rects = [
    [5, 38, 230, 200],
    [256, 8, 208, 230],
    [485, 27, 230, 211],
    [742, 8, 196, 230],
  ];
  // Na casa real a ave pousa no beiral, decola, dá uma volta e pousa de
  // novo no mesmo ponto, sem salto de posição entre ciclos (B04).
  // No Limiar ela segue imóvel de asas abertas: é a pista intencional.
  const phase = t % 9,
    flying = real && phase >= 5.5 && phase < 8.5;
  const u = flying ? (phase - 5.5) / 3 : 0,
    arc = Math.sin(Math.PI * u);
  const frame = !real
    ? 3
    : flying
      ? Math.floor(phase * 7) % 2
        ? 2
        : 3
      : phase > 3 && phase < 4
        ? 1
        : 0;
  const [sx, sy, w, h] = rects[frame],
    width = [14, 12.5, 14.5, 14][frame];
  const x = real ? 344 - 30 * arc : 333,
    y = real ? 197 - 34 * arc : 183;
  c.drawImage(atlas, sx, sy, w, h, x - width / 2, y - (width * h) / w, width, (width * h) / w);
}
