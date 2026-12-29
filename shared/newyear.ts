/** The New Year edition: everything the browser and the Worker must agree on. No DOM, three.js or Worker APIs in here. */

import { LOOKS } from './garden.ts'

export const TOWN_LOOKS = {
  houses: ['cottage', 'gabled', 'cabin', 'casita'],
  tower: ['stone', 'timber', 'brick', 'lighthouse'],
  trees: ['fir', 'lights', 'birch', 'berry'],
  /** The same glazes as the garden's. */
  bowl: LOOKS.bowl,
  paint: ['plain', 'bands', 'checks', 'flakes', 'stars', 'scallops'],
  visitor: ['snowman', 'fox', 'penguin', 'cat', 'rabbit', 'bear'],
  extra: ['none', 'rink', 'train', 'market', 'carousel', 'bonfire'],
  sky: ['clear', 'moon', 'aurora', 'snowfall', 'ember'],
} as const
export type TownLookKey = keyof typeof TOWN_LOOKS
export type TownDetails = {
  time?: 'dusk' | 'late'
  snow?: 'none' | 'light' | 'heavy'
  walls?: 'rose' | 'jade' | 'blue'
  bulbs?: 'festive' | 'ice'
  paper?: Paper
  spark?: Spark
  shape?: FireworkStyle['shape']
}
export type TownLook = TownDetails & { [K in TownLookKey]: (typeof TOWN_LOOKS)[K][number] }
export const DEFAULT_TOWN: TownLook = {
  houses: 'cottage', tower: 'stone', trees: 'fir', bowl: 'cobalt', paint: 'flakes', visitor: 'fox', extra: 'rink', sky: 'clear',
}

/** What a friend can send. Fireworks and lanterns go up at midnight. A capsule stays buried until the last day of 2027. */
export const GIFT_KINDS = ['firework', 'lantern', 'capsule'] as const
export type GiftKind = (typeof GIFT_KINDS)[number]

export const FIREWORK_SHAPES = ['peony', 'willow', 'palm', 'ring', 'heart', 'star', 'bloom', 'spiral', 'crackle', 'egg'] as const
/** Colours of burning sparks. The Worker stores names; the scene paints the hex values. */
export const SPARKS = {
  gold: '#ffc24a', ember: '#ff7a3c', scarlet: '#ff4b4b', rose: '#ff7fa8', orchid: '#d58bff', ice: '#7cc4ff',
  sea: '#3fe0c5', lime: '#b4ee5a', snow: '#fff3dc', copper: '#e59a6b', royal: '#5b7dff', honey: '#ffe08a',
} as const
export type Spark = keyof typeof SPARKS
/** `main` is most of the burst, `second` its heart, tips or outline. */
export type FireworkStyle = { shape: (typeof FIREWORK_SHAPES)[number]; main: Spark; second: Spark }

export const LANTERN_FORMS = ['sky', 'globe', 'star', 'house'] as const
export const LANTERN_PATTERNS = ['plain', 'waves', 'flakes', 'petals', 'hearts'] as const
/** Paper with a light inside. */
export const PAPERS = {
  cream: '#ffe2a8', amber: '#ffb14f', coral: '#ff8a62', blush: '#ffb0b0', jade: '#9fdcb2', sky: '#a5d4f5', plum: '#d3a3de', white: '#fff4e2',
} as const
export type Paper = keyof typeof PAPERS
export type LanternStyle = { form: (typeof LANTERN_FORMS)[number]; pattern: (typeof LANTERN_PATTERNS)[number]; paper: Paper }

export const CAPSULE_CASES = ['tin', 'jar', 'chest', 'egg'] as const
export type CapsuleStyle = { case: (typeof CAPSULE_CASES)[number] }

export type Styles = { firework: FireworkStyle; lantern: LanternStyle; capsule: CapsuleStyle }
/** A gift without its words: all the scene ever needs. */
export type GiftStyle = { [K in GiftKind]: { kind: K; style: Styles[K] } }[GiftKind]
export type Gift = GiftStyle & { id: string; from: string; message: string }
/** What a visitor may see once midnight has come: how the sky looked, never who or what. `mine` marks what this browser sent. */
export type SkyGift = GiftStyle & { mine?: true }

/** The day that begins at the show, and the day the capsules open. Both begin in the owner's time zone. */
export const NEW_YEAR = '2027-01-01'
export const CAPSULE_DAY = '2027-12-31'
export const YEAR = 2027

export const TOWN_LIMITS = {
  name: 24, from: 24, message: 140, prediction: 280,
  /** Fireworks and lanterns together, in one town. */
  sky: 60, capsules: 40,
  /** From one friend, in one town. */
  eachSky: 5, eachCapsules: 2,
  /** Capsules the owner can bury. */
  ownCapsules: 5,
  /** Capsules can still be buried this long after midnight. */
  buryDays: 14,
  /** A town goes this long after its last opening: midnight, or the capsules if it has any. */
  keepDays: 60,
} as const

export type Counts = { [K in GiftKind]: number }

/** Cookie with the [id, name] of this browser's own towns, like MINE for gardens. */
export const MY_TOWNS = 'towns'

/**
 * What GET /api/towns/:id returns.
 *
 * Before midnight nobody, the owner included, is sent anything about a gift except how many there are of each kind.
 * `gifts` goes only to the owner and only after midnight. `capsules` goes only to the owner and only after `capsuleAt`.
 * `sky` goes to everyone else after midnight and holds no names and no words.
 */
export type TownView = {
  id: string
  name: string
  look: TownLook
  /** Epoch ms of midnight on January 1, 2027 in the owner's time zone. */
  opensAt: number
  /** Epoch ms of the start of December 31, 2027 in the owner's time zone. */
  capsuleAt: number
  /** The server's clock, so a page with a wrong clock still counts down to the right moment. */
  now: number
  open: boolean
  capsulesOpen: boolean
  /** The owner has stopped anything new from friends. */
  closed: boolean
  /** Visitors need the codes. The link alone isn't enough. */
  locked: boolean
  counts: Counts
  senders?: { kind: GiftKind; from: string }[]
  isOwner: boolean
  /** How many more this browser may send. For the owner only `capsules` can be above 0. Closed, full or too late is 0. */
  left: { sky: number; capsules: number }
  /** Sent only when the owner was recognised by cookie, so the page can save its lost copy again. */
  key?: string
  gifts?: Gift[]
  capsules?: Gift[]
  sky?: SkyGift[]
}

/** Body of POST /api/towns/:id/gifts. */
export type NewGift = GiftStyle & { from: string; message: string }
