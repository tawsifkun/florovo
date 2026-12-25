import { HOLIDAYS, type Holiday } from '../../shared/garden'

export { whose } from '../../shared/garden'

export const eggs = (n: number) => (n === 1 ? '1 egg' : `${n} eggs`)

const monthDay = (time: number, timeZone?: string) =>
  new Date(time).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone })

/** "March 28" */
export const huntDay = (holiday: Holiday) => monthDay(Date.parse(`${HOLIDAYS[holiday].date}T00:00:00Z`), 'UTC')
export const shortDate = (time: number) => monthDay(time)

const DAY = 86_400_000
export function countdown(opensAt: number, holiday: Holiday) {
  const days = Math.ceil((opensAt - Date.now()) / DAY)
  const day = huntDay(holiday)
  if (days <= 0) return `The hunt opens any moment now.`
  if (days === 1) return `The hunt opens at midnight, as ${day} begins.`
  return `${days} days to go. The hunt opens on ${day}.`
}
