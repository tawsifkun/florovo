import {
  type CapsuleStyle, type Counts, type FireworkStyle, type LanternStyle, type Paper, type Spark, TOWN_LIMITS, type TownLook, type TownLookKey,
} from '../../../shared/newyear.ts'
import { whose } from '../../../shared/words.ts'
import type { Words } from '../../words/en.ts'

const CAPSULES_OPEN = 'December 31, 2027'

const fireworks = (n: number) => (n === 1 ? '1 firework' : `${n} fireworks`)
const lanterns = (n: number) => (n === 1 ? '1 lantern' : `${n} lanterns`)
const predictions = (n: number) => (n === 1 ? '1 prediction' : `${n} predictions`)
/** "14 fireworks and 3 lanterns". Never called with nothing. */
const gifts = ({ firework, lantern }: Counts) => [firework && fireworks(firework), lantern && lanterns(lantern)].filter(Boolean).join(' and ')
const townOf = (name: string) => `${whose(name)} town`

const looks: { [K in TownLookKey]: Record<TownLook[K], string> } = {
  houses: { cottage: 'Cottages', gabled: 'Tall gables', cabin: 'Log cabins', casita: 'Casitas' },
  tower: { stone: 'Stone', timber: 'Timber', brick: 'Brick', lighthouse: 'Lighthouse' },
  trees: { fir: 'Firs', lights: 'Firs with lights', birch: 'Birches', berry: 'Red berries' },
  bowl: { celadon: 'Celadon', cobalt: 'Cobalt', oat: 'Oat', rose: 'Rose', ink: 'Ink', butter: 'Butter', lilac: 'Lilac', snow: 'Snow' },
  paint: { plain: 'Plain', bands: 'Bands', checks: 'Checks', flakes: 'Flakes', stars: 'Stars', scallops: 'Scallops' },
  visitor: { snowman: 'Snowman', fox: 'Fox', penguin: 'Penguin', cat: 'Cat', rabbit: 'Rabbit', bear: 'Bear' },
  extra: { none: 'Nothing', rink: 'Ice rink', train: 'Train', market: 'Market', carousel: 'Carousel', bonfire: 'Bonfire' },
  sky: { clear: 'Clear', moon: 'Moon', aurora: 'Aurora', snowfall: 'Snowfall', ember: 'Ember' },
}
const shapes: Record<FireworkStyle['shape'], string> = {
  peony: 'Peony', willow: 'Willow', palm: 'Palm', ring: 'Ring', heart: 'Heart', star: 'Star', bloom: 'Bloom', spiral: 'Spiral', crackle: 'Crackle', egg: 'Egg',
}
const sparks: Record<Spark, string> = {
  gold: 'Gold', ember: 'Ember', scarlet: 'Scarlet', rose: 'Rose', orchid: 'Orchid', ice: 'Ice', sea: 'Sea', lime: 'Lime', snow: 'Snow', copper: 'Copper', royal: 'Royal', honey: 'Honey',
}
const forms: Record<LanternStyle['form'], string> = { sky: 'Sky', globe: 'Globe', star: 'Star', house: 'House' }
const patterns: Record<LanternStyle['pattern'], string> = { plain: 'Plain', waves: 'Waves', flakes: 'Flakes', petals: 'Petals', hearts: 'Hearts' }
const papers: Record<Paper, string> = { cream: 'Cream', amber: 'Amber', coral: 'Coral', blush: 'Blush', jade: 'Jade', sky: 'Sky', plum: 'Plum', white: 'White' }
const cases: Record<CapsuleStyle['case'], string> = { tin: 'Biscuit tin', jar: 'Jar', chest: 'Chest', egg: 'Egg' }

const help: [question: string, answer: string][] = [
  ['Who can read the wishes?', 'Only the person whose town it is, and only after midnight. Until then all they can see is how many there are. Anyone else who watches the show sees the fireworks without names or words.'],
  ['When is midnight?', 'The moment January 1, 2027 begins where the town’s owner lives. It’s set when the town is made and can’t be moved.'],
  ['What do I do at midnight?', 'Open your town’s page a little before and leave it open. The show starts by itself. If you’re late it waits for you, and you can watch it again as often as you like.'],
  ['How do I film it?', 'Start your phone’s screen recording, then press “Start the show”. The buttons stay hidden unless you touch the screen, so only the sky, the town and the wishes are in the picture.'],
  ['How many can I send?', `Up to ${TOWN_LIMITS.eachSky} fireworks or lanterns to each friend’s town, and ${TOWN_LIMITS.eachCapsules} time capsules. A town holds ${TOWN_LIMITS.sky} fireworks and lanterns in all.`],
  ['What is a time capsule?', `A prediction, buried in the snow until ${CAPSULES_OPEN}. Nobody can read it before that day. You can bury ${TOWN_LIMITS.ownCapsules} in your own town. Burying stops ${TOWN_LIMITS.buryDays} days after midnight.`],
  ['Can I change my town later?', 'Yes, as often as you like, with “Edit town” on its page. What your friends sent stays safe.'],
  ['Will it flash?', 'Never more than three times in a second. If your phone or computer is set to reduce motion, each firework opens softly in place and nothing else moves.'],
  ['How do I log in?', 'Open My access code on your original device. Choose Log in to my town on the other device and paste it. Never share this code.'],
  ['How do I invite friends?', 'Share your story to copy the public link. For locked towns, find visitor codes in Options. These only let friends visit.'],
  ['How do I put it on Instagram?', 'On your town’s page, tap “Share to my story”. You get a picture to post and your link to paste into a Link sticker. Nothing is posted for you.'],
  ['Do I need an account?', 'No sign-up or ads. We count actions by approximate country. These daily totals contain no names or IP addresses.'],
  ['How long does a town last?', `Each town and everything in it is deleted ${TOWN_LIMITS.keepDays} days after midnight. If a prediction is buried there, it stays until ${TOWN_LIMITS.keepDays} days after ${CAPSULES_OPEN}. You can delete yours sooner.`],
  ['What if someone writes something unkind?', 'Choose “Remove this wish” under it and it’s deleted for good. You can also stop new ones whenever you like.'],
]

/** The English words of the New Year edition, and the pattern the other languages must fill in completely. */
const en = {
  townOf,
  looks,
  shapes,
  sparks,
  forms,
  patterns,
  papers,
  cases,
  /** On the wooden sign: `line` in large letters, `word` small, above it or below. */
  sign: (name: string) => ({ line: whose(name), word: 'town', wordFirst: false }),

  // Used all over
  noScene: 'This browser can’t draw the 3D town. Everything else still works.',
  sceneOffline: 'The 3D town didn’t load. Check your connection and reload the page.',
  loading: 'Loading the town',
  makeATown: 'Make a town',
  makeYourOwn: 'Make your own town',
  makeAnother: 'Make another town',
  editTown: 'Edit town',
  townCode: 'Town code',
  days: (n: number): string => (n === 1 ? 'day' : 'days'),
  hours: (n: number): string => (n === 1 ? 'hour' : 'hours'),
  minutes: (n: number): string => (n === 1 ? 'minute' : 'minutes'),
  seconds: (n: number): string => (n === 1 ? 'second' : 'seconds'),
  /** Read out instead of the ticking numbers. */
  leftSpoken: (days: number, hours: number, minutes: number) =>
    days > 0
      ? `${days === 1 ? '1 day' : `${days} days`} and ${hours === 1 ? '1 hour' : `${hours} hours`} until midnight`
      : hours > 0
        ? `${hours === 1 ? '1 hour' : `${hours} hours`} and ${minutes === 1 ? '1 minute' : `${minutes} minutes`} until midnight`
        : minutes > 0
          ? `${minutes === 1 ? '1 minute' : `${minutes} minutes`} until midnight`
          : 'Less than a minute until midnight',

  // Reminders
  remindMe: 'Remind me',
  remindMidnight: 'Remind me at midnight',
  reminded: 'Open the file you just got to put it in your calendar.',
  remindOwner: (name: string) => `Fireworks over ${townOf(name)}`,
  remindOwnerBody: 'Open your town before midnight and leave the page open. The show starts by itself.',
  remindFriend: (name: string) => `Midnight in ${townOf(name)}`,
  remindFriendBody: (name: string) => `The fireworks for ${name} go up now. Open the page to watch.`,
  remindCapsules: (name: string) => `Dig up the predictions in ${townOf(name)}`,
  remindCapsulesBody: 'They were buried at New Year and can be opened today.',

  // Front page
  /** The name of the site stands in front of it, in the browser's tab. */
  skyTitle: 'Fireworks',
  skyAccent: 'at midnight',
  skyIntro: 'Share your town. Each firework reveals a wish from a friend.',
  phoneHero: 'Fireworks at midnight',
  phoneInvite: 'Send a wish for midnight.',
  phoneWaiting: (counts: Counts) => gifts(counts) || 'Share your town to get wishes.',
  phoneCodes: 'Both codes let friends visit at',
  phonePrivate: 'Keep your owner link private.',
  headline: 'fireworks from your friends at midnight',
  hero: ['Your friends send fireworks.', 'Midnight sets them off.'] as [string, string],
  pitch: 'Make a tiny snowy town and share the link. Each firework opens at midnight on New Year’s Eve, with a friend’s wish inside.',
  /** `time` ticks: "09:41:22". */
  untilMidnight: (days: number, time: string) => `${days === 0 ? '' : days === 1 ? '1 day and ' : `${days} days and `}${time} until your midnight`,
  deleted: 'Your town and everything in it has been deleted.',
  welcome: (n: number): string => (n > 1 ? 'Welcome back. Your towns are still under snow.' : 'Welcome back. Your town is still under snow.'),
  makeMine: 'Make my town',
  /** Without a name it is the person's own, only town. */
  goTo: (name?: string) => (name ? `Go to ${townOf(name)}` : 'Go to my town'),
  showFirst: 'Watch a show first',
  watchAShow: 'Watch a show',
  haveCodes: 'I have a town’s codes',
  heroAfter: ['It’s 2027.', 'Spring is next.'] as [string, string],
  pitchAfter: 'Midnight has passed where you are, so new towns are closed. At Easter your friends hide painted eggs in a tiny garden, each with a note inside.',
  easterGarden: 'Make your Easter garden',

  // Building and editing
  build: 'Build your town',
  townParts: 'Parts of the town',
  parts: { houses: 'Houses', tower: 'Tower', trees: 'Trees', bowl: 'Bowl', visitor: 'Visitor', extra: 'Extra', sky: 'Sky' },
  whoseTown: 'Whose town is it?',
  nameMissing: 'Add a name so friends know whose town it is.',
  startsAt: (city: string) =>
    city ? `The show starts at midnight on New Year’s Eve in ${city}, your time zone.` : 'The show starts at midnight on New Year’s Eve in your time zone.',
  building: 'Building it…',
  editTitle: 'Edit your town',

  // A wrong address, and trouble
  noPage: 'There’s no page here',
  noPageBody: 'The link may be missing a few letters. If a friend sent it, ask them to send it again.',
  toStart: 'Go to the start',
  townMissing: 'This town isn’t here',
  townFailed: 'The town didn’t load',
  finding: 'Finding the town…',
  badLink: 'That private link didn’t fit this town. Check that you copied all of it.',

  // The owner, before midnight
  waiting: (counts: Counts) => (counts.firework + counts.lantern === 0 ? 'No fireworks yet. Share the link to get the first one.' : `${gifts(counts)} waiting in the snow.`),
  opensItself: 'Open this page before midnight and leave it open. The show starts by itself.',
  saved: 'Your changes are saved.',
  stopped: 'New ones are stopped.',
  shareText: 'I made a tiny snowy town. Send a firework with a wish inside, and I’ll read it when it opens at midnight on New Year’s Eve.',
  buryPrediction: 'Bury a prediction',
  /** The soonest moments. */
  soon: 'Nearly midnight',
  soonBody: 'Leave this page open. The show starts by itself.',
  soundOn: 'Turn on sound',
  soundReady: 'Sound is on.',

  // Options
  allowNew: 'Allow new ones',
  stopNew: 'Stop new ones',
  deleteTown: 'Delete this town',
  deleteAsk: (counts: Counts): string =>
    counts.firework + counts.lantern + counts.capsule === 0 ? 'Delete this town? You can’t get it back.' : 'Delete this town and everything your friends sent? You can’t get it back.',

  // The owner, at midnight and after
  happyNewYear: (name: string) => `Happy\u00A0New\u00A0Year, ${name}`,
  wishesWaiting: (n: number) =>
    n === 0 ? 'Nobody sent one before midnight. The sky still has something for you.' : n === 1 ? 'One wish is waiting.' : `${n} wishes are waiting.`,
  /** `minutes` is at least 1. */
  lasts: (minutes: number) => `The show takes about ${minutes === 1 ? 'a minute' : `${minutes} minutes`}. Turn the sound up.`,
  startShow: 'Start the show',
  justRead: 'Just read them',
  after: 'That was your midnight',
  /** Friends' fireworks go on going up over the town. `mouse`: there is one to point with. */
  pointAt: (mouse: boolean): string => (mouse ? 'Point at a firework to see who sent it.' : 'Tap a firework to see who sent it.'),
  afterWishes: (n: number, leaves: string) => `${n === 1 ? 'Your wish stays' : `All ${n} wishes stay`} here until ${leaves}. After that the town is cleared away.`,
  afterNone: (leaves: string) => `The town stays here until ${leaves}, then it’s cleared away.`,
  watchAgain: 'Watch it again',
  watchShow: 'Watch the show',
  wishes: 'Your wishes',
  copyWishes: 'Copy all the wishes',
  /** On the clipboard, above the wishes. */
  copyHeading: (name: string) => `New Year wishes for ${name}, 2027`,
  showAll: (n: number) => `Show all ${n}`,
  showFewer: 'Show fewer',
  wishFrom: (name: string) => `A wish from ${name}`,
  aWish: 'A wish',
  removeWish: 'Remove this wish',
  removeWishAsk: 'Delete this wish? You can’t get it back.',
  nextWish: 'Next wish',
  nextPrediction: 'Next prediction',
  springNext: 'Spring is next',
  springBody: 'At Easter your friends hide painted eggs in a tiny garden, and you go and find them.',

  // During the show
  theShow: 'The midnight show',
  pause: 'Pause',
  resume: 'Carry on',
  nextOne: 'Next',
  leaveShow: 'Leave the show',
  yours: 'Yours',
  /** At the finale, like the end of a film. `others` is how many more there were. */
  sentBy: (names: string[], others: number) => ({ line: 'This sky was made by', names: others > 0 ? [...names, others === 1 ? '1 more friend' : `${others} more friends`] : names }),

  // On the paper tag of whatever someone points at
  secret: 'Secret until midnight',
  secretCapsule: `Sealed until ${CAPSULES_OPEN}`,
  onlyOwner: (name: string) => `Only ${name} can see who sent it`,

  // Capsules, once buried
  sealed: (n: number) => `${predictions(n)}, sealed until ${CAPSULES_OPEN}.`,
  digTitle: 'It’s time to dig',
  digBody: (n: number) => (n === 1 ? 'One prediction for 2027 is buried here. See if it came true.' : `${n} predictions for 2027 are buried here. See which ones came true.`),
  digFirst: 'Dig one up',
  digNext: (left: number) => `Dig up another (${left}\u00A0left)`,
  digging: 'Digging…',
  allDug: 'Every prediction is out',
  allDugBody: (leaves: string) => `They stay here until ${leaves}, then the town is cleared away.`,
  predictions: 'Predictions',
  predictionFrom: (name: string) => `A prediction from ${name}`,
  removePrediction: 'Remove this prediction',
  removePredictionAsk: 'Delete this prediction? You can’t get it back.',
  readWishes: 'Read the wishes again',

  // A friend's visit
  soFar: (counts: Counts) => (counts.firework + counts.lantern === 0 ? 'Nothing in the snow yet. Yours would be the first.' : `${gifts(counts)} in the snow so far.`),
  invite: (name: string) => `Pick a firework and write ${name} a wish. It opens over the town at midnight on New Year’s Eve.`,
  /** When midnight there isn't midnight here. */
  yourTime: (time: string, day: string) => `Midnight there is ${time} on ${day} where you are.`,
  sendFirework: 'Send a firework',
  sendLantern: 'Send a lantern',
  buryCapsule: 'Bury a time capsule',
  chooseFirework: 'Choose your firework',
  fireworkParts: 'Parts of the firework',
  shape: 'Shape',
  colour: 'Colour',
  secondColour: 'Second colour',
  chooseLantern: 'Choose your lantern',
  lanternParts: 'Parts of the lantern',
  pattern: 'Pattern',
  paper: 'Paper',
  chooseCapsule: 'Choose what to bury',
  capsuleKind: 'Capsule',
  capsuleBody: (name: string) => `Write a prediction for ${name}. It stays buried until ${CAPSULES_OPEN}.`,
  ownCapsuleBody: `Write yourself a prediction. It stays buried until ${CAPSULES_OPEN}, and you can’t peek.`,
  writeWish: 'Write your wish',
  yourWish: 'Your wish',
  wishHint: (name: string) => `${name} sees your name and wish at midnight, not before.`,
  writePrediction: 'Write your prediction',
  yourPrediction: 'Your prediction',
  predictionHint: (name: string) => `${name} can open it on ${CAPSULES_OPEN}.`,
  noName: 'Add your name so they know who it’s from.',
  noWish: 'Write a wish to go inside.',
  noPrediction: 'Write a prediction to go inside.',
  unfinished: 'Finish the sentence first.',
  needIdea: 'Need an idea?',
  anotherIdea: 'Another idea',
  /** Beginnings for people to finish. Each ends where they carry on typing. */
  wishIdeas: ['This year you made me laugh when ', 'Thank you for the time you ', 'In 2027 let’s finally ', 'You may not know this, but ', 'I still owe you for ', 'Next year I hope you get ', 'My favourite day with you this year was '],
  predictionIdeas: ['By December you’ll have ', 'A year from now we’ll be laughing about ', 'I bet you still haven’t ', 'What you’re worried about now will ', 'In 2027 I’ll owe you ', 'The song you’ll play all year is '],
  ownIdeas: ['By December I’ll ', 'This is the year I stop ', 'A year from now I won’t care about ', 'I’ll have learned how to ', 'The friend I’ll see more of is ', 'I’ll still be '],
  send: 'Send it',
  bury: 'Bury it',
  burying: 'Burying it…',
  sentFirework: 'It’s in the snow',
  sentFireworkBody: (name: string) => `It goes up at midnight. Only ${name} will see your wish.`,
  sentLantern: 'Your lantern is in the snow',
  sentLanternBody: (name: string) => `It rises at midnight. Only ${name} will see your wish.`,
  sentCapsule: 'It’s buried',
  sentCapsuleBody: (name: string) => `${name} can dig it up on ${CAPSULES_OPEN}.`,
  ownSentBody: (left: number): string => (left === 0 ? `See you on ${CAPSULES_OPEN}. That was your last one.` : `See you on ${CAPSULES_OPEN}.`),
  sendAnother: (left: number) => `Send another (${left}\u00A0left)`,
  buryAnother: (left: number) => `Bury another (${left}\u00A0left)`,
  backToTown: 'Back to the town',
  hasStopped: (name: string) => `${name} has stopped taking new ones. You can still come back at midnight and watch the sky.`,
  noRoom: `This town is full. All ${TOWN_LIMITS.sky} places in the snow are taken.`,
  allYours: `All ${TOWN_LIMITS.eachSky} of yours are in the snow. Come back at midnight and watch them go up.`,

  // A friend, once midnight has come
  /** Someone was still writing when midnight came. */
  missed: 'Midnight came first, so your wish wasn’t sent.',
  wentUp: (name: string, counts: Counts) => (counts.firework + counts.lantern === 0 ? `Midnight has come to ${townOf(name)}.` : `${gifts(counts)} went up over ${townOf(name)} at midnight.`),
  wordless: (name: string) => `You can watch the same sky. The names and wishes are only for ${name}.`,
  watchSky: (name: string) => `Watch ${whose(name)} sky`,
  skyOver: (name: string) => `That was ${whose(name)} midnight`,
  skyOverBody: (name: string) => `${name} gets the same fireworks, with the wishes.`,

  // Codes
  saveCodes: 'Save your codes',
  /** The first part is bold. */
  saveCodesBody: (page: string): [string, string] => ['Keep them somewhere safe', `, like your notes or a screenshot. Anyone you give both to can visit your town at ${page}.`],
  visit: 'Visit a town',
  opensWithCodes: 'This town opens with codes',
  openTown: 'Open the town',

  // The example
  example: 'An example midnight',
  exampleBody: 'Eight made-up friends sent Maya something. Watch it the way she would.',
  exampleName: 'Maya',
  exampleEnd: 'Those friends were made up',
  exampleEndBody: 'Yours know you better. Make a town, share the link, and see what they write.',
  /** Once midnight has passed where they are, so no new town can be made. */
  exampleEndLate: 'New towns are closed until next New Year. Their wishes are still here to read.',
  exampleFailed: 'The example needs the 3D town, and it didn’t load. You can still read the wishes.',
  exampleWishes: 'What they wrote',
  /** One per gift, in the order of ui/try.tsx. At most 140 letters each. */
  samples: [
    { from: 'Theo', message: 'You ran a marathon this year and finished one jigsaw. We all know which one you bring up at parties.' },
    { from: 'Priya', message: 'Thank you for driving me to the hospital at 4 a.m. and pretending the coffee was good.' },
    { from: 'Dad', message: 'I pressed the button twice so you may get two of these. Happy New Year love. Ring your mother.' },
    { from: 'Inés', message: 'This one is for your gran. She would have stayed up for it.' },
    { from: 'Jonas', message: 'You still owe me six euros from the tombola. I’m putting it in the sky so there are witnesses.' },
    { from: 'Amara', message: 'In 2027 we go to the sea in winter and eat soup out of a flask. I’ve bought the flask.' },
    { from: 'Sami, age 7', message: 'I picked the spinny one. If I am asleep when it goes tell me if it was good.' },
    { from: 'Walt', message: 'Your bread was a brick in March and a loaf by June. I expect 2027 to go the same way.' },
  ] as { from: string; message: string }[],

  // Instagram story
  storyHeading: (name: string) => `Send a firework to ${townOf(name)}`,
  storyHeadingAfter: (name: string) => `Midnight in ${townOf(name)}`,
  storyAlt: (name: string) => `Your story picture: ${townOf(name)}, with its link underneath.`,
  stepPasteLink: 'Add a Link sticker and paste your town’s link.',
  privateRefused: 'Your browser wouldn’t copy it. Copy it from “Codes” on your town’s page.',

  /** Laid over the shared words that speak of eggs and gardens, on these pages only. See ../lang.ts. */
  instead: {
    refused: { link: 'Links can’t go in the town. Take it out and try again.', unkind: 'That could really hurt someone. Try kinder words.' },
    noAnswer: 'The town didn’t answer properly. Try again in a moment.',
    helpStart: 'You make a town and share its link. Friends send fireworks, each with a wish inside. At midnight on New Year’s Eve they go up one by one, and you read every wish as it opens.',
    help,
    donateBody: 'Any amount helps. To say thank you, I’ll give you eight New Year wallpapers of these little towns, for your phone and computer.',
    donateSoonBody: 'There’s no way to donate just yet. Until there is, a review helps a lot, and so does sharing your town.',
    smile: 'I hope my dumb little project put a little smile on your face, with all these fireworks and wishes from your friends and family.',
    ratingMissing: 'Tap a firework to say how much you liked it.',
  } as Partial<Words>,
}

export type TownWords = typeof en
export default en
