// Segundos desde o início do filme. Grave a voz com as pausas desta guia.
const opening = {
    duration: 78,
    narration: null, // 'audio/narracao.mp3' quando a gravação for aprovada
    score: 'audio/vigilia.mp3',
    scenes: [
        { start: 0, art: 'art/scene-1.webp' },
        { start: 12, art: 'art/scene-2.webp' },
        { start: 25, art: 'art/scene-3.webp' },
        { start: 38, art: 'art/scene-4.webp' },
        { start: 52, art: 'art/scene-5.webp' },
        { start: 64, art: 'art/scene-6.webp' }
    ],
    cues: [
        [1.4, 5.8, 'Há muitos séculos, Eldoria adormecia ao som dos rios.'],
        [6.1, 11, 'Nas torres do vale, a última luz esperava o último viajante.'],
        [13.0, 16.4, 'Até que, numa noite sem trovão, o céu se partiu.'],
        [17.1, 22.1, 'Pela ferida, algo atravessou a fronteira que os antigos chamavam de Véu.'],
        [22.7, 24.9, 'Foi a Noite Estilhaçada.'],
        [26.1, 30.5, 'Quando a sombra alcançou as muralhas, uma antiga ordem de magos respondeu.'],
        [31.4, 36.9, 'Firmaram os pés na pedra. E, juntos, ergueram as mãos.'],
        [39.2, 43.2, 'Uma a uma, acenderam as Sete Chamas da Vigília.'],
        [45.1, 50.6, 'De colina em colina, a luz fechou a ferida. Eldoria voltou a respirar.'],
        [53, 57.7, 'Os séculos cobriram as pedras. O que fora lembrança virou lenda.'],
        [59.1, 63.2, 'Até que uma das sete chamas começou a vacilar.'],
        [65.6, 69.8, 'Longe dali, amanhece na Vila de Brumavale.'],
        [71, 76.8, 'Nesta casa, um menino de nove anos ainda dorme. Sua história começa aqui.']
    ]
};
