import { SITE } from '../../shared/garden.ts'
import type { Lang } from '../../shared/lang.ts'
import { TOWN_LIMITS } from '../../shared/newyear.ts'
import { whose } from '../../shared/words.ts'
import { type ProblemName, PROBLEMS } from '../words.ts'

const { eachSky, eachCapsules, ownCapsules, buryDays } = TOWN_LIMITS

/** The garden's sentences that are just as true of a town. */
const FITTING = ['unkind', 'notJson', 'tooBig', 'badBody', 'timeZone', 'sayLocked', 'noChange', 'badMethod', 'nothing', 'server'] as const satisfies ProblemName[]
const fitting = (lang: Lang) => Object.fromEntries(FITTING.map((name) => [name, PROBLEMS[lang][name]])) as Record<(typeof FITTING)[number], string>

/** The first part goes by the garden's names, because the garden's helpers throw them. */
const en = {
  ...fitting('en'),
  link: 'Links can’t go in the town. Take it out and try again.',
  noGarden: 'We can’t find that town. Check the link, or it may have been cleared away.',
  noEgg: 'That isn’t in the town any more.',
  notOwner: 'Only the town’s owner can do that.',
  locked: 'This town opens with codes. Ask its owner for them.',
  notOpen: 'That hasn’t opened yet, or it isn’t here any more.',
  started: 'Midnight has come to this town, so no more fireworks or lanterns can go up.',
  closed: 'This town isn’t taking anything new.',
  full: 'The sky over this town is full. There’s no room for one more.',
  enough: `You’ve sent all ${eachSky} of your fireworks and lanterns to this town. Leave some sky for the others.`,
  gardenName: 'Add your name so friends know whose town it is.',
  look: 'Choose how your town looks first.',
  past: 'The new year has already begun where you are.',
  manyGardens: 'That’s a lot of towns for one day. Come back tomorrow to make another.',
  eggFrom: 'Add your name so they know who it’s from.',
  eggNote: 'Write a few words to go inside.',
  eggStyle: 'Choose what it looks like first.',
  manyEggs: 'A lot has been sent from your connection. Try again later, or from another one.',
  sayClosed: 'Say whether the town is closed or not.',
  manyTries: 'That’s a lot of tries. Give it an hour, or ask for the town’s link.',
  badCodes: 'Those codes don’t open a town. Check both with whoever gave you them.',

  ownerSky: 'Fireworks and lanterns come from your friends. You can bury a capsule of your own.',
  tooLate: `Capsules could only be buried until ${buryDays} days after midnight.`,
  capsulesFull: 'There’s no room in this town for another capsule.',
  capsulesEnough: `You’ve already buried your ${eachCapsules} capsules in this town. Leave some room for the others.`,
  ownEnough: `You’ve already buried your ${ownCapsules} capsules.`,
}
export type TownProblem = keyof typeof en

export const TOWN_PROBLEMS: Record<Lang, Record<TownProblem, string>> = {
  en,
  es: {
    ...fitting('es'),
    link: 'En el pueblito no se pueden poner enlaces. Quítalo e inténtalo de nuevo.',
    noGarden: 'No encontramos ese pueblito. Revisa el enlace; también puede que ya se haya borrado.',
    noEgg: 'Eso ya no está en el pueblito.',
    notOwner: 'Eso solo lo puede hacer quien creó el pueblito.',
    locked: 'Este pueblito se abre con códigos. Pídeselos a quien lo creó.',
    notOpen: 'Eso todavía no se abre, o ya no está aquí.',
    started: 'Ya es medianoche en este pueblito, así que no se pueden lanzar más fuegos artificiales ni faroles.',
    closed: 'Este pueblito ya no recibe nada nuevo.',
    full: 'El cielo de este pueblito está lleno. Ya no cabe ni uno más.',
    enough: `Ya mandaste tus ${eachSky} fuegos artificiales y faroles a este pueblito. Deja un poco de cielo para los demás.`,
    gardenName: 'Escribe tu nombre para que sepan de quién es el pueblito.',
    look: 'Primero elige cómo se ve tu pueblito.',
    past: 'Donde estás ya empezó el año nuevo.',
    manyGardens: 'Son muchos pueblitos para un solo día. Vuelve mañana para hacer otro.',
    eggFrom: 'Escribe tu nombre para que sepan de quién es.',
    eggNote: 'Escribe unas palabras para poner dentro.',
    eggStyle: 'Primero elige cómo se ve.',
    manyEggs: 'Se han mandado muchas cosas desde tu conexión. Inténtalo más tarde o desde otra.',
    sayClosed: 'Indica si el pueblito está cerrado o no.',
    manyTries: 'Son muchos intentos. Espera una hora o pide el enlace del pueblito.',
    badCodes: 'Esos códigos no abren ningún pueblito. Revisa los dos con quien te los dio.',

    ownerSky: 'Los fuegos artificiales y los faroles los mandan tus amigos. Tú puedes enterrar una cápsula.',
    tooLate: `Las cápsulas solo se podían enterrar hasta ${buryDays} días después de la medianoche.`,
    capsulesFull: 'En este pueblito ya no cabe otra cápsula.',
    capsulesEnough: `Ya enterraste tus ${eachCapsules} cápsulas en este pueblito. Deja un poco de lugar para los demás.`,
    ownEnough: `Ya enterraste tus ${ownCapsules} cápsulas.`,
  },
  pt: {
    ...fitting('pt'),
    link: 'Não dá para colocar links na cidadezinha. Tire o link e tente de novo.',
    noGarden: 'Não encontramos essa cidadezinha. Confira o link; ela também pode já ter sido apagada.',
    noEgg: 'Isso não está mais na cidadezinha.',
    notOwner: 'Só quem criou a cidadezinha pode fazer isso.',
    locked: 'Esta cidadezinha abre com códigos. Peça os códigos a quem criou.',
    notOpen: 'Isso ainda não abriu, ou não está mais aqui.',
    started: 'Já é meia-noite nesta cidadezinha, então não dá mais para mandar fogos nem lanternas.',
    closed: 'Esta cidadezinha não está mais recebendo nada.',
    full: 'O céu desta cidadezinha está cheio. Não cabe mais nenhum.',
    enough: `Você já mandou seus ${eachSky} fogos e lanternas para esta cidadezinha. Deixe um pouco de céu para os outros.`,
    gardenName: 'Escreva seu nome para saberem de quem é a cidadezinha.',
    look: 'Primeiro escolha a aparência da sua cidadezinha.',
    past: 'O ano-novo já começou onde você está.',
    manyGardens: 'São muitas cidadezinhas para um dia só. Volte amanhã para fazer outra.',
    eggFrom: 'Escreva seu nome para saberem de quem é.',
    eggNote: 'Escreva umas palavrinhas para colocar dentro.',
    eggStyle: 'Primeiro escolha a aparência.',
    manyEggs: 'Já saiu muita coisa da sua conexão. Tente mais tarde ou por outra.',
    sayClosed: 'Diga se a cidadezinha está fechada ou não.',
    manyTries: 'Foram muitas tentativas. Espere uma hora ou peça o link da cidadezinha.',
    badCodes: 'Esses códigos não abrem nenhuma cidadezinha. Confira os dois com quem passou para você.',

    ownerSky: 'Os fogos e as lanternas vêm dos seus amigos. Você pode enterrar uma cápsula.',
    tooLate: `Só dava para enterrar cápsulas até ${buryDays} dias depois da meia-noite.`,
    capsulesFull: 'Não cabe mais nenhuma cápsula nesta cidadezinha.',
    capsulesEnough: `Você já enterrou suas ${eachCapsules} cápsulas nesta cidadezinha. Deixe um espacinho para os outros.`,
    ownEnough: `Você já enterrou suas ${ownCapsules} cápsulas.`,
  },
}

type Preview = { title: string; description: string }
/** Link previews. The front page in English is described in newyear.html too. `send` is for a town that still takes fireworks, `waiting` for one that doesn't, `after` for once midnight has come. */
type TownPreviews = { home: Preview; send: (name: string) => Preview; waiting: (name: string) => Preview; after: (name: string) => Preview; image: string }
export const TOWN_PREVIEWS: Record<Lang, TownPreviews> = {
  en: {
    home: {
      title: `${SITE}: fireworks from your friends at midnight`,
      description: 'Make a tiny snowy town and share the link. Friends send fireworks with wishes inside, and at midnight on New Year’s Eve they go up one by one.',
    },
    send: (name) => ({
      title: `Send ${name} a firework for midnight`,
      description: `Choose its shape and colours and put a wish inside. It goes up over ${whose(name)} tiny town as the new year begins.`,
    }),
    waiting: (name) => ({ title: `${whose(name)} New Year town`, description: 'A tiny snowy town, waiting for midnight. Make one of your own.' }),
    after: (name) => ({ title: `${whose(name)} midnight fireworks`, description: 'Watch what friends sent up over a tiny snowy town as the new year began.' }),
    image: 'Fireworks over a tiny snowy town with a clock tower, standing in a blue ceramic bowl.',
  },
  es: {
    home: {
      title: `${SITE}: fuegos artificiales de tus amigos a medianoche`,
      description: 'Haz un pueblito nevado y comparte el enlace. Tus amigos mandan fuegos artificiales con deseos dentro, y a la medianoche de Año Nuevo se lanzan uno por uno.',
    },
    send: (name) => ({
      title: `Mándale a ${name} fuegos artificiales para la medianoche`,
      description: `Elige la forma y los colores y pon un deseo dentro. Se lanzan sobre el pueblito de ${name} al empezar el año.`,
    }),
    waiting: (name) => ({ title: `El pueblito de Año Nuevo de ${name}`, description: 'Un pueblito nevado que espera la medianoche. Haz el tuyo.' }),
    after: (name) => ({ title: `Los fuegos artificiales de ${name}`, description: 'Mira lo que sus amigos lanzaron sobre un pueblito nevado al empezar el año.' }),
    image: 'Fuegos artificiales sobre un pueblito nevado con una torre de reloj, en una maceta de cerámica azul.',
  },
  pt: {
    home: {
      title: `${SITE}: fogos dos seus amigos à meia-noite`,
      description: 'Faça uma cidadezinha com neve e compartilhe o link. Seus amigos mandam fogos com desejos dentro, e à meia-noite do Ano-Novo eles sobem um por um.',
    },
    send: (name) => ({
      title: `Mande fogos para a virada de ${name}`,
      description: `Escolha a forma e as cores e coloque um desejo dentro. Eles sobem sobre a cidadezinha de ${name} na virada do ano.`,
    }),
    waiting: (name) => ({ title: `A cidadezinha de Ano-Novo de ${name}`, description: 'Uma cidadezinha com neve, esperando a meia-noite. Faça a sua.' }),
    after: (name) => ({ title: `Os fogos da virada de ${name}`, description: 'Veja o que os amigos mandaram para o céu de uma cidadezinha com neve na virada do ano.' }),
    image: 'Fogos sobre uma cidadezinha com neve e uma torre de relógio, em um vaso de cerâmica azul.',
  },
}
