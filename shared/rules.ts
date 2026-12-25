/** Checks shared by the browser and the Worker. Pure functions: nothing here touches the DOM, the network or D1. */

import { EGG_COLOURS, EGG_PATTERNS, HOLIDAYS, LOOKS } from './garden.ts'
import type { EggColour, EggStyle, Holiday, Look, LookKey, Spot } from './garden.ts'

const MINUTE = 60_000

export function isHoliday(value: unknown): value is Holiday {
  return typeof value === 'string' && Object.hasOwn(HOLIDAYS, value)
}

/**
 * Epoch ms at which the holiday begins in an IANA time zone. Throws a RangeError if the zone isn't one.
 *
 * This looks for the first minute that carries the holiday's date instead of computing "00:00 minus the offset",
 * because clocks change on Easter 2027 in Europe and in a few places (Beirut, the Azores) 00:00 never happens.
 */
export const opensAt = (holiday: Holiday, timeZone: string): number => startOfDay(HOLIDAYS[holiday].date, timeZone)

/** Epoch ms at which a "YYYY-MM-DD" date begins in an IANA time zone. Throws a RangeError if the zone isn't one. */
export function startOfDay(date: string, timeZone: string): number {
  if (typeof timeZone !== 'string' || !/^[A-Za-z]/.test(timeZone)) throw new RangeError('Unknown time zone')
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone, calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: '2-digit', day: '2-digit',
  })
  const localDate = (time: number) => {
    const parts = Object.fromEntries(format.formatToParts(time).map((part) => [part.type, part.value]))
    return `${parts.year}-${parts.month}-${parts.day}`
  }
  const utcMidnight = Date.parse(`${date}T00:00:00Z`)
  let before = -16 * 60
  let after = 16 * 60
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2)
    if (localDate(utcMidnight + middle * MINUTE) >= date) after = middle
    else before = middle
  }
  return utcMidnight + after * MINUTE
}

export function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

export function parseLook(value: unknown): Look | null {
  const given = record(value)
  if (!given) return null
  const look: Partial<Record<LookKey, string>> = {}
  for (const key of Object.keys(LOOKS) as LookKey[]) {
    const choice = (LOOKS[key] as readonly string[]).find((option) => option === given[key])
    if (!choice) return null
    look[key] = choice
  }
  return look as Look
}

export function parseStyle(value: unknown): EggStyle | null {
  const given = record(value)
  if (!given) return null
  const pattern = EGG_PATTERNS.find((option) => option === given.pattern)
  const colour = (name: unknown): name is EggColour => typeof name === 'string' && Object.hasOwn(EGG_COLOURS, name)
  if (!pattern || !colour(given.base) || !colour(given.mark)) return null
  return { pattern, base: given.base, mark: given.mark }
}

export function parseSpot(value: unknown): Spot | null {
  const given = record(value)
  if (!given) return null
  const { x, y, z } = given
  if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') return null
  if (![x, y, z].every(Number.isFinite)) return null
  if (Math.hypot(x, z) > 3.1 || y < -0.3 || y > 4.5) return null
  // "+ 0" turns -0 into 0.
  const round = (n: number) => Math.round(n * 1000) / 1000 + 0
  return { x: round(x), y: round(y), z: round(z) }
}

/**
 * Things that are invisible or reorder the text around them: controls, lone surrogates, zero-width spaces, bidi
 * marks and overrides, blank "letters". The joiners U+200C and U+200D stay, since emoji, Bangla and Persian need them.
 */
const INVISIBLE =
  /[\p{Cc}\p{Cs}\u00AD\u061C\u115F\u1160\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u2800\u3164\uFEFF\uFFA0\uFFF9-\uFFFB]/gu

/** Tidies text a person typed. Anything that isn't a string comes back empty. Line breaks survive only if asked for. */
export function cleanText(value: unknown, max: number, keepLines = false): string {
  if (typeof value !== 'string') return ''
  const text = value
    .normalize('NFC')
    .replace(/\r\n?|[\u2028\u2029]/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[\t\v\f]/g, ' ').replace(INVISIBLE, '').replace(/\s+/gu, ' ').trim())
    // A line of nothing but joiners looks empty, so it is.
    .filter((line) => /[^\s\u200C\u200D]/u.test(line))
    .join(keepLines ? '\n' : ' ')
  return Array.from(text).slice(0, max).join('').replace(/[\s\u200D]+$/u, '')
}

/**
 * What we refuse to pass on. Edit freely: each entry is a regular expression matched against whole words, in lower
 * case, with accents and apostrophes removed ("I'll" is "ill") and all spacing reduced to single spaces.
 * Keep it short. Ordinary notes must get through, so leave out anything with an everyday meaning.
 */
const REFUSED = [
  // Self-harm taunts
  'kys',
  'k y s',
  'kill (?:yourself|urself|yourselves)',
  'hang (?:yourself|urself)(?! an? )',
  '(?:end your (?:own )?|take your own )life',
  '(?:go (?:and )?|please )die',
  '(?:hope|wish) (?:you|u) (?:die|died|get cancer)',
  '(?:you|u) (?:should|deserve to) die',
  'drink bleach',
  // Threats
  '(?:i will|ill|im going to|im gonna|i am going to|ima) (?:(?:kill|murder|stab|strangle|rape) (?:you|u|ya)|shoot (?:you|u|ya)(?! an? | some ))',
  // Slurs
  'n[i1]gg(?:er|a|ah)s?',
  'f[a4]gg?[o0]ts?',
  'kikes?',
  'spics?(?! and span| n span)',
  'chinks?(?! in | of )',
  'gooks?',
  'pakis?',
  'wetbacks?',
  '(?:rag|towel)heads?',
  'trann(?:y|ies)',
  'retard(?:s|ed)?',
  // Spanish
  '(?:matate|suicidate)(?! de)',
  '(?:ojala|espero que) te mueras',
  'te voy a (?:matar|violar|apunalar)(?! de)',
  'maricon(?:es)?',
  'sudacas?',
  // Portuguese
  '(?:vai se matar|suicide se)(?! de)',
  '(?:tomara|espero) que (?:voce|vc|tu) morra',
  'vou te (?:matar|estuprar|esfaquear)(?! de)',
  'viados?',
]
const REFUSED_WORDS = new RegExp(`(?<![\\p{L}\\p{N}])(?:${REFUSED.join('|')})(?![\\p{L}\\p{N}])`, 'u')

const LINKS = [
  /\b[a-z][a-z0-9+.-]*:\/\//,
  /\b(?:mailto|javascript|tel):\S/,
  /\bwww\.\S/,
  // Endings that aren't English words, so "so happy.see you soon" is left alone.
  /[\p{L}\p{N}-]\.(?:com|net|org|io|co|biz|xyz|ly|gg|tv|ru|cn)(?![\p{L}\p{N}])/u,
  // Endings that are words, or too short to be sure of, count only with a path after them.
  /[\p{L}\p{N}-]\.(?:me|be|to|us|uk|bd|app|dev|shop|site|online|link|live|store|top|club|page|info)\/\S/u,
]

/** A code as someone might type it: any case, with or without its dash. */
export const tidyCode = (value: unknown) => (typeof value === 'string' ? value.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) : '')
/** "TREE-CODE" style, easy to read aloud. */
export const showCode = (code: string) => code.toUpperCase().replace(/^(.{4})(?=.)/, '$1-')

/** Why a piece of text can't be used, or null if it's fine. The sentences to show are in shared/words.ts. */
export function textProblem(text: string): 'link' | 'unkind' | null {
  const plain = text.normalize('NFKC').replaceAll('。', '.').toLowerCase()
  if (LINKS.some((link) => link.test(plain))) return 'link'
  const words = plain
    .normalize('NFD')
    .replace(/[\u0300-\u036F\u200C\u200D'’‘]/g, '')
    .replace(/[\s.,!?*_-]+/gu, ' ')
  if (REFUSED_WORDS.test(` ${words} `)) return 'unkind'
  return null
}
