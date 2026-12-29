import type { Kit } from '../../../scene/world/kit'
import type { TownLook } from '../../../../shared/newyear'
import { bonfire } from './extras/bonfire'
import { carousel } from './extras/carousel'
import { market } from './extras/market'
import type { Alive } from './extras/parts'
import { rink } from './extras/rink'
import { train } from './extras/train'

const EXTRAS = { rink, train, market, carousel, bonfire }

/** The one special thing in the town. All but the train stand on the terrace at EXTRA. */
export function buildTownExtra(kit: Kit, extra: TownLook['extra']): Alive {
  if (extra === 'none') return { tick() {}, setMood() {} }
  if (extra === 'bonfire') kit.group.userData.action = 'fire'
  const made = EXTRAS[extra](kit)
  made.tick(0)
  return made
}
