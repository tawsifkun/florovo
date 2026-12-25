/** The few words that both the browser and the Worker say. The rest are in src/words and worker/words.ts. */

import { type Holiday, SITE } from './garden.ts'
import type { Lang } from './lang.ts'

type Common = {
  /** What the front page is called in search results and link previews. */
  headline: string
  gardenOf: (name: string) => string
  hideIn: (name: string) => string
  holidays: Record<Holiday, string>
  /** Why a piece of typed text can't be used. */
  refused: { link: string; unkind: string }
}

/** "Raisa’s", "James’" */
export const whose = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`)

export const COMMON: Record<Lang, Common> = {
  en: {
    headline: `${SITE}: hide eggs in a friend’s garden`,
    gardenOf: (name) => `${whose(name)} garden`,
    hideIn: (name) => `Hide an egg in ${whose(name)} garden`,
    holidays: { easter: 'Easter, March 28', orthodox: 'Orthodox Easter, May 2' },
    refused: { link: 'Links can’t go in the garden. Take it out and try again.', unkind: 'That could really hurt someone. Try kinder words.' },
  },
  es: {
    headline: `${SITE}: esconde huevitos en el jardín de alguien`,
    gardenOf: (name) => `Jardín de ${name}`,
    hideIn: (name) => `Esconde un huevito en el jardín de ${name}`,
    holidays: { easter: 'Pascua, 28 de marzo', orthodox: 'Pascua ortodoxa, 2 de mayo' },
    refused: { link: 'En el jardín no se pueden poner enlaces. Quítalo e inténtalo de nuevo.', unkind: 'Eso podría herir de verdad a alguien. Prueba con palabras más amables.' },
  },
  pt: {
    headline: `${SITE}: esconda ovos no jardim de alguém`,
    gardenOf: (name) => `Jardim de ${name}`,
    hideIn: (name) => `Esconda um ovo no jardim de ${name}`,
    holidays: { easter: 'Páscoa, 28 de março', orthodox: 'Páscoa ortodoxa, 2 de maio' },
    refused: { link: 'Não dá para colocar links no jardim. Tire o link e tente de novo.', unkind: 'Isso pode magoar alguém de verdade. Tente palavras mais gentis.' },
  },
}
