import type { Codes } from '../../shared/garden'
import type { Counts, NewGift, TownLook, TownView } from '../../shared/newyear'
import { call } from '../api'

/** Errors are ApiError from ../api. Codes worth handling: not_found, locked, open, not_open, closed, full, enough, too_late, bad_text, past, slow_down. */
export const townApi = {
  login: (key: string) => call<{ id: string; name: string }>('POST', '/owner/login', undefined, { key }, '/api/towns'),
  create: (town: { name: string; look: TownLook; tz: string }) => call<{ id: string; key: string }>('POST', '', undefined, town, '/api/towns'),
  view: (id: string, key?: string) => call<TownView>('GET', `/${id}`, key, undefined, '/api/towns'),
  /** The owner sends their key and may only bury capsules. */
  send: (id: string, gift: NewGift, key?: string) => call<{ ok: true; counts: Counts; left: TownView['left'] }>('POST', `/${id}/gifts`, key, { ...gift, showSender: true }, '/api/towns'),
  /** Only once the gift has opened. */
  removeGift: (id: string, giftId: string, key: string) => call<unknown>('DELETE', `/${id}/gifts/${giftId}`, key, undefined, '/api/towns'),
  change: (id: string, change: { name?: string; closed?: boolean; locked?: boolean; look?: TownLook }, key: string) => call<unknown>('PATCH', `/${id}`, key, change, '/api/towns'),
  codes: (id: string, key: string) => call<Codes>('GET', `/${id}/codes`, key, undefined, '/api/towns'),
  newCodes: (id: string, key: string) => call<Codes>('POST', `/${id}/codes`, key, {}, '/api/towns'),
  visit: (codes: Codes) => call<{ id: string }>('POST', '/visit-town', undefined, codes, '/api'),
  remove: (id: string, key: string) => call<unknown>('DELETE', `/${id}`, key, undefined, '/api/towns'),
}
