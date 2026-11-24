// Segundos desde o início do filme. Tempos da montagem de Voz 2.mp3.
const opening = {
    duration: 78,
    narration: 'audio/narracao.mp3',
    score: 'audio/vigilia.mp3',
    scenes: [
        { start: 0, art: 'art/planos-1.webp',
          planes: [[0, 1273, 518, 7, 0], [522, 1280, 720, 0, 0], [1246, 449, 371, 0, 349]], cast: 'art/moradores.webp' },
        { start: 15.3, art: 'art/planos-2.webp',
          planes: [[0, 1380, 659, 43, 0], [663, 1632, 720, -176, 0], [1387, 396, 454, -176, 0]], cast: 'art/moradores.webp' },
        { start: 32.2, art: 'art/planos-3.webp',
          planes: [[0, 1157, 720, 123, 0], [724, 1175, 720, 0, 0], [1448, 604, 207, 0, 513]], cast: 'art/magos.webp' },
        { start: 44.6, art: 'art/planos-4.webp',
          planes: [[0, 1232, 521, 171, 0], [525, 1632, 720, -176, 0], [1249, 582, 170, -176, 550]] },
        { start: 57, art: 'art/planos-5.webp',
          planes: [[0, 918, 532, 362, 0], [536, 1280, 720, 0, 0], [1260, 483, 720, 0, 0]] },
        { start: 66.5, art: 'art/planos-6.webp',
          planes: [[0, 1105, 439, 12, 0], [443, 1280, 720, 0, 0], [1167, 236, 216, 1044, 504]], cast: 'art/moradores.webp' }
    ],
    intertitles: [
        [45.6, 50.8, 'A ordem dos magos acende as Sete Chamas da Vigília.'],
        [67.6, 71.7, 'Muitos séculos depois · Vila de Brumavale'],
        [72.6, 76.8, 'Nesta casa dorme um menino de nove anos.']
    ],
    cues: [
        [0.7, 5.16, 'Há muitos séculos, Eldoria florescia sob um céu sereno.'],
        [6.1, 10.74, 'Seus reinos prosperavam, suas torres iluminavam a noite,'],
        [11.5, 14.82, 'e ninguém temia o que existia além das estrelas.'],
        [15.68, 19.43, 'Mas, em uma única noite, tudo mudou.'],
        [20.33, 21.68, 'O céu se partiu.'],
        [22.44, 25.12, 'Das fendas surgiu uma escuridão antiga.'],
        [26.1, 29.86, 'O Véu, que separava nosso mundo do desconhecido,'],
        [30.38, 31.82, 'havia sido rompido.'],
        [32.76, 36.39, 'As sombras avançaram sobre cidades e florestas.'],
        [37.3, 41.22, 'E, por onde passavam, não levavam apenas vidas.'],
        [42.03, 44.03, 'Levavam também as lembranças.'],
        [58.06, 60.56, 'Mas nenhuma chama arde para sempre.'],
        [61.62, 66.37, 'Nas profundezas do reino, uma das sete começa a se apagar.']
    ]
};
