import { type EGG_PATTERNS, type EggColour, LIMITS, type Look, type LookKey, SITE } from '../../shared/garden.ts'
import { COMMON, whose } from '../../shared/words.ts'

const eggs = (n: number) => (n === 1 ? '1 egg' : `${n} eggs`)
const { gardenOf } = COMMON.en

const looks: { [K in LookKey]: Record<Look[K], string> } = {
  tree: { cherry: 'Cherry', willow: 'Willow', lemon: 'Lemon', wisteria: 'Wisteria', birch: 'Birch' },
  flowers: { tulips: 'Tulips', daffodils: 'Daffodils', daisies: 'Daisies', bluebells: 'Bluebells', poppies: 'Poppies', mixed: 'Mixed' },
  bowl: { celadon: 'Celadon', cobalt: 'Cobalt', oat: 'Oat', rose: 'Rose', ink: 'Ink', butter: 'Butter', lilac: 'Lilac', snow: 'Snow' },
  paint: { plain: 'Plain', bands: 'Bands', checks: 'Checks', blossom: 'Blossom', scallops: 'Scallops' },
  visitor: { rabbit: 'Rabbit', duck: 'Duck', snail: 'Snail', hedgehog: 'Hedgehog', frog: 'Frog', cat: 'Cat' },
  extra: { none: 'Nothing', pond: 'Pond', lanterns: 'Lanterns', birdhouse: 'Birdhouse', picnic: 'Picnic' },
  sky: { morning: 'Morning', noon: 'Noon', dusk: 'Dusk', moonlit: 'Moonlit', lavender: 'Lavender', rain: 'Rain' },
}
const patterns: Record<(typeof EGG_PATTERNS)[number], string> = {
  speckle: 'Speckle', bands: 'Bands', dots: 'Dots', zigzag: 'Zigzag', petals: 'Petals', checks: 'Checks', stars: 'Stars', hearts: 'Hearts', dipped: 'Dipped',
}
const colours: Record<EggColour, string> = {
  yolk: 'Yolk', coral: 'Coral', rose: 'Rose', lilac: 'Lilac', sky: 'Sky', mint: 'Mint',
  cream: 'Cream', cocoa: 'Cocoa', berry: 'Berry', leaf: 'Leaf', navy: 'Navy', peach: 'Peach',
}
const help: [question: string, answer: string][] = [
  ['Who can read the notes?', 'Only the person whose garden it is, and only once the hunt opens. Until then all they can see is how many eggs there are. Nobody else ever sees who sent an egg.'],
  ['Can I change my garden later?', 'Yes, as often as you like, with “Edit garden” on its page. The eggs in it stay safe. If one was sitting in something you take away, it moves close by.'],
  ['What are the codes for?', 'They’re another way to invite people, besides the link. Anyone who has both your tree code and your access code can visit your garden. They can never read your notes with them. In Options you can choose to let in only people with the codes.'],
  ['How many eggs can I hide?', `Up to ${LIMITS.each} in each friend’s garden, so nobody can flood it. A garden holds ${LIMITS.eggs} in all.`],
  ['When does the hunt open?', 'At midnight, as the day you picked begins where you live: March 28, 2027 for Easter, or May 2, 2027 for Orthodox Easter.'],
  ['What if I lose my private link?', 'The browser you made your garden in remembers you. The private link is for getting in from another phone, or after that browser’s data has been cleared. We can’t send you a new one, so keep it somewhere safe. You’ll find it under “Codes”.'],
  ['How do I put it on Instagram?', 'On your garden’s page, tap “Share to my story”. You get a picture to post and your link to paste into a Link sticker. Nothing is posted for you.'],
  ['Do I need an account?', 'No. There’s nothing to sign up for, and no ads or tracking.'],
  ['How long does a garden last?', `Each garden and all its notes are deleted ${LIMITS.keepDays} days after its hunt opens. You can delete yours sooner.`],
  ['What if someone writes something unkind?', 'Choose “Remove this egg” under the note and it’s deleted for good. You can also stop new eggs whenever you like.'],
]

/** The English words, and the pattern the other languages must fill in completely. */
const en = {
  ...COMMON.en,
  eggs,
  looks,
  patterns,
  colours,
  /** On the wooden sign: `line` in large letters, `word` small, above it or below. */
  sign: (name: string) => ({ line: whose(name), word: 'garden', wordFirst: false }),

  // Used all over
  back: 'Back',
  next: 'Next',
  close: 'Close',
  copied: 'Copied',
  copyRefused: 'Your browser wouldn’t copy it. Select it here instead.',
  copyLink: 'Copy link',
  copyPrivate: 'Copy private link',
  tryAgain: 'Try again',
  surprise: 'Surprise me',
  yourName: 'Your name',
  makeAGarden: 'Make a garden',
  makeYourOwn: 'Make your own garden',
  codes: 'Codes',
  editGarden: 'Edit garden',
  deleteIt: 'Delete it',
  keepIt: 'Keep it',
  charactersLeft: (n: number) => (n === 1 ? '1 character left' : `${n} characters left`),
  charactersSpoken: (n: number) => (n < 10 ? 'Fewer than 10 characters left' : `About ${Math.floor(n / 10) * 10} characters left`),

  // Trouble reaching the server
  broken: 'Something went wrong here. Reload the page and try again.',
  noAnswer: 'The garden didn’t answer properly. Try again in a moment.',
  slow: 'This is taking too long. Check your connection and try again.',
  offline: 'You seem to be offline. Check your connection and try again.',
  notLoaded: 'That didn’t load. Check your connection and try again.',

  // Around every page
  noScene: 'This browser can’t draw the 3D garden. Everything else still works.',
  sceneOffline: 'The 3D garden didn’t load. Check your connection and reload the page.',
  loading: 'Loading the garden',
  sound: 'Sound',
  language: 'Language',
  howItWorks: 'How it works',
  helpStart: 'You make a garden and share its link. Friends paint an egg, write you a note and hide it. On Easter you go and find them all.',
  help,
  support: `Support ${SITE}`,

  // Donations and reviews
  reviewOrDonate: 'Review or donate',
  /** Said once, after the last egg has been opened. */
  smile: 'I hope my dumb little project put a little smile on your face, with all these notes from your friends and family.',
  personalBody: `${SITE} is a personal project. There’s no company behind it, just me, so a donation or a review would help the most.`,
  donate: 'Donate',
  donateSoon: 'Donations open soon',
  donateSoonBody: 'There’s no way to donate just yet. Until there is, a review helps a lot, and so does sharing your garden.',
  leaveReview: 'Leave a review',
  reviewTitle: `How was ${SITE}?`,
  yourRating: 'Your rating',
  outOfFive: (n: number) => `${n} out of 5`,
  ratings: ['Not for me', 'It was okay', 'Nice', 'Really good', 'Loved it'] as [string, string, string, string, string],
  ratingMissing: 'Tap an egg to say how much you liked it.',
  reviewText: 'What did you think? (optional)',
  reviewName: 'Your name (optional)',
  reviewHint: `Only the person who made ${SITE} reads this. It isn’t shown on the site.`,
  sendReview: 'Send review',
  sending: 'Sending…',
  reviewSent: 'Thank you!',
  reviewSentBody: 'Your review arrived safely. It really does help.',

  // Front page
  hero: ['Your friends hide eggs.', 'You go and find them.'] as [string, string],
  deleted: 'Your garden and everything in it has been deleted.',
  welcome: (n: number) => `Welcome back. ${n > 1 ? 'Your gardens are' : 'Your garden is'} right where you left ${n > 1 ? 'them' : 'it'}.`,
  pitch: 'Make a tiny garden, share the link, and open the notes inside the eggs on Easter morning.',
  /** Without a name it is the person's own, only garden. */
  goTo: (name?: string) => `Go to ${name ? gardenOf(name) : 'my garden'}`,
  makeMine: 'Make my garden',
  makeAnother: 'Make another',
  tryFirst: 'Try a hunt first',
  tryHunt: 'Try a hunt',
  haveCodes: 'I have a garden’s codes',

  // Planting and editing
  gardenParts: 'Parts of the garden',
  parts: { tree: 'Tree', flowers: 'Flowers', bowl: 'Bowl', visitor: 'Visitor', extra: 'Extra', sky: 'Sky' },
  glaze: 'Glaze',
  decoration: 'Painted decoration',
  plant: 'Plant your garden',
  nameMissing: 'Add a name so friends know whose garden it is.',
  whoseGarden: 'Whose garden is it?',
  huntDay: 'Hunt day',
  making: 'Making it…',
  editTitle: 'Edit your garden',
  saving: 'Saving…',
  save: 'Save changes',
  cancel: 'Cancel',

  // The example, and a wrong address
  example: 'An example hunt',
  exampleFailed: 'The example didn’t load. Check your connection and reload the page.',
  exampleIntro: 'Six made-up friends hid an egg each. Turn the garden and tap the ones you spot.',
  exampleEnd: 'You found all six',
  exampleEndBody: 'Those friends were made up. Yours will write better notes.',
  /** One per egg, in the order of ui/samples.ts. */
  samples: [
    'You still have my blue umbrella. I’ve decided it lives with you now. Visit me when it rains.',
    'Remember when we got locked out and ate a whole carrot cake on the stairs? Best dinner of the year.',
    'I hid this behind the tree because you never look behind things. That’s also where your glasses are.',
    'Your lentil soup got me through February. Mine never tastes right without you behind me saying “more salt”.',
    'I painted this with my reading glasses on and it’s still crooked. I’m very fond of you, and of the egg.',
    'This egg is good for one lift to the airport. Yes, even the 5 a.m. kind.',
  ] as [string, string, string, string, string, string],
  notFound: 'Page not found',
  noPage: 'There’s no page here',
  noPageBody: 'The link may be missing a few letters. If a friend sent it, ask them to send it again.',
  toStart: 'Go to the start',

  // A garden's page
  gardenMissing: 'This garden isn’t here',
  gardenFailed: 'The garden didn’t load',
  finding: 'Finding the garden…',
  badLink: 'That private link didn’t fit this garden. Check that you copied all of it.',
  shareText: 'I made a little garden. Hide an egg in it with a note inside, and I’ll come looking on Easter.',
  hidden: (n: number) => (n === 0 ? 'No eggs yet. Share the link to get the first one.' : `${eggs(n)} hidden. No peeking.`),
  stopped: 'New eggs are stopped.',
  saved: 'Your changes are saved.',
  onlyCodes: 'Only people with your codes can visit.',
  countdown: (days: number, day: string) =>
    days <= 0
      ? 'The hunt opens any moment now.'
      : days === 1
        ? `The hunt opens at midnight, as ${day} begins.`
        : `${days} days to go. The hunt opens on ${day}.`,
  toStory: 'Share to my story',
  sendLink: 'Send link',
  options: 'Options',
  allowEggs: 'Allow new eggs',
  stopEggs: 'Stop new eggs',
  unlock: 'Let anyone with the link visit',
  lock: 'Only let people with codes visit',
  newCodes: 'Make new codes',
  newCodesAsk: 'Make new codes? The old ones stop working straight away.',
  newCodesYes: 'Make new ones',
  newCodesNo: 'Keep these',
  deleteGarden: 'Delete this garden',
  deleteAsk: (n: number) =>
    n === 0 ? 'Delete this garden? You can’t get it back.' : `Delete this garden and the ${n === 1 ? 'egg' : eggs(n)} in it? You can’t get them back.`,

  // The hunt
  happyEaster: (name: string) => `Happy Easter, ${name}`,
  huntIntro: 'Turn the garden and tap any egg you spot. Rest on one to see who it’s from.',
  lastGone: 'That was the last egg',
  lastGoneBody: (leaves: string) => `There’s nothing left to find. The garden is cleared away after ${leaves}.`,
  noneHidden: 'No eggs this time',
  noneHiddenBody: (day: string, leaves: string) => `Nobody hid one before the hunt opened on ${day}. The garden is still yours to look around until ${leaves}.`,
  foundAll: (n: number) => (n === 1 ? 'You found the only egg' : `You found all ${n}`),
  foundAllBody: (leaves: string) => `The notes stay here until ${leaves}, then the garden is cleared away. Save any you want to keep.`,
  notSaved: 'That one didn’t save, so it may be back in the garden next time. You can still read it under Notes for now.',
  from: 'from',
  notes: 'Notes',
  foundOf: (found: number, all: number) => `${found} of ${all} found`,
  eggsFound: 'Eggs found',
  openAnEgg: 'Open an egg',
  hint: 'Give me a hint',
  openNext: 'Open the next egg',
  hideNotes: 'Hide notes',
  noteFrom: (name: string) => `A note from ${name}`,
  aNote: 'A note',
  keepLooking: 'Keep looking',
  done: 'Done',
  removeEgg: 'Remove this egg',
  removeEggAsk: 'Delete this egg and its note? You can’t get them back.',

  // Codes
  treeCode: 'Tree code',
  accessCode: 'Access code',
  useAt: (page: string) => `Use them at ${page}`,
  saveCodes: 'Save your codes',
  /** The first part is bold. */
  saveCodesBody: (page: string): [string, string] => ['Keep them somewhere safe', `, like your notes or a screenshot. Anyone you give both to can visit your garden at ${page}.`],
  copyBoth: 'Copy both',
  codesOnlyVisit: 'Codes only let people visit. To get back in as the owner on another phone, you need your private link. Don’t share that one.',
  visit: 'Visit a garden',
  opensWithCodes: 'This garden opens with codes',
  typeCodes: 'Type the two codes its owner gave you.',
  codeLength: 'This code has 8 letters and numbers.',
  opening: 'Opening…',
  openGarden: 'Open the garden',

  // Hiding an egg
  noName: 'Add your name so they know who the egg is from.',
  noNote: 'Write a little note to go inside the egg.',
  hiddenTitle: 'Hidden',
  hiddenBody: (name: string, day: string) => `${name} can’t see it until ${day}. Then your note is there to find.`,
  lastEgg: 'That was your last egg for this garden.',
  makeAnotherGarden: 'Make another garden',
  hideAnother: (left: number) => `Hide another (${left} left)`,
  tooLate: 'The hunt has started, so it’s too late to hide an egg.',
  isFinding: (name: string, n: number) => `${name} is finding ${n === 1 ? 'the one that’s' : 'the ones that are'} there.`,
  hasStopped: (name: string) => `${name} has stopped taking new eggs. If you still want to hide one, ask them to open it up again.`,
  allYours: (name: string, day: string) => `You’ve hidden all ${LIMITS.each} of your eggs here. ${name} goes looking on ${day}.`,
  noRoom: `All ${LIMITS.eggs} hiding places are taken, so there’s no room for another egg.`,
  hiddenSoFar: (n: number) => (n === 0 ? 'No eggs yet. Yours would be the first.' : `${eggs(n)} hidden so far.`),
  invite: (name: string, day: string) => `Paint an egg, put a note inside and hide it. ${name} goes looking on ${day}.`,
  youCanHide: (left: number, more: boolean) => (more ? `You can hide ${left} more.` : `You can hide up to ${LIMITS.each}.`),
  hideAnEgg: 'Hide an egg',
  paintTitle: 'Paint your egg',
  eggParts: 'Parts of the egg',
  pattern: 'Pattern',
  eggColour: 'Egg colour',
  patternColour: 'Pattern colour',
  writeTitle: 'Write your note',
  yourNote: 'Your note',
  noteHint: (name: string, day: string) => `${name} will see your name and note, but not before ${day}.`,
  hideTitle: 'Hide it well',
  goodSpot: 'That’s a good spot. Tap somewhere else to move it.',
  tapSpot: 'Turn the garden and tap a spot.',
  noSceneSpot: 'The garden can’t be shown here, so let us pick a spot for you.',
  hiding: 'Hiding it…',
  hideHere: 'Hide it here',
  pickSpot: 'Pick a spot for me',

  // Instagram story
  storyAlt: (name: string) => `Your story picture: ${gardenOf(name)}, with its link underneath.`,
  drawFailed: 'The picture didn’t come out.',
  drawing: 'Drawing your picture…',
  drawAgain: 'Draw it again',
  tapAgain: 'Your picture is ready. Tap once more to share it.',
  shareRefused: 'Sharing didn’t open here. Save the picture instead.',
  pressHold: 'If nothing was saved, press and hold the picture.',
  inDownloads: 'Look for it in your downloads.',
  linkIsCopied: 'Your link is already copied.',
  copiedHere: 'It’s copied on this computer.',
  stepShare: 'Tap Share, then choose Instagram and Story.',
  stepPaste: 'Add a Link sticker and paste.',
  stepPasteLink: 'Add a Link sticker and paste your garden’s link.',
  stepSavePhone: 'Save the picture and add it to a new story in Instagram.',
  stepSaveComputer: 'Save the picture, send it to your phone and add it to a new story.',
  stepHold: 'Press and hold the picture to save it, then add it to a new story.',
  sharedCopied: 'Link copied. Paste it in a Link sticker.',
  sharedNotCopied: 'Now copy your link and paste it in a Link sticker.',
  almostReady: 'Almost ready…',
  shareInstagram: 'Share to Instagram',
  savePicture: 'Save picture',
  notSaving: 'Not saving? Paste your private link into Safari or Chrome and share from there. Keep that one to yourself.',
  privateRefused: 'Your browser wouldn’t copy it. Copy it from “Codes” on your garden’s page.',
  privateCopied: 'Private link copied',
}

export type Words = typeof en
export default en
