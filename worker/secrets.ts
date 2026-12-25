/** No vowels, so ids never spell anything, and no 0/o or 1/l/i, so they can be read aloud. */
const ALPHABET = 'bcdfghjkmnpqrstvwxyz23456789'

export function randomId(length = 8): string {
  // Bytes past the last whole multiple are thrown away so every letter is equally likely.
  const limit = 256 - (256 % ALPHABET.length)
  let id = ''
  while (id.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < limit && id.length < length) id += ALPHABET[byte % ALPHABET.length]
    }
  }
  return id
}

/** "Maya" becomes maya-x7k2q. A name with no Latin letters gets a plain random id. */
export function gardenId(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 16)
    .replace(/^-+|-+$/g, '')
  return slug ? `${slug}-${randomId(5)}` : randomId()
}

/** 256 random bits, base64url. */
export function randomKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

/** Eight letters that only someone with the key could work out. */
export async function codeOf(key: string, purpose: string): Promise<string> {
  const encode = new TextEncoder()
  const secret = await crypto.subtle.importKey('raw', encode.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', secret, encode.encode(purpose)))
  const limit = 256 - (256 % ALPHABET.length)
  return Array.from(bytes.filter((byte) => byte < limit).slice(0, 8), (byte) => ALPHABET[byte % ALPHABET.length]).join('')
}

/** SHA-256 as hex. */
export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function sameHash(a: string, b: string): boolean {
  const encode = new TextEncoder()
  return a.length === b.length && crypto.subtle.timingSafeEqual(encode.encode(a), encode.encode(b))
}
