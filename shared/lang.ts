/** The languages the site speaks. No DOM or Worker APIs in here. */

export const LANGS = { en: 'English', es: 'Español', pt: 'Português' } as const
export type Lang = keyof typeof LANGS

export const isLang = (value: unknown): value is Lang => typeof value === 'string' && Object.hasOwn(LANGS, value)

/** The first language on someone's list that the site speaks, or English. "es-MX" counts as Spanish. */
export function pickLang(wanted: readonly string[]): Lang {
  for (const tag of wanted) {
    const base = tag.trim().toLowerCase().split(/[-;]/)[0]
    if (isLang(base)) return base
  }
  return 'en'
}

/** "28 de marzo", "March 28" */
export const monthDay = (lang: Lang, time: number, timeZone?: string) =>
  new Date(time).toLocaleDateString({ en: 'en-US', es: 'es-419', pt: 'pt-BR' }[lang], { month: 'long', day: 'numeric', timeZone })
