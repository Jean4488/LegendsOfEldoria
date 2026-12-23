// 60 unidades por metro. Todas as superfícies e âncoras usam coordenadas locais do cômodo.
// O chão da faixa de circulação foi registrado no mesmo y nas quatro pinturas.
const houseLayout = {
  floor: 300,
  viewHeight: 380,
  halfBody: 6,
  childHeight: 75,
  adultHeight: 100,
  rooms: [
    {
      width: 690,
      // O banquinho fica encostado na parede, atrás da faixa de circulação
      // (como a mesa e a lareira): sólido, ele prendia o menino entre o
      // colchão e ele logo ao despertar (B01). O menino passa na frente dele.
      solids: [
        { id: 'colchão', left: 124, right: 257, top: 265 },
        { id: 'baú', left: 481, right: 566, top: 251 },
      ],
      // O ponto da cama fica acima do colchão para o losango indicador não
      // cobrir o cabelo/rosto do menino ao lado da cama (B05).
      points: { toKitchen: [648, 226], bed: [258, 232], window: [337, 164], toy: [522, 220] },
    },
    {
      width: 642,
      solids: [{ id: 'banco', left: 267, right: 309, top: 263 }],
      points: {
        toBed: [31, 226],
        toHall: [600, 226],
        fire: [126, 242],
        table: [427, 240],
        portrait: [536, 194],
      },
    },
    { width: 628, solids: [], points: { fromHall: [31, 226], marks: [333, 241], door: [543, 217] } },
    { width: 1751, solids: [], points: { home: [102, 214], well: [777, 177] } },
  ],
};
// Geometria de faixa: móveis contra a parede ficam atrás do caminho. O assento do banco,
// o colchão e o baú interceptam a faixa. Resolver a lateral antes da queda evita subir pela quina.
function moveHouseBody(room, x, y, dx, dy) {
  const half = houseLayout.halfBody;
  let dest = x + dx;
  for (const o of room.solids) {
    if (y <= o.top + 0.001) continue;
    if (dx > 0 && x + half <= o.left + 0.001) dest = Math.min(dest, o.left - half);
    if (dx < 0 && x - half >= o.right - 0.001) dest = Math.max(dest, o.right + half);
  }
  const floor = surfaceAt(room, dest);
  const feet = Math.min(floor, y + dy);
  return { x: dest, y: feet, grounded: feet === floor };
}
function surfaceAt(room, x) {
  return room.solids.reduce(
    (height, o) =>
      x + houseLayout.halfBody > o.left + 0.001 && x - houseLayout.halfBody < o.right - 0.001
        ? Math.min(height, o.top)
        : height,
    houseLayout.floor,
  );
}

// Estas soleiras nunca mudam de destino entre o Limiar e a casa real.
// A porta azul usa o evento narrativo próprio.
const indoorDoors = {
  toKitchen: { from: 0, to: 1, arrival: 56, label: 'Sala' },
  toBed: { from: 1, to: 0, arrival: 620, label: 'Quarto' },
  toHall: { from: 1, to: 2, arrival: 56, label: 'Corredor' },
  fromHall: { from: 2, to: 1, arrival: 570, label: 'Sala' },
};
