// Atlas provisório exclusivo do prólogo. Cada recorte termina na sola dos pés.
const houseCast = {
  src: 'art/familia.webp',
  rects: [
    [98, 2, 43, 128],
    [320, 2, 79, 128],
    [578, 2, 43, 128],
    [797, 2, 86, 128],
    [72, 134, 95, 128],
    [247, 186, 226, 76],
    [564, 134, 71, 128],
    [788, 134, 103, 128],
  ],
  poses: { idle: [0], walk: [1, 2, 3, 0], jump: [4], sleep: [5], grandma: [6, 7] },
};
function drawHouseActor(ctx, atlas, pose, x, feet, height, facing, phase) {
  const sequence = houseCast.poses[pose];
  const frame = sequence[Math.floor(phase) % sequence.length];
  const [sx, sy, w, h] = houseCast.rects[frame];
  const width = (height * w) / h;
  ctx.save();
  ctx.translate(x, feet);
  ctx.scale(pose === 'grandma' || pose === 'sleep' ? 1 : facing, 1);
  if (pose === 'idle' || pose === 'sleep') ctx.rotate(Math.sin(phase * 2) * 0.009);
  if (pose === 'jump') ctx.rotate((Math.min(1, Math.max(0, phase)) - 0.5) * 0.22);
  ctx.drawImage(atlas, sx, sy, w, h, -width / 2, -height, width, height);
  ctx.restore();
}
