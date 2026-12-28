import { type Counts, TOWN_LIMITS } from '../../../shared/newyear.ts'
import type { TownWords } from './en.ts'

/** Neutral Latin American Spanish, speaking to one person as "tú", like the garden's. The town is a "pueblito", a lantern a "farol". */

const CAPSULES_OPEN = '31 de diciembre de 2027'

const fireworks = (n: number) => (n === 1 ? '1 fuego artificial' : `${n} fuegos artificiales`)
const lanterns = (n: number) => (n === 1 ? '1 farol' : `${n} faroles`)
const gifts = ({ firework, lantern }: Counts) => [firework && fireworks(firework), lantern && lanterns(lantern)].filter(Boolean).join(' y ')
const sky = ({ firework, lantern }: Counts) => firework + lantern
const remain = (n: number) => (n === 1 ? 'queda\u00A01' : `quedan\u00A0${n}`)

/** Browsers only know cities by their English names. */
const CITIES: Record<string, string> = {
  'Mexico City': 'Ciudad de México', Bogota: 'Bogotá', Havana: 'La Habana', Panama: 'Panamá', Asuncion: 'Asunción', Cancun: 'Cancún', Merida: 'Mérida',
  Mazatlan: 'Mazatlán', Cordoba: 'Córdoba', Tucuman: 'Tucumán', 'New York': 'Nueva York', 'Los Angeles': 'Los Ángeles', London: 'Londres', Paris: 'París',
}

const es: TownWords = {
  townOf: (name) => `Pueblito de ${name}`,
  looks: {
    houses: { cottage: 'De campo', gabled: 'Altas', cabin: 'De troncos', casita: 'De adobe' },
    tower: { stone: 'Piedra', timber: 'Madera', brick: 'Ladrillo', lighthouse: 'Faro' },
    trees: { fir: 'Pinos', lights: 'Pinos con luces', birch: 'Abedules', berry: 'Frutos rojos' },
    bowl: { celadon: 'Celadón', cobalt: 'Cobalto', oat: 'Avena', rose: 'Rosa', ink: 'Tinta', butter: 'Vainilla', lilac: 'Lila', snow: 'Nieve' },
    paint: { plain: 'Lisa', bands: 'Franjas', checks: 'Cuadros', flakes: 'Copos', stars: 'Estrellas', scallops: 'Ondas' },
    visitor: { snowman: 'Muñeco de nieve', fox: 'Zorro', penguin: 'Pingüino', cat: 'Gato', rabbit: 'Conejo', bear: 'Oso' },
    extra: { none: 'Nada', rink: 'Pista de hielo', train: 'Tren', market: 'Mercadito', carousel: 'Carrusel', bonfire: 'Fogata' },
    sky: { clear: 'Claro', moon: 'Luna', aurora: 'Aurora', snowfall: 'Nevada', ember: 'Brasas' },
  },
  shapes: {
    peony: 'Peonía', willow: 'Sauce', palm: 'Palmera', ring: 'Anillo', heart: 'Corazón', star: 'Estrella', bloom: 'Flor', spiral: 'Espiral', crackle: 'Chispas', egg: 'Huevito',
  },
  sparks: {
    gold: 'Oro', ember: 'Brasa', scarlet: 'Rojo', rose: 'Rosa', orchid: 'Lila', ice: 'Hielo', sea: 'Mar', lime: 'Limón', snow: 'Nieve', copper: 'Cobre', royal: 'Azul', honey: 'Miel',
  },
  forms: { sky: 'Clásico', globe: 'Globo', star: 'Estrella', house: 'Casita' },
  patterns: { plain: 'Liso', waves: 'Ondas', flakes: 'Copos', petals: 'Pétalos', hearts: 'Corazones' },
  papers: { cream: 'Crema', amber: 'Ámbar', coral: 'Coral', blush: 'Rosa', jade: 'Jade', sky: 'Cielo', plum: 'Ciruela', white: 'Blanco' },
  cases: { tin: 'Lata', jar: 'Frasco', chest: 'Cofre', egg: 'Huevito' },
  sign: (name) => ({ line: name, word: 'pueblito de', wordFirst: true }),

  noScene: 'Este navegador no puede mostrar el pueblito en 3D. Todo lo demás funciona.',
  sceneOffline: 'El pueblito en 3D no cargó. Revisa tu conexión y recarga la página.',
  loading: 'Cargando el pueblito',
  makeATown: 'Hacer un pueblito',
  makeYourOwn: 'Haz tu propio pueblito',
  makeAnother: 'Hacer otro pueblito',
  editTown: 'Editar pueblito',
  townCode: 'Código del pueblito',
  days: (n) => (n === 1 ? 'día' : 'días'),
  hours: (n) => (n === 1 ? 'hora' : 'horas'),
  minutes: (n) => (n === 1 ? 'minuto' : 'minutos'),
  seconds: (n) => (n === 1 ? 'segundo' : 'segundos'),
  leftSpoken: (days, hours, minutes) => {
    const inHours = hours === 1 ? '1 hora' : `${hours} horas`
    const inMinutes = minutes === 1 ? '1 minuto' : `${minutes} minutos`
    if (days > 0) return `${days === 1 ? 'Falta 1 día' : `Faltan ${days} días`} y ${inHours} para la medianoche`
    if (hours > 0) return `${hours === 1 ? 'Falta' : 'Faltan'} ${inHours} y ${inMinutes} para la medianoche`
    if (minutes > 0) return `${minutes === 1 ? 'Falta' : 'Faltan'} ${inMinutes} para la medianoche`
    return 'Falta menos de un minuto para la medianoche'
  },

  remindMe: 'Avísame',
  remindMidnight: 'Avísame a medianoche',
  reminded: 'Abre el archivo que acabas de recibir para ponerlo en tu calendario.',
  remindOwner: (name) => `Fuegos artificiales en el pueblito de ${name}`,
  remindOwnerBody: 'Abre tu pueblito antes de la medianoche y deja la página abierta. El show empieza solo.',
  remindFriend: (name) => `Medianoche en el pueblito de ${name}`,
  remindFriendBody: (name) => `Los fuegos artificiales para ${name} salen ahora. Abre la página para verlos.`,
  remindCapsules: (name) => `Desenterrar las predicciones en el pueblito de ${name}`,
  remindCapsulesBody: 'Se enterraron en Año Nuevo y hoy ya se pueden abrir.',

  skyTitle: 'Fuegos artificiales',
  skyAccent: 'a medianoche',
  skyIntro: 'Comparte tu pueblito. Cada fuego artificial revela el deseo de un amigo.',
  phoneHero: 'Fuegos artificiales a medianoche',
  phoneInvite: 'Envía un deseo para medianoche.',
  phoneWaiting: (counts: Counts) => gifts(counts) || 'Comparte tu pueblito para recibir deseos.',
  phoneCodes: 'Con ambos códigos pueden entrar en',
  phonePrivate: 'Guarda tu enlace privado. No lo compartas.',
  headline: 'fuegos artificiales de tus amigos a medianoche',
  hero: ['Tus amigos ponen los fuegos.', 'La medianoche los enciende.'],
  pitch: 'Haz un pueblito nevado y comparte el enlace. Cada fuego artificial se abre a la medianoche de Año Nuevo, con un deseo para ti dentro.',
  untilMidnight: (days, time) => `${days === 0 ? '' : days === 1 ? '1 día y ' : `${days} días y `}${time} para tu medianoche`,
  deleted: 'Se borró tu pueblito con todo lo que tenía.',
  welcome: (n) => `¡Qué bueno verte de nuevo! ${n > 1 ? 'Tus pueblitos siguen' : 'Tu pueblito sigue'} bajo la nieve.`,
  makeMine: 'Hacer mi pueblito',
  goTo: (name) => (name ? `Ir al pueblito de ${name}` : 'Ir a mi pueblito'),
  showFirst: 'Ver un show primero',
  watchAShow: 'Ver un show',
  haveCodes: 'Tengo códigos de visita',
  // Not "spring is next": in half of Latin America autumn is.
  heroAfter: ['Ya es 2027.', 'Ahora viene la Pascua.'],
  pitchAfter: 'Donde estás ya pasó la medianoche, así que no se pueden hacer más pueblitos. En Pascua tus amigos esconden huevitos pintados en un jardincito, cada uno con una nota dentro.',
  easterGarden: 'Haz tu jardín de Pascua',

  build: 'Arma tu pueblito',
  townParts: 'Partes del pueblito',
  parts: { houses: 'Casas', tower: 'Torre', trees: 'Árboles', bowl: 'Maceta', visitor: 'Visitante', extra: 'Extra', sky: 'Cielo' },
  whoseTown: '¿De quién es el pueblito?',
  nameMissing: 'Escribe un nombre para que sepan de quién es el pueblito.',
  startsAt: (city) => `El show empieza a la medianoche de Año Nuevo, ${city ? `hora de ${CITIES[city] ?? city}` : 'en tu zona horaria'}.`,
  building: 'Armándolo…',
  editTitle: 'Edita tu pueblito',

  noPage: 'Aquí no hay ninguna página',
  noPageBody: 'Puede que al enlace le falten letras. Si te lo mandó alguien, pídele que te lo envíe otra vez.',
  toStart: 'Ir al inicio',
  townMissing: 'Este pueblito no está aquí',
  townFailed: 'El pueblito no cargó',
  finding: 'Buscando el pueblito…',
  badLink: 'Ese enlace privado no es de este pueblito. Revisa que lo hayas copiado completo.',

  waiting: (counts) =>
    sky(counts) === 0 ? 'Todavía no hay fuegos artificiales. Comparte el enlace para recibir el primero.' : `${gifts(counts)} ${sky(counts) === 1 ? 'espera' : 'esperan'} en la nieve.`,
  opensItself: 'Abre esta página antes de la medianoche y déjala abierta. El show empieza solo.',
  saved: 'Se guardaron tus cambios.',
  stopped: 'Por ahora nadie puede mandar más.',
  shareText: 'Hice un pueblito nevado. Mándame un fuego artificial con un deseo dentro y lo leo cuando se abra, a la medianoche de Año Nuevo.',
  buryPrediction: 'Enterrar predicción',
  soon: 'Ya casi es medianoche',
  soonBody: 'Deja esta página abierta. El show empieza solo.',
  soundOn: 'Activar el sonido',
  soundReady: 'El sonido está activado.',

  allowNew: 'Aceptar más',
  stopNew: 'No aceptar más',
  deleteTown: 'Borrar este pueblito',
  deleteAsk: (counts) =>
    sky(counts) + counts.capsule === 0 ? '¿Borrar este pueblito? No lo podrás recuperar.' : '¿Borrar este pueblito con todo lo que te mandaron? No lo podrás recuperar.',

  // "Año Nuevo" stays together when the line breaks.
  happyNewYear: (name) => `¡Feliz\u00A0Año\u00A0Nuevo, ${name}!`,
  wishesWaiting: (n) =>
    n === 0 ? 'Nadie mandó nada antes de la medianoche. Aun así, el cielo tiene algo para ti.' : n === 1 ? 'Te espera un deseo.' : `Te esperan ${n} deseos.`,
  lasts: (minutes) => `El show dura más o menos ${minutes === 1 ? 'un minuto' : `${minutes} minutos`}. Sube el volumen.`,
  startShow: 'Empezar el show',
  justRead: 'Solo leerlos',
  after: 'Así fue tu medianoche',
  pointAt: (mouse) => (mouse ? 'Pasa el ratón por un fuego artificial para ver quién lo mandó.' : 'Toca un fuego artificial para ver quién lo mandó.'),
  afterWishes: (n, leaves) => `${n === 1 ? 'Tu deseo se queda' : `Los ${n} deseos se quedan`} aquí hasta el ${leaves}. Después se borra el pueblito.`,
  afterNone: (leaves) => `El pueblito se queda aquí hasta el ${leaves}. Después se borra.`,
  watchAgain: 'Verlo otra vez',
  watchShow: 'Ver el show',
  wishes: 'Lo que te desearon',
  copyWishes: 'Copiar los deseos',
  copyHeading: (name) => `Deseos de Año Nuevo para ${name}, 2027`,
  showAll: (n) => `Mostrar los ${n}`,
  showFewer: 'Mostrar menos',
  wishFrom: (name) => `Un deseo de ${name}`,
  aWish: 'Un deseo',
  removeWish: 'Quitar este deseo',
  removeWishAsk: '¿Borrar este deseo? No lo podrás recuperar.',
  nextWish: 'Siguiente deseo',
  nextPrediction: 'Siguiente predicción',
  springNext: 'Ahora viene la Pascua',
  springBody: 'En Pascua tus amigos esconden huevitos pintados en un jardincito y tú sales a buscarlos.',

  theShow: 'El show de medianoche',
  pause: 'Pausar',
  resume: 'Continuar',
  nextOne: 'Siguiente',
  leaveShow: 'Salir del show',
  yours: 'El tuyo',
  sentBy: (names, others) => ({
    line: names.length + others === 1 ? 'Este cielo lo hizo' : 'Este cielo lo hicieron',
    names: others > 0 ? [...names, others === 1 ? '1 persona más' : `${others} personas más`] : names,
  }),

  secret: 'Secreto hasta la medianoche',
  secretCapsule: `Sellada hasta el ${CAPSULES_OPEN}`,
  onlyOwner: (name) => `Solo ${name} puede ver quién lo mandó`,

  sealed: (n) => `${n === 1 ? '1 predicción sellada' : `${n} predicciones selladas`} hasta el ${CAPSULES_OPEN}.`,
  digTitle: '¡A desenterrar!',
  digBody: (n) =>
    n === 1 ? 'Aquí hay enterrada una predicción para 2027. A ver si se cumplió.' : `Aquí hay enterradas ${n} predicciones para 2027. A ver cuáles se cumplieron.`,
  digFirst: 'Desenterrar una',
  digNext: (left) => `Desenterrar otra (${remain(left)})`,
  digging: 'Desenterrando…',
  allDug: 'Todo desenterrado',
  allDugBody: (leaves) => `Las predicciones se quedan aquí hasta el ${leaves}. Después se borra el pueblito.`,
  predictions: 'Predicciones',
  predictionFrom: (name) => `Una predicción de ${name}`,
  removePrediction: 'Quitar esta predicción',
  removePredictionAsk: '¿Borrar esta predicción? No la podrás recuperar.',
  readWishes: 'Volver a leer los deseos',

  soFar: (counts) => (sky(counts) === 0 ? 'Todavía no hay nada en la nieve. El tuyo sería el primero.' : `Por ahora hay ${gifts(counts)} en la nieve.`),
  invite: (name) => `Elige un fuego artificial y escríbele un deseo a ${name}. Se abre en el cielo a la medianoche de Año Nuevo.`,
  // "la 1:00", "las 7:00", and "jueves 31 de diciembre" without the comma browsers put in it.
  yourTime: (time, day) => `Cuando allá sea medianoche, en tu zona ${/^0?1\D/.test(time) ? 'será la' : 'serán las'} ${time} del ${day.replace(',', '')}.`,
  sendFirework: 'Mandar fuegos artificiales',
  sendLantern: 'Mandar un farol',
  buryCapsule: 'Enterrar una cápsula',
  chooseFirework: 'Elige tu fuego artificial',
  fireworkParts: 'Partes del fuego artificial',
  shape: 'Forma',
  colour: 'Color',
  secondColour: 'Segundo color',
  chooseLantern: 'Elige tu farol',
  lanternParts: 'Partes del farol',
  pattern: 'Diseño',
  paper: 'Papel',
  chooseCapsule: 'Elige qué enterrar',
  capsuleKind: 'Cápsula',
  capsuleBody: (name) => `Escribe una predicción para ${name}. Se queda enterrada hasta el ${CAPSULES_OPEN}.`,
  ownCapsuleBody: `Escríbete una predicción. Se queda enterrada hasta el ${CAPSULES_OPEN}, y no se vale espiar.`,
  writeWish: 'Escribe tu deseo',
  yourWish: 'Tu deseo',
  wishHint: (name) => `${name} verá tu nombre y tu deseo a medianoche, no antes.`,
  writePrediction: 'Escribe tu predicción',
  yourPrediction: 'Tu predicción',
  predictionHint: (name) => `${name} podrá abrirla el ${CAPSULES_OPEN}.`,
  noName: 'Escribe tu nombre para que sepan de quién es.',
  noWish: 'Escribe un deseo para poner dentro.',
  noPrediction: 'Escribe una predicción para poner dentro.',
  unfinished: 'Primero termina la frase.',
  needIdea: '¿Sin ideas?',
  anotherIdea: 'Otra idea',
  wishIdeas: [
    'Este año me hiciste reír cuando ', 'Gracias por la vez que ', 'En 2027 por fin vamos a ', 'Quizás no lo sabes, pero ', 'Todavía te debo una por ',
    'Para el año que viene te deseo ', 'Mi día favorito contigo este año fue ',
  ],
  predictionIdeas: ['Para diciembre ya vas a ', 'Dentro de un año nos vamos a reír de ', 'Apuesto a que todavía no ', 'Eso que hoy te preocupa va a ', 'En 2027 te voy a deber ', 'La canción que vas a poner todo el año es '],
  ownIdeas: ['Para diciembre ya voy a ', 'Este es el año en que dejo de ', 'Dentro de un año no me va a importar ', 'Ya habré aprendido a ', 'Voy a ver mucho más a ', 'Todavía voy a estar '],
  send: 'Mandarlo',
  bury: 'Enterrarla',
  burying: 'Enterrándola…',
  sentFirework: 'Ya está en la nieve',
  sentFireworkBody: (name) => `Sale a medianoche. Solo ${name} verá tu deseo.`,
  sentLantern: 'Tu farol ya está en la nieve',
  sentLanternBody: (name) => `Sube a medianoche. Solo ${name} verá tu deseo.`,
  sentCapsule: '¡Enterrada!',
  sentCapsuleBody: (name) => `${name} podrá desenterrarla el ${CAPSULES_OPEN}.`,
  ownSentBody: (left) => `Nos vemos el ${CAPSULES_OPEN}.${left === 0 ? ' Esa era la última que podías enterrar.' : ''}`,
  sendAnother: (left) => `Mandar otro (${remain(left)})`,
  buryAnother: (left) => `Enterrar otra (${remain(left)})`,
  backToTown: 'Volver al pueblito',
  hasStopped: (name) => `${name} ya no recibe nada nuevo. Igual puedes volver a medianoche y mirar el cielo.`,
  noRoom: `Este pueblito está lleno. Los ${TOWN_LIMITS.sky} lugares en la nieve están ocupados.`,
  allYours: `Los ${TOWN_LIMITS.eachSky} que podías mandar ya están en la nieve. Vuelve a medianoche para verlos subir.`,

  missed: 'La medianoche llegó antes y tu deseo no se mandó.',
  wentUp: (name, counts) =>
    sky(counts) === 0 ? `Ya es medianoche en el pueblito de ${name}.` : `A medianoche ${sky(counts) === 1 ? 'subió' : 'subieron'} ${gifts(counts)} sobre el pueblito de ${name}.`,
  wordless: (name) => `Puedes ver el mismo cielo. Los nombres y los deseos son solo para ${name}.`,
  watchSky: (name) => `Ver el cielo de ${name}`,
  skyOver: (name) => `Así fue la medianoche de ${name}`,
  skyOverBody: (name) => `${name} ve los mismos fuegos artificiales, con los deseos.`,

  saveCodes: 'Guarda tus códigos',
  saveCodesBody: (page) => ['Guárdalos en un lugar seguro', `, como tus notas o una captura de pantalla. Quien tenga los dos puede visitar tu pueblito en ${page}.`],
  visit: 'Visitar un pueblito',
  opensWithCodes: 'Este pueblito se abre con códigos',
  openTown: 'Abrir el pueblito',

  example: 'Una medianoche de ejemplo',
  exampleBody: 'Ocho amigos inventados le mandaron algo a Maya. Mira el show como si fuera para ti.',
  exampleName: 'Maya',
  exampleEnd: 'Esos amigos eran inventados',
  exampleEndBody: 'Los tuyos te conocen mejor. Haz un pueblito, comparte el enlace y mira qué te escriben.',
  exampleEndLate: 'No se pueden hacer más pueblitos hasta el próximo Año Nuevo. Sus deseos siguen aquí para leerlos.',
  exampleFailed: 'El ejemplo necesita el pueblito en 3D, y no cargó. De todos modos puedes leer los deseos.',
  exampleWishes: 'Lo que escribieron',
  samples: [
    { from: 'Mateo', message: 'Este año corriste un maratón y armaste un solo rompecabezas. Todos sabemos de cuál de los dos hablas en las fiestas.' },
    { from: 'Valentina', message: 'Gracias por llevarme al hospital a las 4 de la mañana y hacer como que el café estaba bueno.' },
    { from: 'Papá', message: 'Apreté el botón dos veces así que a lo mejor te llegan dos. Feliz año mi amor. Llama a tu mamá.' },
    { from: 'Inés', message: 'Este es para tu abuelita. Se habría quedado despierta para verlo.' },
    { from: 'Nico', message: 'Todavía me debes cien pesos de la rifa. Lo pongo en el cielo para que haya testigos.' },
    { from: 'Camila', message: 'En 2027 vamos al mar en pleno invierno y tomamos sopa del termo. El termo ya lo compré.' },
    { from: 'Sami, 7 años', message: 'Yo elegí el que da vueltas. Si me duermo antes de que salga me cuentas si estuvo bueno.' },
    { from: 'Don Ernesto', message: 'En marzo tu pan era un ladrillo y en junio ya era pan. Al 2027 le tengo la misma fe.' },
  ],

  storyHeading: (name) => `Manda fuegos artificiales al pueblito de ${name}`,
  storyHeadingAfter: (name) => `Medianoche en el pueblito de ${name}`,
  storyAlt: (name) => `La imagen para tu historia: el pueblito de ${name}, con su enlace debajo.`,
  stepPasteLink: 'Agrega un sticker de enlace y pega el de tu pueblito.',
  privateRefused: 'Tu navegador no quiso copiarlo. Cópialo desde “Códigos” en la página de tu pueblito.',

  instead: {
    refused: { link: 'En el pueblito no se pueden poner enlaces. Quítalo e inténtalo de nuevo.', unkind: 'Eso podría herir de verdad a alguien. Prueba con palabras más amables.' },
    noAnswer: 'El pueblito no respondió bien. Inténtalo de nuevo en un momento.',
    helpStart:
      'Haces un pueblito y compartes su enlace. Tus amigos mandan fuegos artificiales, cada uno con un deseo dentro. A la medianoche de Año Nuevo suben uno por uno, y lees cada deseo cuando se abre.',
    help: [
      ['¿Quién puede leer los deseos?', 'Solo la persona dueña del pueblito, y solo después de la medianoche. Hasta entonces lo único que ve es cuántos hay. Cualquier otra persona que mire el show ve los fuegos artificiales, sin nombres ni palabras.'],
      ['¿Cuándo es la medianoche?', 'En el momento en que empieza el 1 de enero de 2027 donde vive la persona dueña del pueblito. Se fija al crearlo y no se puede cambiar.'],
      ['¿Qué hago a medianoche?', 'Abre la página de tu pueblito un poco antes y déjala abierta. El show empieza solo. Si llegas tarde, te espera, y puedes verlo otra vez todas las veces que quieras.'],
      ['¿Cómo lo grabo?', 'Empieza a grabar la pantalla de tu teléfono y toca “Empezar el show”. Los botones solo aparecen si tocas la pantalla, así que en el video quedan el cielo, el pueblito y los deseos, nada más.'],
      ['¿Cuántos puedo mandar?', `Hasta ${TOWN_LIMITS.eachSky} fuegos artificiales o faroles a cada pueblito, y ${TOWN_LIMITS.eachCapsules} cápsulas del tiempo. En un pueblito caben ${TOWN_LIMITS.sky} fuegos artificiales y faroles en total.`],
      ['¿Qué es una cápsula del tiempo?', `Una predicción enterrada en la nieve hasta el ${CAPSULES_OPEN}. Nadie puede leerla antes de ese día. En tu propio pueblito puedes enterrar ${TOWN_LIMITS.ownCapsules}. Se pueden enterrar hasta ${TOWN_LIMITS.buryDays} días después de la medianoche.`],
      ['¿Puedo cambiar mi pueblito después?', 'Sí, todas las veces que quieras, con “Editar pueblito” en su página. Lo que te mandaron queda a salvo.'],
      ['¿La pantalla parpadea?', 'Nunca más de tres veces por segundo. Si tu teléfono o tu computadora tienen activada la opción de reducir el movimiento, cada fuego artificial se abre suavemente en su lugar y nada más se mueve.'],
  ['¿Cómo entro en mi pueblo?', 'Abre Mi código de acceso en el dispositivo original. En el otro, elige Entrar en mi pueblo y pega el código. No lo compartas.'],
  ['¿Cómo invito a mis amigos?', 'Compartir la historia copia el enlace público. Si el pueblo está cerrado con código, busca los códigos de visita en Opciones.'],
      ['¿Cómo lo pongo en Instagram?', 'En la página de tu pueblito, toca “Compartir en mi historia”. Recibes una imagen para publicar y tu enlace para pegarlo en un sticker de enlace. No publicamos nada por ti.'],
      ['¿Necesito una cuenta?', 'Sin registro ni anuncios. Contamos las acciones por país aproximado. Los totales diarios no incluyen nombres ni direcciones IP.'],
      ['¿Cuánto dura un pueblito?', `Cada pueblito se borra con todo lo que tiene ${TOWN_LIMITS.keepDays} días después de la medianoche. Si hay una predicción enterrada, se queda hasta ${TOWN_LIMITS.keepDays} días después del ${CAPSULES_OPEN}. Puedes borrar el tuyo antes.`],
      ['¿Y si alguien escribe algo hiriente?', 'Elige “Quitar este deseo” debajo de lo que escribió y se borra para siempre. También puedes dejar de recibir más cuando quieras.'],
    ],
    donateBody: 'Cualquier monto ayuda. Para darte las gracias, te regalo ocho fondos de pantalla de Año Nuevo con estos pueblitos, para tu teléfono y tu computadora.',
    donateSoonBody: 'Todavía no se puede donar. Mientras tanto, una reseña ayuda mucho, y compartir tu pueblito también.',
    smile: 'Ojalá mi proyectito tonto te haya sacado una sonrisa, con todos estos fuegos artificiales y deseos de tus amigos y tu familia.',
    ratingMissing: 'Toca un fuego artificial para decir cuánto te gustó.',
    // The garden's own says "jardín" here, which the English doesn't.
    codesOnlyVisit: 'Los códigos solo sirven para visitar. Para volver a entrar a tu pueblito desde otro teléfono necesitas tu enlace privado. Ese no lo compartas.',
  },
}
export default es
