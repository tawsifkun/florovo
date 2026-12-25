import type { ComponentChildren } from 'preact'
import { useId } from 'preact/hooks'
import { type CapsuleStyle, type FireworkStyle, type GiftStyle, type LanternStyle, PAPERS, type Spark, SPARKS, type TownLook } from '../../../shared/newyear'
import { GLAZES } from '../../ui/icons'
import { NIGHTS } from '../nights'

/** The garden's set: 20px box, 1.6 stroke, round ends. Always decorative, the text beside it says what it does. */
const Icon = ({ children }: { children: ComponentChildren }) => (
  <svg class="icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
    {children}
  </svg>
)
const line = (d: string) => () => (
  <Icon>
    <path d={d} />
  </Icon>
)
/** With `off`, crossed out. */
export const FireworkIcon = ({ off }: { off?: boolean }) => (
  <Icon>
    <path d={off ? 'M3 3l14 14M10 7.2V2.5M12.8 10h4.7M7.2 10H2.5M12 8l3.3-3.3M8 12l-3.3 3.3M10 12.8v4.7' : 'M10 7.2V2.5M12.8 10h4.7M7.2 10H2.5M12 8l3.3-3.3M8 8 4.7 4.7M12 12l3.3 3.3M8 12l-3.3 3.3M10 12.8v4.7'} />
  </Icon>
)
export const LanternIcon = line('M6 3.5h8l1.5 9.5-2 3.5h-7l-2-3.5ZM8 16.5 8.6 13h2.8l.6 3.5M10 11.2c-1-1.2-.7-2 0-3 .7 1 1 1.8 0 3Z')
export const CapsuleIcon = line('M3 7.5c0-1.6 3.1-2.8 7-2.8s7 1.2 7 2.8-3.1 2.8-7 2.8-7-1.2-7-2.8ZM3 7.5v5.2c0 1.6 3.1 2.8 7 2.8s7-1.2 7-2.8V7.5')
export const BellIcon = line('M10 2.8a4.7 4.7 0 0 1 4.7 4.7c0 3.6 1.8 5.5 1.8 5.5h-13s1.8-1.9 1.8-5.5A4.7 4.7 0 0 1 10 2.8ZM8.3 16.2a1.9 1.9 0 0 0 3.4 0')
export const HouseIcon = line('M3 9.5 10 3.5l7 6M5 8.2v8.3h10V8.2M8.5 16.5v-4.2h3v4.2')
export const PlayIcon = line('M6 3.8v12.4L16 10Z')
export const PauseIcon = line('M6.8 4v12M13.2 4v12')
export const NextIcon = line('M4 4.5v11l8.5-5.5ZM15.8 4.5v11')
export const AgainIcon = line('M3.8 10a6.2 6.2 0 1 0 1.9-4.5M3.5 3.2v3.6h3.6')

// ------------------------------------------------------------------ fireworks

/** A row of round sparks along any outline: a dashed line whose dashes are all round end. */
const Sparks = ({ d, size, gap, colour }: { d: string; size: number; gap: number; colour: string }) => (
  <path d={d} fill="none" stroke={colour} stroke-width={size} stroke-linecap="round" stroke-dasharray={`0 ${gap}`} />
)
const ring = (r: number) => `M0-${r}a${r} ${r} 0 1 1-.01 0`
const round = (n: number) => Math.round(n * 100) / 100
const rays = (n: number, from: number, to: number, turn = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((i + turn) / n) * Math.PI * 2
    return `M${round(Math.sin(a) * from)} ${round(-Math.cos(a) * from)}L${round(Math.sin(a) * to)} ${round(-Math.cos(a) * to)}`
  }).join('')
const HEART = 'M0 13.5C-6 9-15 3-15-5c0-5 3.5-8 7.5-8 3.5 0 6 2 7.5 5.2C1.5-11 4-13 7.5-13c4 0 7.5 3 7.5 8 0 8-9 14-15 18.5Z'
const STAR = 'M0-16 4.3-5.6 15.4-4.9 6.9 2.2 9.6 13 0 7.1-9.6 13-6.9 2.2-15.4-4.9-4.3-5.6Z'
const EGG = 'M0-16.5c7 0 12 11 12 19.5a12 13.5 0 0 1-24 0c0-8.5 5-19.5 12-19.5Z'
const PETAL = 'M0-4C-6.5-8-5.5-16.5 0-16.5S6.5-8 0-4Z'
const FALLS = [-15, -11, -6.5, -2, 2, 6.5, 11, 15]
const FRONDS = [-14, -9.5, -4.5, 4.5, 9.5, 14]
const ARM = 'M1.5-1.5C6-7 14-5 15 3.5'
const CRACKS = [[0, -13, 3], [10.5, -9, 2.4], [-9, -7.5, 2.8], [14, 1.5, 2.6], [3.5, -4, 2.2], [-14, 3, 2.4], [-4.5, 2.5, 3.2], [8, 6.5, 3], [-9, 11, 2.6], [1.5, 13, 2.4]] as const

/** A flat drawing of a firework at its widest, in the same shapes as the 3D ones. */
export function FireworkMark({ style, size = 40 }: { style: FireworkStyle; size?: number }) {
  const glow = useId()
  const main = SPARKS[style.main]
  const second = SPARKS[style.second]
  const { shape } = style
  return (
    <svg class="mark" viewBox="-20 -20 40 40" width={size} height={size} aria-hidden="true" focusable="false">
      <radialGradient id={glow}>
        <stop offset="0" stop-color={main} stop-opacity=".42" />
        <stop offset="1" stop-color={main} stop-opacity="0" />
      </radialGradient>
      <circle r="20" fill={`url(#${glow})`} />
      {shape === 'peony' && (
        <>
          <path d={rays(16, 5, 13.5)} stroke={main} stroke-width=".9" stroke-opacity=".5" />
          <Sparks d={ring(15.8)} size={2.9} gap={6.2} colour={main} />
          <Sparks d={ring(10.6)} size={2.7} gap={6.66} colour={main} />
          <Sparks d={ring(5.4)} size={2.6} gap={5.65} colour={second} />
          <circle r="1.7" fill={second} />
        </>
      )}
      {shape === 'willow' && (
        <g fill="none" stroke-linecap="round">
          {FALLS.map((x) => (
            <path key={x} d={`M0-9Q${x * 0.7} ${-18 + Math.abs(x) * 0.35} ${x} ${15 - Math.abs(x) * 0.55}`} stroke={main} stroke-width="1.5" />
          ))}
          {FALLS.map((x) => (
            <path key={x} d={`M${x} ${15 - Math.abs(x) * 0.55}v.01`} stroke={second} stroke-width="3" />
          ))}
        </g>
      )}
      {shape === 'palm' && (
        <g fill="none" stroke-linecap="round">
          <Sparks d="M0 0V18" size={1.8} gap={3.5} colour={second} />
          {FRONDS.map((x) => (
            <path key={x} d={`M0-3Q${x * 0.62} ${-17 + Math.abs(x) * 0.5} ${x} ${7 - Math.abs(x) * 0.45}`} stroke={main} stroke-width="2.7" />
          ))}
          <path d="M0-3V-15" stroke={main} stroke-width="2.7" />
          <circle cy="-3" r="2.3" fill={second} />
        </g>
      )}
      {shape === 'ring' && (
        <>
          <Sparks d={ring(15)} size={3.2} gap={5.24} colour={main} />
          <Sparks d={ring(4.6)} size={2.6} gap={4.82} colour={second} />
          <circle r="1.7" fill={second} />
        </>
      )}
      {shape === 'heart' && (
        <>
          <Sparks d={HEART} size={3} gap={4.35} colour={main} />
          <g transform="translate(0 -.5) scale(.48)">
            <Sparks d={HEART} size={5} gap={8.7} colour={second} />
          </g>
        </>
      )}
      {shape === 'star' && (
        <>
          <Sparks d={STAR} size={2.8} gap={3.76} colour={main} />
          <Sparks d={ring(3.8)} size={2.4} gap={4.78} colour={second} />
        </>
      )}
      {shape === 'bloom' && (
        <>
          {[0, 72, 144, 216, 288].map((turn) => (
            <g key={turn} transform={`rotate(${turn})`}>
              <Sparks d={PETAL} size={2.3} gap={3.3} colour={main} />
            </g>
          ))}
          <Sparks d={ring(2.2)} size={2.4} gap={2.77} colour={second} />
        </>
      )}
      {shape === 'spiral' &&
        [0, 60, 120, 180, 240, 300].map((turn, i) => (
          <g key={turn} transform={`rotate(${turn})`}>
            <Sparks d={ARM} size={2.5} gap={3.5} colour={i % 2 ? second : main} />
          </g>
        ))}
      {shape === 'crackle' &&
        CRACKS.map(([x, y, r], i) => (
          <path
            key={i}
            d={`M${x - r} ${y}h${r * 2}M${x} ${y - r}v${r * 2}M${x - r * 0.55} ${y - r * 0.55}l${r * 1.1} ${r * 1.1}M${x + r * 0.55} ${y - r * 0.55}l${-r * 1.1} ${r * 1.1}`}
            stroke={i % 3 === 1 ? second : main}
            stroke-width="1.1"
            stroke-linecap="round"
          />
        ))}
      {shape === 'egg' && (
        <>
          <Sparks d={EGG} size={2.9} gap={3.96} colour={main} />
          <Sparks d="m-8.5 3.5 4.25-5L0 3.5l4.25-5 4.25 5" size={2.5} gap={3.28} colour={second} />
        </>
      )}
    </svg>
  )
}

/** Seen on cream paper, so these are deeper than the colours of sparks. */
const RATED = [['#d98a1f', '#d98a1f'], ['#e2674d', '#e2674d'], ['#c9477a', '#e79a2b'], ['#5b63c9', '#e2674d'], ['#e2674d', '#f0a51c']] as const

/** One bright spark, for choosing colours. */
export function SparkMark({ colour }: { colour: Spark }) {
  const glow = useId()
  const hex = SPARKS[colour]
  return (
    <svg class="mark" viewBox="-20 -20 40 40" width="40" height="40" aria-hidden="true" focusable="false">
      <radialGradient id={glow}>
        <stop offset="0" stop-color={hex} stop-opacity=".6" />
        <stop offset="1" stop-color={hex} stop-opacity="0" />
      </radialGradient>
      <circle r="20" fill={`url(#${glow})`} />
      <path d={rays(8, 9.5, 15.5)} stroke={hex} stroke-width="2.6" stroke-linecap="round" />
      <path d={rays(8, 12, 12.01, 0.5)} stroke={hex} stroke-width="2" stroke-linecap="round" />
      <circle r="7.6" fill={hex} />
      <circle r="3.4" fill="#fffdf2" fill-opacity=".85" />
    </svg>
  )
}

/** For the 1 to 5 rating: one small spark, then more of it each time, up to a whole burst. */
export function ratingMark(at: number) {
  const [main, second] = RATED[at]!
  return (
    <svg class="mark" viewBox="-20 -20 40 40" width="34" height="34" aria-hidden="true" focusable="false">
      {at === 0 && <path d="M0-6V6M-6 0H6" stroke={main} stroke-width="3" stroke-linecap="round" />}
      {at === 1 && <path d={rays(8, 3.5, 9)} stroke={main} stroke-width="2.8" stroke-linecap="round" />}
      {at > 1 && <path d={rays(6 + at * 2, 3, 6 + at * 2.4)} stroke={main} stroke-width="2.2" stroke-linecap="round" />}
      {at > 1 && <Sparks d={ring(9 + at * 2)} size={3.4} gap={((9 + at * 2) * Math.PI * 2) / (6 + at * 2)} colour={second} />}
      {at > 3 && <Sparks d={ring(11.5)} size={2.4} gap={(11.5 * Math.PI * 2) / 14} colour={main} />}
      {at > 1 && <circle r="2.2" fill={second} />}
    </svg>
  )
}

// ------------------------------------------------------------------ lanterns

const BODY: Record<LanternStyle['form'], string> = {
  sky: 'M8 9.5C8 4 13.5 2 20 2s12 2 12 7.5L28.5 40c-3 1.6-14 1.6-17 0Z',
  globe: 'M20 7c10 0 16 7.5 16 16.5S30 40 20 40 4 32.5 4 23.5 10 7 20 7Z',
  star: 'M20 3c1.4 0 2 .8 2.6 2.1l3.7 8 8.8 1.1c2.8.4 3.7 2.3 1.7 4.2L30.3 24.6l1.7 8.8c.5 2.8-1 3.9-3.4 2.6L20 31.8 11.4 36c-2.4 1.3-3.9.2-3.4-2.6l1.7-8.8-6.5-6.2c-2-1.9-1.1-3.8 1.7-4.2l8.8-1.1 3.7-8C18 3.8 18.6 3 20 3Z',
  house: 'M20 3c.8 0 1.4.3 2 .9l13 12.3c1.7 1.7.8 3.3-1 3.3h-1.5V38c0 1.3-.7 2-2 2h-21c-1.3 0-2-.7-2-2V19.5H6c-1.8 0-2.7-1.6-1-3.3L18 3.9c.6-.6 1.2-.9 2-.9Z',
}
const FLAKE = 'M0-4.5v9M-3.9-2.25l7.8 4.5M3.9-2.25l-7.8 4.5'
const LOVE = 'M0 4C-6-.4-4-4.7-1.5-3.9-.6-3.6-.2-3 0-2.4.2-3 .6-3.6 1.5-3.9 4-4.7 6-.4 0 4Z'

/** A paper lantern with its light on. */
export function LanternMark({ style, size = 40 }: { style: LanternStyle; size?: number }) {
  const id = useId()
  const { form, pattern } = style
  const paper = PAPERS[style.paper]
  const at = form === 'sky' ? [[14, 12], [26, 15], [19, 24], [27, 31], [14.5, 34]] : [[20, 13], [12, 22], [28, 22], [15.5, 32], [25, 32]]
  return (
    <svg class="mark" viewBox="0 0 40 46" width={size} height={size * 1.15} aria-hidden="true" focusable="false">
      <radialGradient id={`${id}-light`} cx=".5" cy={form === 'sky' ? '.86' : '.55'} r=".75">
        <stop offset="0" stop-color="#fffbe6" />
        <stop offset=".42" stop-color={paper} />
        <stop offset="1" stop-color={`color-mix(in oklab, ${paper} 76%, #7a3416)`} />
      </radialGradient>
      <clipPath id={`${id}-body`}>
        <path d={BODY[form]} />
      </clipPath>
      {form === 'globe' && <path d="M14 5h12v3H14ZM14 39h12v3H14ZM20 42v3.5" fill="#7a4a2c" stroke="#7a4a2c" stroke-width="1" stroke-linejoin="round" />}
      <path d={BODY[form]} fill={`url(#${id}-light)`} />
      <g clip-path={`url(#${id}-body)`} fill="#8a3a1c" stroke="none" opacity=".62">
        {pattern === 'waves' && (
          <path d="M-2 14q3.5-4 7 0t7 0 7 0 7 0 7 0 7 0M-2 23q3.5-4 7 0t7 0 7 0 7 0 7 0 7 0M-2 32q3.5-4 7 0t7 0 7 0 7 0 7 0 7 0" fill="none" stroke="#8a3a1c" stroke-width="2" />
        )}
        {pattern === 'flakes' && at.map(([x, y]) => <path key={x} d={FLAKE} transform={`translate(${x} ${y})`} fill="none" stroke="#8a3a1c" stroke-width="1.5" stroke-linecap="round" />)}
        {pattern === 'hearts' && at.map(([x, y]) => <path key={x} d={LOVE} transform={`translate(${x} ${y})`} />)}
        {pattern === 'petals' &&
          at.map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              {[0, 72, 144, 216, 288].map((turn) => (
                <circle key={turn} cy="-2.6" r="1.9" transform={`rotate(${turn})`} />
              ))}
            </g>
          ))}
      </g>
      {form === 'sky' && <path d="M11.5 40c3 1.6 14 1.6 17 0" fill="none" stroke="#7a4a2c" stroke-width="1.8" stroke-linecap="round" />}
    </svg>
  )
}

// ------------------------------------------------------------------ capsules

/** The four things a prediction can be buried in. */
export function CapsuleMark({ style, size = 40 }: { style: CapsuleStyle; size?: number }) {
  const box = style.case
  return (
    <svg class="mark" viewBox="0 0 44 40" width={size} height={(size * 40) / 44} aria-hidden="true" focusable="false">
      {box === 'tin' && (
        <>
          <path d="M5 14v16c0 4 7.6 7 17 7s17-3 17-7V14Z" fill="#c9553f" />
          <path d="M5 21c0 4 7.6 7 17 7s17-3 17-7v4.5c0 4-7.6 7-17 7s-17-3-17-7Z" fill="#f6ead0" />
          <path d="M4 10v4.5c0 4.2 8 7.5 18 7.5s18-3.3 18-7.5V10Z" fill="#a94331" />
          <ellipse cx="22" cy="10" rx="18" ry="7.5" fill="#e27a5f" />
          <path d="M22 5.8v8.4M14.5 8l15 4M29.5 8l-15 4" stroke="#f6ead0" stroke-width="1.5" stroke-linecap="round" />
        </>
      )}
      {box === 'jar' && (
        <>
          <path d="M14 9h16c0 4 6 4.5 6 11v13c0 2.5-1.5 4-4 4H12c-2.5 0-4-1.5-4-4V20c0-6.5 6-7 6-11Z" fill="#a9cfe6" />
          <path d="M15 19h14l-1.5 15h-11Z" fill="#fff6df" />
          <path d="M18 24h8M18 28h6" stroke="#9a7a5c" stroke-width="1.5" stroke-linecap="round" />
          <path d="M12 20c0-3 2.5-4.5 4-6" fill="none" stroke="#f2fbff" stroke-width="2" stroke-linecap="round" />
          <path d="M14 3.5c0-1 .7-1.5 1.7-1.5h12.6c1 0 1.7.5 1.7 1.5V10H14Z" fill="#c99566" />
        </>
      )}
      {box === 'chest' && (
        <>
          <path d="M5 18h34v15c0 2-1 3-3 3H8c-2 0-3-1-3-3Z" fill="#9b6238" />
          <path d="M5 18C5 9 10 4 17 4h10c7 0 12 5 12 14Z" fill="#b97a48" />
          <path d="M11 6.5V36M33 6.5V36M4 18h36" stroke="#e8b95c" stroke-width="2.6" />
          <path d="M18.5 15h7v7.5c0 1.5-1.5 2.5-3.5 2.5s-3.5-1-3.5-2.5Z" fill="#f3cf78" />
          <path d="M22 18.5v2.5" stroke="#7a4a2c" stroke-width="1.8" stroke-linecap="round" />
        </>
      )}
      {box === 'egg' && (
        <>
          <path d="M22 1.5c8 0 14.5 12 14.5 21.5a14.5 15.5 0 0 1-29 0C7.5 13.5 14 1.5 22 1.5Z" fill="#6fb7a6" />
          <path d="M7.6 21.5c4.5 3 24.3 3 28.8 0l.1 4.5c-4.5 3.5-24.5 3.5-29 0Z" fill="#f3cf78" />
          <path d="m12 14 3.3-4 3.3 4 3.4-4 3.4 4 3.3-4 3.3 4" fill="none" stroke="#fff6df" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="22" cy="26" r="2.6" fill="#c9553f" />
        </>
      )}
    </svg>
  )
}

/** Whatever was sent, small, beside its sender's name. */
export const GiftMark = ({ gift, size }: { gift: GiftStyle; size?: number }) =>
  gift.kind === 'firework' ? (
    <FireworkMark style={gift.style} size={size} />
  ) : gift.kind === 'lantern' ? (
    <LanternMark style={gift.style} size={size && size * 0.82} />
  ) : (
    <CapsuleMark style={gift.style} size={size} />
  )

// ------------------------------------------------------------------ the bowl

const BOWL = 'M2 3h48c-1 14-10 24-18 26H20C12 27 3 17 2 3Z'
const DOTS = [[10, 11], [26, 9.5], [42, 11], [18.5, 19.5], [33.5, 19.5]] as const
const SMALL_STAR = 'M0-4.2 1.2-1.3 4.2-1.1 1.9.8 2.6 3.7 0 2.1-2.6 3.7-1.9.8-4.2-1.1-1.2-1.3Z'

/** A little bowl in the chosen glaze, showing one painted decoration. */
export function BowlMark({ bowl, paint }: { bowl: TownLook['bowl']; paint: TownLook['paint'] }) {
  const clip = useId()
  const tone = GLAZES[bowl]
  return (
    <svg class="bowl" viewBox="0 0 52 32" width="52" height="32" aria-hidden="true" focusable="false">
      <clipPath id={clip}>
        <path d={BOWL} />
      </clipPath>
      <g clip-path={`url(#${clip})`} fill={tone.paint}>
        <path d="M0 0h52v32H0z" fill={tone.glaze} />
        {paint === 'bands' && <path d="M0 8h52v2H0zM0 12.5h52v4H0zM0 19h52v2H0z" />}
        {paint === 'checks' && (
          <path d={[0, 1].map((row) => [0, 1, 2, 3, 4].map((i) => `M${i * 11 + row * 5.5} ${8 + row * 5.5}h5.5v5.5h-5.5z`).join('')).join('')} />
        )}
        {paint === 'scallops' && <path d="M0 3h52v6a5.2 5.2 0 0 1-10.4 0 5.2 5.2 0 0 1-10.4 0 5.2 5.2 0 0 1-10.4 0 5.2 5.2 0 0 1-10.4 0A5.2 5.2 0 0 1 0 9z" />}
        {paint === 'flakes' && DOTS.map(([x, y]) => <path key={x} d={FLAKE} transform={`translate(${x} ${y}) scale(.95)`} fill="none" stroke={tone.paint} stroke-width="1.4" stroke-linecap="round" />)}
        {paint === 'stars' && DOTS.map(([x, y]) => <path key={x} d={SMALL_STAR} transform={`translate(${x} ${y})`} />)}
      </g>
      <path d={BOWL} fill="none" stroke="#0a1330" stroke-opacity=".45" />
    </svg>
  )
}

/** A round window onto each of the five nights. */
export function SkyMark({ sky }: { sky: TownLook['sky'] }) {
  const { top, bottom } = NIGHTS[sky]
  return (
    <span class="swatch" style={{ background: `linear-gradient(${top}, ${bottom})` }}>
      <svg viewBox="0 0 40 40" width="100%" height="100%" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round">
        {sky === 'clear' && <path d="M12 11v.01M27 9v.01M20 18v.01M31 20v.01M9 23v.01M24 28v.01" stroke="#fff3dc" stroke-width="2.6" />}
        {sky === 'moon' && <path d="M25 9.5a11 11 0 1 0 6.5 15A9.5 9.5 0 0 1 25 9.5Z" fill="#fff0cf" />}
        {sky === 'aurora' && (
          <>
            <path d="M6 24C12 12 17 26 23 16s8-5 11-8" stroke="#5fe3b4" stroke-width="5" stroke-opacity=".8" />
            <path d="M9 30c6-9 11 2 16-6s6-4 9-7" stroke="#8fa8ff" stroke-width="3" stroke-opacity=".7" />
          </>
        )}
        {sky === 'snowfall' && <path d="M11 12v.01M21 8v.01M30 14v.01M16 20v.01M26 22v.01M10 28v.01M20 31v.01M31 29v.01" stroke="#fff" stroke-width="3.4" />}
        {sky === 'ember' && <path d="M12 30v.01M18 25v.01M25 29v.01M29 21v.01M15 17v.01M23 13v.01" stroke="#ff9d57" stroke-width="2.8" />}
      </svg>
    </span>
  )
}

// ------------------------------------------------------------------ the town's own mark

/** A snowy house with a firework going off behind it. The same drawing as public/newyear-icon.svg. */
export const TownMark = ({ size = 28 }: { size?: number }) => (
  <svg class="town-mark" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false">
    <path fill="#f6b91a" d="M21 24.9 7.7 27.8a3.2 3.2 0 1 1 .1-6.2ZM21.4 23.5 5.6 18.6a3.8 3.8 0 1 1 3.7-6.4ZM22.5 22.4 13.9 13.7a3.2 3.2 0 1 1 5.4-3.1ZM24 22 20.3 5a3.8 3.8 0 1 1 7.4 0ZM25.5 22.4 29 10.9a3.1 3.1 0 1 1 5.1 3.1ZM26.6 23.5 38.9 12.1a3.8 3.8 0 1 1 3.7 6.4ZM27 24.9l13.6-3.3a3.2 3.2 0 1 1 .1 6.2ZM10.5 2.9a2.1 2.1 0 1 1-.01 0ZM37.5 2.4a2.1 2.1 0 1 1-.01 0Z" />
    <path fill="#4468a6" d="M12.5 30h23l.6 15.5c.1 1.5-.9 2.5-2.4 2.5H14.2c-1.5 0-2.4-1-2.3-2.5Z" />
    <path fill="#cfdcf2" d="M23.7 13.5c1.5 0 2.7.8 3.7 1.9l12.2 13c2.6 2.9 1 6.5-2.6 6.5-3.1 0-3.5-1.9-6.2-1.9-3 0-3.2 3-6.5 3-3.3 0-3.4-2.4-6.2-2.4-2.7 0-3.2 1.7-6.5 1.7-3.6 0-5.3-3.7-2.7-6.7L20 15.5c1-1.2 2.2-2 3.7-2Z" />
    <path fill="#f6b91a" d="M21 48v-6a3 3 0 0 1 6 0v6Z" />
  </svg>
)
