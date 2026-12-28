import { type Counts, TOWN_LIMITS } from '../../../shared/newyear.ts'
import type { TownWords } from './en.ts'

/** Brazilian Portuguese, speaking to one person as "você", like the garden's. The town is a "cidadezinha", a lantern a "lanterna", and fireworks are "fogos". */

const CAPSULES_OPEN = '31 de dezembro de 2027'

const fireworks = (n: number) => (n === 1 ? '1 fogo de artifício' : `${n} fogos de artifício`)
const lanterns = (n: number) => (n === 1 ? '1 lanterna' : `${n} lanternas`)
const gifts = ({ firework, lantern }: Counts) => [firework && fireworks(firework), lantern && lanterns(lantern)].filter(Boolean).join(' e ')
const sky = ({ firework, lantern }: Counts) => firework + lantern
const remain = (n: number) => (n === 1 ? 'resta\u00A01' : `restam\u00A0${n}`)

/** Browsers only know cities by their English names, and Salvador as Bahia. */
const CITIES: Record<string, string> = {
  'Sao Paulo': 'São Paulo', Bahia: 'Salvador', Belem: 'Belém', Cuiaba: 'Cuiabá', Maceio: 'Maceió', Santarem: 'Santarém', Araguaina: 'Araguaína', Eirunepe: 'Eirunepé',
  Noronha: 'Fernando de Noronha', Lisbon: 'Lisboa', 'New York': 'Nova York', London: 'Londres', Tokyo: 'Tóquio',
}

const pt: TownWords = {
  townOf: (name) => `Cidadezinha de ${name}`,
  looks: {
    houses: { cottage: 'De campo', gabled: 'Altas', cabin: 'De troncos', casita: 'De adobe' },
    tower: { stone: 'Pedra', timber: 'Madeira', brick: 'Tijolo', lighthouse: 'Farol' },
    trees: { fir: 'Pinheiros', lights: 'Pinheiros com luzes', birch: 'Bétulas', berry: 'Frutinhas' },
    bowl: { celadon: 'Celadon', cobalt: 'Cobalto', oat: 'Aveia', rose: 'Rosa', ink: 'Tinta', butter: 'Manteiga', lilac: 'Lilás', snow: 'Neve' },
    paint: { plain: 'Liso', bands: 'Faixas', checks: 'Xadrez', flakes: 'Flocos', stars: 'Estrelas', scallops: 'Ondas' },
    visitor: { snowman: 'Boneco de neve', fox: 'Raposa', penguin: 'Pinguim', cat: 'Gato', rabbit: 'Coelho', bear: 'Urso' },
    extra: { none: 'Nada', rink: 'Pista de gelo', train: 'Trem', market: 'Feirinha', carousel: 'Carrossel', bonfire: 'Fogueira' },
    sky: { clear: 'Limpo', moon: 'Lua', aurora: 'Aurora', snowfall: 'Neve', ember: 'Brasa' },
  },
  shapes: {
    peony: 'Peônia', willow: 'Chorão', palm: 'Palmeira', ring: 'Anel', heart: 'Coração', star: 'Estrela', bloom: 'Flor', spiral: 'Espiral', crackle: 'Estalos', egg: 'Ovo',
  },
  sparks: {
    gold: 'Ouro', ember: 'Brasa', scarlet: 'Rubi', rose: 'Rosa', orchid: 'Lilás', ice: 'Gelo', sea: 'Mar', lime: 'Limão', snow: 'Neve', copper: 'Cobre', royal: 'Azul', honey: 'Mel',
  },
  forms: { sky: 'Clássica', globe: 'Globo', star: 'Estrela', house: 'Casinha' },
  patterns: { plain: 'Lisa', waves: 'Ondas', flakes: 'Flocos', petals: 'Pétalas', hearts: 'Corações' },
  papers: { cream: 'Creme', amber: 'Âmbar', coral: 'Coral', blush: 'Rosa', jade: 'Jade', sky: 'Céu', plum: 'Ameixa', white: 'Branco' },
  cases: { tin: 'Lata', jar: 'Pote', chest: 'Baú', egg: 'Ovo' },
  sign: (name) => ({ line: name, word: 'cidadezinha de', wordFirst: true }),

  noScene: 'Este navegador não consegue mostrar a cidadezinha em 3D. Todo o resto funciona.',
  sceneOffline: 'A cidadezinha em 3D não carregou. Confira sua conexão e recarregue a página.',
  loading: 'Carregando a cidadezinha',
  makeATown: 'Fazer uma cidadezinha',
  makeYourOwn: 'Faça a sua cidadezinha',
  makeAnother: 'Fazer outra cidadezinha',
  editTown: 'Editar cidadezinha',
  townCode: 'Código da cidadezinha',
  days: (n) => (n === 1 ? 'dia' : 'dias'),
  hours: (n) => (n === 1 ? 'hora' : 'horas'),
  minutes: (n) => (n === 1 ? 'minuto' : 'minutos'),
  seconds: (n) => (n === 1 ? 'segundo' : 'segundos'),
  leftSpoken: (days, hours, minutes) => {
    const inHours = hours === 1 ? '1 hora' : `${hours} horas`
    const inMinutes = minutes === 1 ? '1 minuto' : `${minutes} minutos`
    if (days > 0) return `${days === 1 ? 'Falta 1 dia' : `Faltam ${days} dias`} e ${inHours} para a meia-noite`
    if (hours > 0) return `${hours === 1 ? 'Falta' : 'Faltam'} ${inHours} e ${inMinutes} para a meia-noite`
    if (minutes > 0) return `${minutes === 1 ? 'Falta' : 'Faltam'} ${inMinutes} para a meia-noite`
    return 'Falta menos de um minuto para a meia-noite'
  },

  remindMe: 'Me lembre',
  remindMidnight: 'Me lembre à meia\u2060-\u2060noite',
  reminded: 'Abra o arquivo que você acabou de receber para colocar na sua agenda.',
  remindOwner: (name) => `Fogos na cidadezinha de ${name}`,
  remindOwnerBody: 'Abra sua cidadezinha antes da meia-noite e deixe a página aberta. O show começa sozinho.',
  remindFriend: (name) => `Meia-noite na cidadezinha de ${name}`,
  remindFriendBody: (name) => `Os fogos para ${name} sobem agora. Abra a página para ver.`,
  remindCapsules: (name) => `Desenterrar as previsões na cidadezinha de ${name}`,
  remindCapsulesBody: 'Elas foram enterradas no Ano-Novo e já podem ser abertas hoje.',

  skyTitle: 'Fogos',
  skyAccent: 'à meia-noite',
  skyIntro: 'Compartilhe sua cidadezinha. Cada fogo de artifício revela o desejo de um amigo.',
  phoneHero: 'Fogos à meia-noite',
  phoneInvite: 'Envie um desejo para a meia-noite.',
  phoneWaiting: (counts: Counts) => gifts(counts) || 'Compartilhe sua cidade para receber desejos.',
  phoneCodes: 'Com os dois códigos, seus amigos entram em',
  phonePrivate: 'Guarde seu link privado. Não compartilhe.',
  headline: 'fogos dos seus amigos à meia-noite',
  hero: ['Seus amigos mandam os fogos.', 'A virada solta todos.'],
  pitch: 'Faça uma cidadezinha com neve e compartilhe o link. Cada fogo de artifício se abre na virada do ano, com um desejo para você lá dentro.',
  untilMidnight: (days, time) => `${days === 0 ? '' : days === 1 ? '1 dia e ' : `${days} dias e `}${time} até a sua meia-noite`,
  deleted: 'Sua cidadezinha e tudo o que havia nela foram apagados.',
  welcome: (n) => `Que bom ver você de novo! ${n > 1 ? 'Suas cidadezinhas continuam' : 'Sua cidadezinha continua'} debaixo da neve.`,
  makeMine: 'Fazer minha cidadezinha',
  goTo: (name) => (name ? `Ir para a cidadezinha de ${name}` : 'Ir para a minha cidadezinha'),
  showFirst: 'Ver um show primeiro',
  watchAShow: 'Ver um show',
  haveCodes: 'Tenho códigos de visita',
  // Not "spring is next": in Brazil autumn is.
  heroAfter: ['Já é 2027.', 'Agora vem a Páscoa.'],
  pitchAfter: 'Aí onde você está já passou da meia-noite, então não dá mais para fazer cidadezinhas. Na Páscoa, seus amigos escondem ovos pintados em um jardinzinho, cada um com um bilhete dentro.',
  easterGarden: 'Faça seu jardim de Páscoa',

  build: 'Monte sua cidadezinha',
  townParts: 'Partes da cidadezinha',
  parts: { houses: 'Casas', tower: 'Torre', trees: 'Árvores', bowl: 'Vaso', visitor: 'Visitante', extra: 'Extra', sky: 'Céu' },
  whoseTown: 'De quem é a cidadezinha?',
  nameMissing: 'Escreva um nome para saberem de quem é a cidadezinha.',
  startsAt: (city) => `O show começa à meia-noite do Ano-Novo, ${city ? `no horário de ${CITIES[city] ?? city}` : 'no seu fuso horário'}.`,
  building: 'Montando…',
  editTitle: 'Edite sua cidadezinha',

  noPage: 'Não há nenhuma página aqui',
  noPageBody: 'Talvez faltem algumas letras no link. Se alguém mandou para você, peça para enviar de novo.',
  toStart: 'Ir para o início',
  townMissing: 'Esta cidadezinha não está aqui',
  townFailed: 'A cidadezinha não carregou',
  finding: 'Procurando a cidadezinha…',
  badLink: 'Esse link privado não é desta cidadezinha. Confira se você copiou tudo.',

  waiting: (counts) => (sky(counts) === 0 ? 'Ainda não há fogos. Compartilhe o link para receber os primeiros.' : `${gifts(counts)} esperando na neve.`),
  opensItself: 'Abra esta página antes da meia-noite e deixe aberta. O show começa sozinho.',
  saved: 'Suas mudanças foram salvas.',
  stopped: 'Por enquanto, ninguém pode mandar mais.',
  shareText: 'Fiz uma cidadezinha com neve. Mande um fogo de artifício com um desejo dentro, e eu leio quando ele se abrir, na virada do ano.',
  buryPrediction: 'Enterrar previsão',
  soon: 'Já é quase meia-noite',
  soonBody: 'Deixe esta página aberta. O show começa sozinho.',
  soundOn: 'Ligar o som',
  soundReady: 'O som está ligado.',

  allowNew: 'Voltar a receber',
  stopNew: 'Parar de receber',
  deleteTown: 'Apagar esta cidadezinha',
  deleteAsk: (counts) =>
    sky(counts) + counts.capsule === 0 ? 'Apagar esta cidadezinha? Não dá para recuperar depois.' : 'Apagar esta cidadezinha e tudo o que mandaram para você? Não dá para recuperar depois.',

  // "Ano Novo" stays together when the line breaks.
  happyNewYear: (name) => `Feliz\u00A0Ano\u00A0Novo, ${name}!`,
  wishesWaiting: (n) =>
    n === 0 ? 'Ninguém mandou nada antes da meia-noite. Mesmo assim, o céu tem algo para você.' : n === 1 ? 'Um desejo está esperando você.' : `${n} desejos estão esperando você.`,
  lasts: (minutes) => `O show dura mais ou menos ${minutes === 1 ? 'um minuto' : `${minutes} minutos`}. Aumente o volume.`,
  startShow: 'Começar o show',
  justRead: 'Só quero ler',
  after: 'Assim foi a sua virada',
  pointAt: (mouse) => (mouse ? 'Passe o mouse por um dos fogos para ver quem enviou.' : 'Toque em um dos fogos para ver quem enviou.'),
  afterWishes: (n, leaves) => `${n === 1 ? 'Seu desejo fica' : `Os ${n} desejos ficam`} aqui até ${leaves}. Depois a cidadezinha é apagada.`,
  afterNone: (leaves) => `A cidadezinha fica aqui até ${leaves}. Depois ela é apagada.`,
  watchAgain: 'Ver de novo',
  watchShow: 'Ver o show',
  wishes: 'O que desejaram a você',
  copyWishes: 'Copiar os desejos',
  copyHeading: (name) => `Desejos de Ano-Novo para ${name}, 2027`,
  showAll: (n) => `Mostrar os ${n}`,
  showFewer: 'Mostrar menos',
  wishFrom: (name) => `Um desejo de ${name}`,
  aWish: 'Um desejo',
  removeWish: 'Tirar este desejo',
  removeWishAsk: 'Apagar este desejo? Não dá para recuperar depois.',
  nextWish: 'Próximo desejo',
  nextPrediction: 'Próxima previsão',
  springNext: 'Agora vem a Páscoa',
  springBody: 'Na Páscoa, seus amigos escondem ovos pintados em um jardinzinho, e você sai para procurar.',

  theShow: 'O show da meia-noite',
  pause: 'Pausar',
  resume: 'Continuar',
  nextOne: 'Próximo',
  leaveShow: 'Sair do show',
  // "O seu" would be wrong for a lantern.
  yours: 'Seu presente',
  sentBy: (names, others) => ({ line: 'Este céu foi feito por', names: others > 0 ? [...names, others === 1 ? 'mais 1 pessoa' : `mais ${others} pessoas`] : names }),

  secret: 'Segredo até a meia-noite',
  secretCapsule: `Lacrada até ${CAPSULES_OPEN}`,
  onlyOwner: (name) => `Só ${name} pode ver quem enviou`,

  sealed: (n) => `${n === 1 ? '1 previsão lacrada' : `${n} previsões lacradas`} até ${CAPSULES_OPEN}.`,
  digTitle: 'Hora de desenterrar',
  digBody: (n) =>
    n === 1 ? 'Há uma previsão para 2027 enterrada aqui. Vamos ver se ela se cumpriu.' : `Há ${n} previsões para 2027 enterradas aqui. Vamos ver quais se cumpriram.`,
  digFirst: 'Desenterrar uma',
  digNext: (left) => `Desenterrar outra (${remain(left)})`,
  digging: 'Desenterrando…',
  allDug: 'Tudo desenterrado',
  allDugBody: (leaves) => `As previsões ficam aqui até ${leaves}. Depois a cidadezinha é apagada.`,
  predictions: 'Previsões',
  predictionFrom: (name) => `Uma previsão de ${name}`,
  removePrediction: 'Tirar esta previsão',
  removePredictionAsk: 'Apagar esta previsão? Não dá para recuperar depois.',
  readWishes: 'Ler os desejos de novo',

  soFar: (counts) => (sky(counts) === 0 ? 'Ainda não há nada na neve. O seu seria o primeiro.' : `Por enquanto há ${gifts(counts)} na neve.`),
  invite: (name) => `Escolha um fogo de artifício e escreva um desejo para ${name}. Ele se abre no céu na virada do ano.`,
  // "à 1:00", "às 19:00"
  yourTime: (time, day) => `A meia-noite de lá cai ${/^0?1\D/.test(time) ? 'à' : 'às'} ${time} de ${day}, no seu horário.`,
  sendFirework: 'Mandar fogos',
  sendLantern: 'Mandar lanterna',
  buryCapsule: 'Enterrar uma cápsula',
  chooseFirework: 'Escolha seus fogos',
  fireworkParts: 'Partes dos fogos',
  shape: 'Forma',
  colour: 'Cor',
  secondColour: 'Segunda cor',
  chooseLantern: 'Escolha sua lanterna',
  lanternParts: 'Partes da lanterna',
  pattern: 'Estampa',
  paper: 'Papel',
  chooseCapsule: 'Escolha o que enterrar',
  capsuleKind: 'Cápsula',
  capsuleBody: (name) => `Escreva uma previsão para ${name}. Ela fica enterrada até ${CAPSULES_OPEN}.`,
  ownCapsuleBody: `Escreva uma previsão para você. Ela fica enterrada até ${CAPSULES_OPEN}, e não vale espiar.`,
  writeWish: 'Escreva seu desejo',
  yourWish: 'Seu desejo',
  wishHint: (name) => `${name} vai ver seu nome e seu desejo à meia-noite, não antes.`,
  writePrediction: 'Escreva sua previsão',
  yourPrediction: 'Sua previsão',
  predictionHint: (name) => `${name} vai poder abrir em ${CAPSULES_OPEN}.`,
  noName: 'Escreva seu nome para saberem de quem é.',
  noWish: 'Escreva um desejo para colocar dentro.',
  noPrediction: 'Escreva uma previsão para colocar dentro.',
  unfinished: 'Termine a frase primeiro.',
  needIdea: 'Sem ideias?',
  anotherIdea: 'Outra ideia',
  wishIdeas: [
    'Este ano você me fez rir quando ', 'Valeu por aquela vez em que ', 'Em 2027 a gente finalmente vai ', 'Talvez você não saiba, mas ', 'Ainda te devo uma por ',
    'Para o ano que vem, desejo a você ', 'Meu dia favorito com você este ano foi ',
  ],
  predictionIdeas: ['Até dezembro você já vai ', 'Daqui a um ano a gente vai rir de ', 'Aposto que você ainda não ', 'Isso que preocupa você hoje vai ', 'Em 2027 eu vou te dever ', 'A música que você vai ouvir o ano todo é '],
  ownIdeas: ['Até dezembro eu já vou ', 'Este é o ano em que eu paro de ', 'Daqui a um ano não vou mais ligar para ', 'Já vou ter aprendido a ', 'A pessoa que eu vou ver mais é ', 'Ainda vou estar '],
  send: 'Mandar',
  bury: 'Enterrar',
  burying: 'Enterrando…',
  sentFirework: 'Já está na neve',
  sentFireworkBody: (name) => `Ele sobe à meia-noite. Só ${name} vai ver seu desejo.`,
  sentLantern: 'Sua lanterna já está na neve',
  sentLanternBody: (name) => `Ela sobe à meia-noite. Só ${name} vai ver seu desejo.`,
  sentCapsule: 'Enterrada!',
  sentCapsuleBody: (name) => `${name} vai poder desenterrar em ${CAPSULES_OPEN}.`,
  ownSentBody: (left) => `A gente se vê em ${CAPSULES_OPEN}.${left === 0 ? ' Essa era a última que você podia enterrar.' : ''}`,
  // Said of fireworks and lanterns alike, so without "outro" or "outra".
  sendAnother: (left) => `Mandar mais (${remain(left)})`,
  buryAnother: (left) => `Enterrar outra (${remain(left)})`,
  backToTown: 'Voltar à cidadezinha',
  hasStopped: (name) => `${name} parou de receber coisas novas. Você ainda pode voltar à meia-noite e ver o céu.`,
  noRoom: `Esta cidadezinha está cheia. Os ${TOWN_LIMITS.sky} lugares na neve estão ocupados.`,
  allYours: `Os ${TOWN_LIMITS.eachSky} que você podia mandar já estão na neve. Volte à meia-noite para ver todos subirem.`,

  missed: 'A meia-noite chegou antes, e seu desejo não foi enviado.',
  wentUp: (name, counts) =>
    sky(counts) === 0 ? `Já é meia-noite na cidadezinha de ${name}.` : `À meia-noite, ${gifts(counts)} ${sky(counts) === 1 ? 'subiu' : 'subiram'} sobre a cidadezinha de ${name}.`,
  wordless: (name) => `Você pode ver o mesmo céu. Os nomes e os desejos são só para ${name}.`,
  watchSky: (name) => `Ver o céu de ${name}`,
  skyOver: (name) => `Assim foi a virada de ${name}`,
  skyOverBody: (name) => `${name} vê os mesmos fogos, com os desejos.`,

  saveCodes: 'Guarde seus códigos',
  saveCodesBody: (page) => ['Guarde em um lugar seguro', `, como suas notas ou uma captura de tela. Quem tiver os dois pode visitar sua cidadezinha em ${page}.`],
  visit: 'Visitar uma cidadezinha',
  opensWithCodes: 'Esta cidadezinha abre com códigos',
  openTown: 'Abrir a cidadezinha',

  example: 'Uma meia\u2060-\u2060noite de exemplo',
  exampleBody: 'Oito amigos inventados mandaram algo para Maya. Veja o show como se fosse para você.',
  exampleName: 'Maya',
  exampleEnd: 'Esses amigos eram inventados',
  exampleEndBody: 'Os seus conhecem você melhor. Faça uma cidadezinha, compartilhe o link e veja o que eles escrevem.',
  exampleEndLate: 'Não dá mais para fazer cidadezinhas até o próximo Ano-Novo. Os desejos deles continuam aqui para você ler.',
  exampleFailed: 'O exemplo precisa da cidadezinha em 3D, e ela não carregou. Você ainda pode ler os desejos.',
  exampleWishes: 'O que escreveram',
  samples: [
    { from: 'Téo', message: 'Este ano você correu uma maratona e montou um único quebra-cabeça. Todo mundo sabe de qual dos dois você fala nas festas.' },
    { from: 'Bianca', message: 'Obrigada por me levar ao hospital às 4 da manhã e fingir que o café estava bom.' },
    { from: 'Pai', message: 'Apertei o botão duas vezes então pode ser que cheguem dois. Feliz ano novo filha. Liga pra sua mãe.' },
    { from: 'Inês', message: 'Esta é para a sua vó. Ela teria ficado acordada só para ver.' },
    { from: 'Caio', message: 'Você ainda me deve seis reais da rifa. Estou colocando no céu para ter testemunha.' },
    { from: 'Luana', message: 'Em 2027 a gente vai à praia no inverno e toma sopa na garrafa térmica. A garrafa eu já comprei.' },
    { from: 'Sami, 7 anos', message: 'Eu escolhi o que gira. Se eu dormir antes dele subir me conta se foi legal.' },
    { from: 'Seu Valter', message: 'Em março seu pão era um tijolo e em junho já era pão. Boto a mesma fé em 2027.' },
  ],

  storyHeading: (name) => `Mande fogos para a cidadezinha de ${name}`,
  storyHeadingAfter: (name) => `Meia-noite na cidadezinha de ${name}`,
  storyAlt: (name) => `A imagem do seu story: a cidadezinha de ${name}, com o link embaixo.`,
  stepPasteLink: 'Adicione a figurinha de link e cole o link da sua cidadezinha.',
  privateRefused: 'Seu navegador não quis copiar. Copie em “Códigos” na página da sua cidadezinha.',

  instead: {
    refused: { link: 'Não dá para colocar links na cidadezinha. Tire o link e tente de novo.', unkind: 'Isso pode magoar alguém de verdade. Tente palavras mais gentis.' },
    noAnswer: 'A cidadezinha não respondeu direito. Tente de novo daqui a pouco.',
    helpStart:
      'Você faz uma cidadezinha e compartilha o link. Seus amigos mandam fogos, cada um com um desejo dentro. À meia-noite do Ano-Novo eles sobem um por um, e você lê cada desejo quando ele se abre.',
    help: [
      ['Quem pode ler os desejos?', 'Só a pessoa dona da cidadezinha, e só depois da meia-noite. Até lá, ela só vê quantos são. Qualquer outra pessoa que assista ao show vê os fogos sem nomes nem palavras.'],
      ['Quando é a meia-noite?', 'No momento em que começa o dia 1º de janeiro de 2027 onde mora a pessoa dona da cidadezinha. Isso é definido na criação e não dá para mudar.'],
      ['O que eu faço à meia-noite?', 'Abra a página da sua cidadezinha um pouco antes e deixe aberta. O show começa sozinho. Se você se atrasar, ele espera, e dá para ver de novo quantas vezes quiser.'],
      ['Como eu gravo?', 'Comece a gravar a tela do celular e toque em “Começar o show”. Os botões só aparecem se você tocar na tela, então no vídeo ficam o céu, a cidadezinha e os desejos, mais nada.'],
      ['Quantos posso mandar?', `Até ${TOWN_LIMITS.eachSky} fogos ou lanternas para cada cidadezinha, e ${TOWN_LIMITS.eachCapsules} cápsulas do tempo. Em uma cidadezinha cabem ${TOWN_LIMITS.sky} fogos e lanternas no total.`],
      ['O que é uma cápsula do tempo?', `Uma previsão enterrada na neve até ${CAPSULES_OPEN}. Ninguém pode ler antes desse dia. Na sua própria cidadezinha você pode enterrar ${TOWN_LIMITS.ownCapsules}. Dá para enterrar até ${TOWN_LIMITS.buryDays} dias depois da meia-noite.`],
      ['Posso mudar minha cidadezinha depois?', 'Sim, quantas vezes quiser, em “Editar cidadezinha” na página dela. O que seus amigos mandaram fica a salvo.'],
      ['A tela pisca?', 'Nunca mais de três vezes por segundo. Se o seu celular ou computador estiver configurado para reduzir movimentos, cada fogo de artifício se abre suavemente no lugar e nada mais se mexe.'],
  ['Como entro na minha cidade?', 'Abra Meu código de acesso no aparelho original. No outro, escolha Entrar na minha cidade e cole o código. Não compartilhe.'],
  ['Como convido amigos?', 'Compartilhar o story copia o link público. Se a cidade estiver trancada, procure os códigos de visita em Opções.'],
      ['Como coloco no Instagram?', 'Na página da sua cidadezinha, toque em “Compartilhar no meu story”. Você recebe uma imagem para postar e o seu link para colar na figurinha de link. Nada é postado por você.'],
      ['Preciso de uma conta?', 'Sem cadastro nem anúncios. Contamos as ações por país aproximado. Os totais diários não incluem nomes nem endereços IP.'],
      ['Quanto tempo dura uma cidadezinha?', `Cada cidadezinha e tudo o que há nela são apagados ${TOWN_LIMITS.keepDays} dias depois da meia-noite. Se houver uma previsão enterrada, ela fica até ${TOWN_LIMITS.keepDays} dias depois de ${CAPSULES_OPEN}. Você pode apagar a sua antes.`],
      ['E se alguém escrever algo maldoso?', 'Escolha “Tirar este desejo” embaixo dele e ele some para sempre. Você também pode parar de receber quando quiser.'],
    ],
    donateBody: 'Qualquer valor ajuda. Para agradecer, você ganha oito papéis de parede de Ano-Novo com estas cidadezinhas, para o celular e o computador.',
    donateSoonBody: 'Ainda não dá para doar. Enquanto isso, uma avaliação ajuda muito, e compartilhar sua cidadezinha também.',
    smile: 'Espero que meu projetinho bobo tenha feito você sorrir, com todos esses fogos e desejos dos seus amigos e da sua família.',
    ratingMissing: 'Toque em um dos fogos para dizer quanto você gostou.',
    // The garden's own says "jardim" here, which the English doesn't.
    codesOnlyVisit: 'Os códigos só servem para visitar. Para voltar à sua cidadezinha por outro celular, você precisa do seu link privado. Esse você não deve compartilhar.',
  },
}
export default pt
