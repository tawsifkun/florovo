import type { Codes, EggStyle, GardenView, Holiday, Look, ReviewPage, Spot } from '../shared/garden'
import { lang, t } from './lang'

/** `message` is always a sentence that can be shown to the person as it is. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | undefined
  constructor(message: string, status = 0, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : t.broken

export async function call<T>(method: string, path: string, key?: string, body?: unknown, root = '/api/gardens'): Promise<T> {
  // The server explains what went wrong in this language.
  const headers: Record<string, string> = { 'Accept-Language': lang }
  if (key) headers.Authorization = `Bearer ${key}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 15_000)
  try {
    const response = await fetch(root + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: abort.signal,
    })
    const data: unknown = await response.json().catch(() => {
      if (abort.signal.aborted) throw new DOMException('', 'AbortError')
      return null
    })
    if (response.ok && data !== null) return data as T
    const { error, code } = (data ?? {}) as { error?: unknown; code?: unknown }
    throw new ApiError(
      typeof error === 'string' ? error : t.noAnswer,
      response.status,
      typeof code === 'string' ? code : undefined,
    )
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (abort.signal.aborted) throw new ApiError(t.slow, 0, 'slow')
    throw new ApiError(t.offline, 0, 'offline')
  } finally {
    clearTimeout(timer)
  }
}

export type NewGarden = { name: string; look: Look; tz: string; holiday: Holiday }
export type NewReview = { page: ReviewPage; rating: number; name: string; message: string }
export type NewEgg = { from: string; message: string; style: EggStyle; spot: Spot }

export const api = {
  create: (garden: NewGarden) => call<{ id: string; key: string }>('POST', '', undefined, garden),
  view: (id: string, key?: string) => call<GardenView>('GET', `/${id}`, key),
  hide: (id: string, egg: NewEgg) => call<{ ok: true; count: number }>('POST', `/${id}/eggs`, undefined, egg),
  found: (id: string, eggId: string, key: string) => call<unknown>('POST', `/${id}/eggs/${eggId}/found`, key),
  removeEgg: (id: string, eggId: string, key: string) => call<unknown>('DELETE', `/${id}/eggs/${eggId}`, key),
  change: (id: string, change: { closed?: boolean; locked?: boolean; look?: Look }, key: string) => call<unknown>('PATCH', `/${id}`, key, change),
  codes: (id: string, key: string) => call<Codes>('GET', `/${id}/codes`, key),
  newCodes: (id: string, key: string) => call<Codes>('POST', `/${id}/codes`, key, {}),
  visit: (codes: Codes) => call<{ id: string }>('POST', '/visit', undefined, codes, '/api'),
  review: (review: NewReview) => call<{ ok: true }>('POST', '/reviews', undefined, review, '/api'),
  remove: (id: string, key: string) => call<unknown>('DELETE', `/${id}`, key),
}
