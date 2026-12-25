/** Everything the browser and the Worker must agree on. No DOM, three.js or Worker APIs in here. */

/** The site's name, everywhere it is shown. */
export const SITE = 'Florovo'
/** What the front page is called in search results and link previews. */
export const HEADLINE = `${SITE}: hide eggs in a friend’s garden`

/** "Raisa’s", "James’" */
export const whose = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`)

export const LOOKS = {
  tree: ['cherry', 'willow', 'lemon', 'wisteria', 'birch'],
  flowers: ['tulips', 'daffodils', 'daisies', 'bluebells', 'poppies', 'mixed'],
  bowl: ['celadon', 'cobalt', 'oat', 'rose', 'ink', 'butter', 'lilac', 'snow'],
  /** Decoration painted on the bowl. */
  paint: ['plain', 'bands', 'checks', 'blossom', 'scallops'],
  visitor: ['rabbit', 'duck', 'snail', 'hedgehog', 'frog', 'cat'],
  /** One special thing standing in the garden. */
  extra: ['none', 'pond', 'lanterns', 'birdhouse', 'picnic'],
  sky: ['morning', 'noon', 'dusk', 'moonlit', 'lavender', 'rain'],
} as const
export type LookKey = keyof typeof LOOKS
export type Look = { [K in LookKey]: (typeof LOOKS)[K][number] }
export const DEFAULT_LOOK: Look = { tree: 'cherry', flowers: 'tulips', bowl: 'celadon', paint: 'plain', visitor: 'rabbit', extra: 'none', sky: 'morning' }

export const EGG_PATTERNS = ['speckle', 'bands', 'dots', 'zigzag', 'petals', 'checks', 'stars', 'hearts', 'dipped'] as const
/** Egg colours by name. The Worker stores names; the scene paints the hex values. */
export const EGG_COLOURS = {
  yolk: '#f3b63a', coral: '#e97a5f', rose: '#f0a9b4', lilac: '#b7a3d6',
  sky: '#8fbfd9', mint: '#9fcdb0', cream: '#f8f0de', cocoa: '#6b4534',
  berry: '#a83f5b', leaf: '#5f8a5a', navy: '#31456f', peach: '#f7c39b',
} as const
export type EggColour = keyof typeof EGG_COLOURS
export type EggStyle = { pattern: (typeof EGG_PATTERNS)[number]; base: EggColour; mark: EggColour }

/** Garden-space position. The soil is a disc of radius 3 centred on the origin, y is up. */
export type Spot = { x: number; y: number; z: number }

export const HOLIDAYS = {
  easter: { date: '2027-03-28', label: 'Easter, March 28' },
  orthodox: { date: '2027-05-02', label: 'Orthodox Easter, May 2' },
} as const
export type Holiday = keyof typeof HOLIDAYS

/** Cookie with the [id, name] of this browser's own gardens, newest first. It holds no keys, so the page may read it. */
export const MINE = 'mine'
export function readMine(cookies: string): { id: string; name: string }[] {
  try {
    const list: unknown = JSON.parse(decodeURIComponent(new RegExp(`(?:^|;\\s*)${MINE}=([^;]*)`).exec(cookies)?.[1] ?? '[]'))
    if (!Array.isArray(list)) return []
    return list.flatMap((g: unknown) =>
      Array.isArray(g) && typeof g[0] === 'string' && /^[a-z0-9-]{1,64}$/.test(g[0]) && typeof g[1] === 'string' ? [{ id: g[0], name: g[1] }] : [],
    )
  } catch {
    return []
  }
}
/** Browsers keep a cookie for 400 days at most. A garden that is gone by then drops off the list when it's opened. */
export const writeMine = (gardens: { id: string; name: string }[]) =>
  `${MINE}=${encodeURIComponent(JSON.stringify(gardens.slice(0, 6).map((g) => [g.id, g.name])))}; Path=/; Max-Age=${gardens.length ? 400 * 86400 : 0}; Secure; SameSite=Lax`

export const LIMITS = { name: 24, from: 24, message: 280, eggs: 60, /** From one friend, in one garden. */ each: 5, minGap: 0.24, keepDays: 60 } as const

export type Egg = { id: string; from: string; message: string; style: EggStyle; spot: Spot; found: boolean }

/** For visitors only. They never open a garden as its owner. Eight letters and digits each, shown as XXXX-XXXX. */
export type Codes = { tree: string; access: string }

/** What GET /api/gardens/:id returns. `eggs` is present only for the owner, only once the hunt is open. */
export type GardenView = {
  id: string
  name: string
  look: Look
  holiday: Holiday
  /** Epoch ms of midnight on the holiday, in the owner's time zone. */
  opensAt: number
  open: boolean
  /** The owner has stopped new eggs. */
  closed: boolean
  /** Visitors need the codes. The link alone isn't enough. */
  locked: boolean
  count: number
  isOwner: boolean
  /** How many of the eggs this visitor hid. */
  mine?: number
  /** Sent only when the owner was recognised by cookie, so the page can save its lost copy again. */
  key?: string
  eggs?: Egg[]
}
