import { HOLIDAYS, type Holiday } from '../../shared/garden'
import { monthDay } from '../../shared/lang'
import { lang, t } from '../lang'

/** "March 28", in the language in use */
export const huntDay = (holiday: Holiday) => monthDay(lang, Date.parse(`${HOLIDAYS[holiday].date}T00:00:00Z`), 'UTC')
export const shortDate = (time: number) => monthDay(lang, time)

const DAY = 86_400_000
export const countdown = (opensAt: number, holiday: Holiday) => t.countdown(Math.ceil((opensAt - Date.now()) / DAY), huntDay(holiday))
