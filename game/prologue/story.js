// Posições em frações da largura da pintura, independentes do aparelho.
const houseStory = {
  tutorial: 'Use ← → ou A/D para andar. E examina e avança a conversa. Espaço pula.',
  rooms: ['Quarto de Brumavale', 'Sala da lareira', 'Corredor do Limiar'],
  objectives: [
    'Explore o quarto',
    'Descubra por que a casa está tão silenciosa',
    'Investigue as sete marcas',
    'Siga a luz misteriosa',
    'Encontre sua avó',
  ],
  objects: [
    ['bed', 0, 0.21, 'Cama'],
    ['window', 0, 0.51, 'Janela'],
    ['toy', 0, 0.79, 'Brinquedo'],
    ['fire', 1, 0.22, 'Lareira'],
    ['table', 1, 0.6, 'Mesa'],
    ['portrait', 1, 0.82, 'Retrato'],
    ['marks', 2, 0.52, 'Sete marcas'],
    ['door', 2, 0.86, 'Porta azul'],
  ],
  lines: {
    realDoor: ['Vovó abriu o ferrolho. Ouço um carro de bois na rua.'],
    realMarks: [
      'Só sobraram manchas redondas na madeira. Como se alguém tivesse tirado um objeto daqui.',
      'Tem uma fagulha bem na ponta da lenha. Estou olhando faz tempo. Ela não cai.',
    ],
    doorBack: [
      'O mesmo risco na madeira… Eu já passei por aqui!',
      'A mesa debaixo do estandarte. Tinha alguma coisa ali quando eu passei?',
    ],
    wake: ['Vovó…?', 'Já amanheceu?', 'Tem luz na janela. Vou dar uma olhada.'],
    bed: [
      'O cobertor ainda está quentinho. Vovó sempre dobra a ponta assim.',
      'Ontem escondi um botão de madeira debaixo do travesseiro. Ainda está aqui.',
    ],
    toy: [
      'Uma roda do meu cavalinho vive soltando. Vovô prometeu consertar depois do café.',
      'Dei nome pra ele: Trovão. Só que com essa roda ele faz toc… toc… toc. Até eu ando mais rápido.',
    ],
    window: [
      'Ué… por que não estão voando?',
      'Aquele passarinho está com as asas abertas. Nem a folha ao lado dele se mexe.',
    ],
    fire: [
      'Tem brasa debaixo da cinza. Se o fogo estivesse aceso, eu ouviria os estalos daqui.',
      'Tem uma fagulha bem na ponta da lenha. Estou olhando faz tempo. Ela não cai.',
    ],
    table: [
      'Três lugares, como sempre. Mas o pão está inteiro. Quem pôs a mesa?',
      'Vovó sempre tira a pontinha pra mim antes de se sentar. Ela sabe que eu gosto da parte que estala.',
    ],
    portrait: [
      'Vovô diz que ficou muito sério nesse retrato porque teve de ficar parado a tarde inteira.',
      'O nariz está igualzinho. Ele sempre coça o nariz quando conta essa história.',
    ],
    doorQuiet: [
      'Antes de mexer nessa tranca, vou ver se alguém já preparou o café. A mesa está posta… e a lareira?',
    ],
    doorEarly: ['Antes de sair, quero ver o que tem de estranho no quarto.'],
    door: ['Vou espiar lá fora.', 'Engraçado. A porta da rua nunca teve esse risco perto do ferrolho.'],
    marksEarly: ['Tem alguma coisa entre as sombras da mesa. Daqui mal consigo ver.'],
    marks: [
      'Eu não lembro disso aqui…',
      'Uma, duas… sete. Quem colocou essas marcas?',
      'Todas têm o tamanho da unha do meu dedo. Uma está mais fria que as outras.',
      'Tem uma luz perto da porta. Parece que alguém me chama.',
    ],
    light: [['Voz distante', '… vem…'], 'Tem alguém aí…?'],
    again: [['Avó', 'Meu querido, acordou? O café está quase pronto!'], 'Foi… um sonho?'],
    realWindow: ['O passarinho pousou no beiral. Agora consigo ouvir o canto dele.'],
    realBed: ['Estou no mesmo lugar. Até a ponta do cobertor está dobrada.'],
    realFire: ['Agora sim. O fogo está crepitando, e tem cheiro de pão.'],
    grandma: [
      ['Avó', 'Vem, meu querido. Separei a pontinha do pão para você.'],
      'Vovó… aí, perto da sua mão.',
      ['Avó', 'Este pratinho? Aqui está.'],
      'Debaixo dele… as mesmas sete marcas.',
    ],
  },
};
