import { whose } from '../../../shared/words.ts'

/** The English words of the New Year edition, and the pattern the other languages must fill in completely. */
const en = {
  /** On the wooden sign: `line` in large letters, `word` small, above it or below. */
  sign: (name: string) => ({ line: whose(name), word: 'town', wordFirst: false }),
}

export type TownWords = typeof en
export default en
