import { useEffect, useState } from 'preact/hooks'
import { YEAR } from '../../../shared/newyear'
import { momentsIn } from '../../../shared/newyear-rules'
import { SITE } from '../../../shared/garden'
import { lang } from '../../lang'
import { w } from '../lang'
import { useStage } from '../stage'

export type Clock = () => number
const here: Clock = () => Date.now()

const HOUR = 3_600_000

/** Milliseconds until a moment, drawn again as each second turns. */
function useLeft(until: number, clock: Clock = here) {
  const [left, setLeft] = useState(() => until - clock())
  useEffect(() => {
    let timer = 0
    const tick = () => {
      clearTimeout(timer)
      const now = until - clock()
      setLeft(now)
      // Just after the second has turned, so a slow timer never skips one.
      if (now > 0) timer = window.setTimeout(tick, (now % 1000) + 8)
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [until, clock])
  return left
}

/** Turns true at a moment. Timers can't wait longer than 24 days, so it looks at least once an hour. */
export function usePassed(moment: number, clock: Clock = here) {
  const [passed, setPassed] = useState(() => clock() >= moment)
  useEffect(() => {
    let timer = 0
    const check = () => {
      clearTimeout(timer)
      const left = moment - clock()
      setPassed(left <= 0)
      if (left > 0) timer = window.setTimeout(check, Math.min(left, HOUR))
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [moment, clock])
  return passed
}

const two = (n: number) => String(n).padStart(2, '0')

function split(left: number) {
  const all = Math.max(0, Math.ceil(left / 1000))
  return { days: Math.floor(all / 86_400), hours: Math.floor(all / 3600) % 24, minutes: Math.floor(all / 60) % 60, seconds: all % 60 }
}

/** Days, hours, minutes and seconds in large figures. The clock on the tower keeps the same time. */
export function Countdown({ until, clock }: { until: number; clock: Clock }) {
  const left = useLeft(until, clock)
  const { scene } = useStage()
  useEffect(() => scene?.setClock(Math.max(0, left)), [scene, left])
  const { days, hours, minutes, seconds } = split(left)
  const units: [n: number, name: string][] = [[days, w.days(days)], [hours, w.hours(hours)], [minutes, w.minutes(minutes)], [seconds, w.seconds(seconds)]]
  // The last minute is a single number.
  const first = units.findIndex(([n]) => n > 0)
  const parts = units.slice(first < 0 ? 3 : first)
  return (
    <div class="countdown" role="timer" aria-live="off">
      <p class="hidden">{w.leftSpoken(days, hours, minutes)}</p>
      <div class="dial" aria-hidden="true">
        {parts.map(([n, unit], i) => (
          <span key={parts.length - i}>
            <b>{i === 0 ? n : two(n)}</b>
            <small>{unit}</small>
          </span>
        ))}
      </div>
    </div>
  )
}

/** The same in one line of text, for the front page. */
export function SmallCountdown({ until }: { until: number }) {
  const { days, hours, minutes, seconds } = split(useLeft(until))
  return (
    <p class="ticking" role="timer" aria-live="off">
      <span class="hidden">{w.leftSpoken(days, hours, minutes)}</span>
      <span aria-hidden="true">{w.untilMidnight(days, `${two(hours)}:${two(minutes)}:${two(seconds)}`)}</span>
    </p>
  )
}

export const myZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
/** Midnight where this browser is. */
export function myMidnight() {
  try {
    return momentsIn(myZone()).opensAt
  } catch {
    return new Date(2027, 0, 1).getTime()
  }
}

/** Browsers still report a few cities by names their people have left behind. */
const RENAMED: Record<string, string> = { Calcutta: 'Kolkata', Saigon: 'Ho Chi Minh City', Katmandu: 'Kathmandu', Rangoon: 'Yangon', Kiev: 'Kyiv', Dacca: 'Dhaka', Godthab: 'Nuuk', Faeroe: 'Faroe', Asmera: 'Asmara' }
/** "Dhaka" out of "Asia/Dhaka", or nothing for zones that aren't named after a place. */
export function myCity() {
  const zone = myZone()
  if (!zone.includes('/') || zone.startsWith('Etc/')) return ''
  const city = zone.split('/').pop()!.replaceAll('_', ' ')
  return RENAMED[city] ?? city
}

const locale = () => ({ en: 'en-US', es: 'es-419', pt: 'pt-BR' })[lang]
/** "7:00 PM" and "Thursday, December 31", where this browser is. */
export const timeOf = (time: number) => new Date(time).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })
export const dayOf = (time: number) => new Date(time).toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric' })

/** "March 2", with the year only where it isn't this new one. */
export const shortDate = (time: number) => {
  const date = new Date(time)
  return date.toLocaleDateString(locale(), { month: 'long', day: 'numeric', year: date.getFullYear() === YEAR ? undefined : 'numeric' })
}

// ------------------------------------------------------------------ reminders

const stamp = (time: number) => new Date(time).toISOString().replace(/[-:]|\.\d+/g, '')
const plain = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n')
/** Calendar files want lines of at most 75 bytes, the rest carried over with a space in front. */
function fold(line: string) {
  const out: string[] = []
  let row = ''
  for (const letter of line) {
    if (new TextEncoder().encode(row + letter).length > 73) {
      out.push(row)
      row = ' '
    }
    row += letter
  }
  return [...out, row].join('\r\n')
}

/** Hands over a calendar file made here. Nothing is sent anywhere. */
export function remind({ at, title, body, link, name }: { at: number; title: string; body: string; link: string; name: string }) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${SITE}//New Year//EN`, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${name}-${at}@${location.hostname}`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(at)}`, `DTEND:${stamp(at + 15 * 60_000)}`,
    `SUMMARY:${plain(title)}`, `DESCRIPTION:${plain(`${body}\n${link}`)}`, `URL:${link}`,
    // Ten minutes ahead, to find the page, and once more at the moment itself.
    ...['-PT10M', 'PT0S'].flatMap((trigger) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${plain(title)}`, `TRIGGER:${trigger}`, 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR',
  ]
  const url = URL.createObjectURL(new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${SITE.toLowerCase()}-${name}.ics`
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
