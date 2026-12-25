import type { ComponentChildren } from 'preact'
import { useId } from 'preact/hooks'
import { EGG_COLOURS, type EggStyle, type Look } from '../../shared/garden'

/** One set: 20px box, 1.6 stroke, round ends. Always decorative, the text beside it says what it does. */
const Icon = ({ children }: { children: ComponentChildren }) => (
  <svg class="icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
    {children}
  </svg>
)

export const ShareIcon = () => (
  <Icon>
    <path d="M10 12.5V3M6.5 6 10 2.5 13.5 6M5.5 9.5H4v8h12v-8h-1.5" />
  </Icon>
)
export const CopyIcon = () => (
  <Icon>
    <path d="M7.5 7.5h9v9h-9zM12.5 7.5v-4h-9v9h4" />
  </Icon>
)
export const CheckIcon = () => (
  <Icon>
    <path d="m4 10.5 4 4 8-9" />
  </Icon>
)
export const BackIcon = () => (
  <Icon>
    <path d="M16.5 10h-13M8.5 5l-5 5 5 5" />
  </Icon>
)
export const CloseIcon = () => (
  <Icon>
    <path d="m5 5 10 10M15 5 5 15" />
  </Icon>
)
export const ShuffleIcon = () => (
  <Icon>
    <path d="M2.5 6H5c4.5 0 5.5 8 10 8h2M2.5 14H5c1.6 0 2.7-1 3.6-2.3M11.4 8.3C12.3 7 13.4 6 15 6h2M14.5 3.5 17 6l-2.5 2.5M14.5 11.5 17 14l-2.5 2.5" />
  </Icon>
)
export const SoundIcon = ({ on }: { on: boolean }) => (
  <Icon>
    <path d={`M3 7.8v4.4h2.8L10 15.8V4.2L5.8 7.8Z${on ? 'M12.8 7.4a3.7 3.7 0 0 1 0 5.2M15.2 5a7 7 0 0 1 0 10' : 'M13 8l4 4M17 8l-4 4'}`} />
  </Icon>
)
export const SendIcon = () => (
  <Icon>
    <path d="M17.2 2.8 2.5 8.4l6 3.1 3 6ZM17.2 2.8l-8.7 8.7" />
  </Icon>
)
export const BrushIcon = () => (
  <Icon>
    <path d="M17 3c-3.6 1.4-6.6 4-8.7 7.2l1.5 1.5C13 9.6 15.6 6.6 17 3ZM7.8 11.2c-1.9-.3-3.3 1-3.5 2.9-.1 1.2-.7 2-1.8 2.5 2.8 1 6.6.2 6.8-3.2a2 2 0 0 0-1.5-2.2Z" />
  </Icon>
)
export const KeyIcon = () => (
  <Icon>
    <path d="M10 10a3.6 3.6 0 1 0-7.2 0 3.6 3.6 0 0 0 7.2 0ZM10 10h7.5v3.2M14 10v2.6" />
  </Icon>
)
export const OptionsIcon = () => (
  <Icon>
    <path d="M2.5 6h6M12.5 6h5M2.5 14h3M9.5 14h8M10.5 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM7.5 12a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" />
  </Icon>
)
export const HeartIcon = () => (
  <Icon>
    <path d="M10 16.8C5.5 13.7 2.7 11 2.7 7.6a3.8 3.8 0 0 1 7.3-1.5 3.8 3.8 0 0 1 7.3 1.5c0 3.4-2.8 6.1-7.3 9.2Z" />
  </Icon>
)
export const ReviewIcon = () => (
  <Icon>
    <path d="M3 3.5h14v10H9.5L5.5 17v-3.5H3ZM6.5 7h7M6.5 10h4.5" />
  </Icon>
)
export const PlusIcon = () => (
  <Icon>
    <path d="M10 4v12M4 10h12" />
  </Icon>
)
export const SearchIcon = () => (
  <Icon>
    <path d="M8.7 3a5.7 5.7 0 1 0 0 11.4A5.7 5.7 0 0 0 8.7 3ZM12.9 12.9 17 17" />
  </Icon>
)
export const HintIcon = () => (
  <Icon>
    <path d="M7.5 13.5c0-1.7-2.3-2.7-2.3-5.7a4.8 4.8 0 0 1 9.6 0c0 3-2.3 4-2.3 5.7ZM8 16.8h4" />
  </Icon>
)
export const NoteIcon = () => (
  <Icon>
    <path d="M4 3h12v9.5L11.5 17H4ZM16 12.5h-4.5V17M7 7h6M7 10h3.5" />
  </Icon>
)
export const PinIcon = () => (
  <Icon>
    <path d="M10 17.5c3.7-3.7 5.5-6.6 5.5-9.2a5.5 5.5 0 0 0-11 0c0 2.6 1.8 5.5 5.5 9.2ZM10 6.3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" />
  </Icon>
)
export const EggIcon = ({ off }: { off?: boolean }) => (
  <Icon>
    <path d={`M10 2.5c3.2 0 5.5 5 5.5 8.7a5.5 5.5 0 0 1-11 0C4.5 7.5 6.8 2.5 10 2.5Z${off ? 'M3 3l14 14' : 'M10 8.5v5M7.5 11h5'}`} />
  </Icon>
)
export const LockIcon = ({ open }: { open?: boolean }) => (
  <Icon>
    <path d={`M4.5 9h11v8h-11ZM10 12v2${open ? 'M7 9V6a3 3 0 0 1 5.8-1' : 'M7 9V6a3 3 0 0 1 6 0v3'}`} />
  </Icon>
)
export const RenewIcon = () => (
  <Icon>
    <path d="M16.5 8.5A6.8 6.8 0 0 0 4 7M3.5 11.5A6.8 6.8 0 0 0 16 13M4 3v4h4M16 17v-4h-4" />
  </Icon>
)
export const BinIcon = () => (
  <Icon>
    <path d="M3.5 5.5h13M7.5 5.5v-2h5v2M5 5.5l.8 11.5h8.4L15 5.5M8.3 8.8v5M11.7 8.8v5" />
  </Icon>
)
export const AlertIcon = () => (
  <Icon>
    <path d="M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM10 6.3v4.5M10 13.6v.1" />
  </Icon>
)

const EGG = 'M20 2c9.5 0 17 16.5 17 29a17 19 0 0 1-34 0C3 18.5 10.5 2 20 2Z'
const SPECKS = [
  [14, 11, 1.4], [23, 9, 1], [27, 16, 1.9], [18, 18, 1], [10, 21, 1.6], [32, 24, 1.2], [22, 25, 2.1], [13, 29, 1.1],
  [7, 33, 1.8], [28, 32, 1.3], [19, 35, 1.5], [34, 35, 1.5], [12, 40, 1.9], [25, 41, 1.9], [31, 43, 1], [18, 46, 1.2],
] as const

const CHECKS = Array.from({ length: 8 }, (_, row) => [0, 1, 2].map((i) => `M${i * 13.4 + (row % 2) * 6.7} ${row * 6.7}h6.7v6.7h-6.7z`).join('')).join('')
const STAR = 'M0-5.2 1.5-1.6 5.2-1.4 2.3 1 3.2 4.6 0 2.6-3.2 4.6-2.3 1-5.2-1.4-1.5-1.6Z'
const HEART = 'M0 4.4C-7-.5-4.5-5.2-1.6-4.3-.7-4-.2-3.3 0-2.7.2-3.3.7-4 1.6-4.3 4.5-5.2 7-.5 0 4.4Z'
const SCATTER = [[20, 9], [9, 20], [31, 20], [20, 28], [8, 36], [32, 36], [20, 45]] as const

/** A flat drawing of an egg, matching the patterns painted on the 3D ones. */
export function EggMark({ style, size = 40 }: { style: EggStyle; size?: number }) {
  const clip = useId()
  const base = EGG_COLOURS[style.base]
  const mark = EGG_COLOURS[style.mark]
  return (
    <svg class="egg" viewBox="0 0 40 52" width={size} height={size * 1.3} aria-hidden="true" focusable="false">
      <clipPath id={clip}>
        <path d={EGG} />
      </clipPath>
      <g clip-path={`url(#${clip})`} fill={mark}>
        <path d="M0 0h40v52H0z" fill={base} />
        {style.pattern === 'speckle' && SPECKS.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}
        {style.pattern === 'bands' && <path d="M0 11h40v2.5H0zM0 18h40v6H0zM0 28h40v2H0zM0 34h40v6H0zM0 44h40v2.5H0z" />}
        {style.pattern === 'dots' &&
          [9, 18, 27, 36, 45].map((y, row) =>
            [-1, 0, 1, 2, 3, 4].map((i) => <circle key={`${y}-${i}`} cx={i * 10 + (row % 2) * 5} cy={y} r="2.7" />),
          )}
        {style.pattern === 'zigzag' && (
          <g fill="none" stroke={mark} stroke-linejoin="round">
            <path stroke-width="2.5" d="m-2 17 4-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5M-2 43l4-5 5 5 5-5 5 5 5-5 5 5 5-5 5 5 5-5" />
            <path stroke-width="3.5" d="m-3 32 6-8 6 8 5.5-8 5.5 8 5.5-8 5.5 8 6-8 6 8" />
          </g>
        )}
        {style.pattern === 'checks' && <path d={CHECKS} />}
        {(style.pattern === 'stars' || style.pattern === 'hearts') &&
          SCATTER.map(([x, y]) => <path key={`${x}-${y}`} d={style.pattern === 'stars' ? STAR : HEART} transform={`translate(${x} ${y})`} />)}
        {style.pattern === 'dipped' && <path d="M0 29q5-4.5 10 0t10 0 10 0 10 0v23H0z" />}
        {style.pattern === 'petals' &&
          [[20, 13], [9, 26], [31, 26], [20, 39]].map(([x = 0, y = 0]) => (
            <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
              {[0, 72, 144, 216, 288].map((turn) => (
                <circle key={turn} cy="-3.7" r="2.7" transform={`rotate(${turn})`} />
              ))}
              <circle r="1.7" fill={base} />
            </g>
          ))}
      </g>
      <path d={EGG} fill="none" stroke="#2b2118" stroke-opacity=".28" />
    </svg>
  )
}

/** The four glaze tones a painted preview needs, close to the ones in scene/world/bowl.ts. */
export const GLAZES: Record<Look['bowl'], { glaze: string; paint: string }> = {
  celadon: { glaze: '#aac5b2', paint: '#fffaf0' },
  cobalt: { glaze: '#4468a6', paint: '#fffaf0' },
  oat: { glaze: '#eee3cc', paint: '#a5683c' },
  rose: { glaze: '#e6b8b0', paint: '#fffaf0' },
  ink: { glaze: '#38414f', paint: '#e9dfc8' },
  butter: { glaze: '#f1d998', paint: '#567fa6' },
  lilac: { glaze: '#c4b4da', paint: '#5f4a92' },
  snow: { glaze: '#f3f1ea', paint: '#3c62ac' },
}

const BOWL = 'M2 3h48c-1 14-10 24-18 26H20C12 27 3 17 2 3Z'
const FLOWER = [0, 72, 144, 216, 288]

/** A little bowl in the chosen glaze, showing one painted decoration. */
export function BowlMark({ bowl, paint }: { bowl: Look['bowl']; paint: Look['paint'] }) {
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
        {paint === 'blossom' &&
          [11, 26, 41].map((x, i) => (
            <g key={x} transform={`translate(${x} ${i === 1 ? 17 : 11.5})`}>
              {FLOWER.map((turn) => (
                <circle key={turn} cy="-2.9" r="2.1" transform={`rotate(${turn})`} />
              ))}
              <circle r="1.3" fill={tone.glaze} />
            </g>
          ))}
        {paint === 'scallops' && <path d="M0 3h52v6a5.2 5.2 0 0 1-10.4 0 5.2 5.2 0 0 1-10.4 0 5.2 5.2 0 0 1-10.4 0 5.2 5.2 0 0 1-10.4 0A5.2 5.2 0 0 1 0 9z" />}
      </g>
      <path d={BOWL} fill="none" stroke="#2b2118" stroke-opacity=".45" />
    </svg>
  )
}
