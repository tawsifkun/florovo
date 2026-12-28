import { useState } from 'preact/hooks'
import { cleanText } from '../../../shared/rules'
import { t } from '../../lang'
import { Quiet, refusal } from '../../ui/bits'
import { BackIcon, CheckIcon } from '../../ui/icons'
import { Link } from '../../ui/router'
import { w } from '../lang'
import { myTowns } from '../store'
import { myMidnight, remind } from './clock'
import { BellIcon, HouseIcon } from './icons'

/** Typed text, tidied: `text` to send, and why it can't be sent, or ''. */
export function checked(typed: string, max: number, missing: string, keepLines = false) {
  const text = cleanText(typed, max, keepLines)
  return { text, error: text ? refusal(text) : missing }
}

export const BackButton = ({ onClick = () => history.back() }: { onClick?: () => void }) => (
  <Quiet class="back" icon={<BackIcon />} onClick={onClick}>
    {t.back}
  </Quiet>
)

/**
 * On other people's towns: the way back to your own, or the way to get one. New ones can be made
 * until midnight has come where this person is.
 */
export function OwnTown({ main, label = w.makeYourOwn }: { main?: boolean; label?: string }) {
  const [mine] = myTowns()
  if (!mine && Date.now() >= myMidnight()) return null
  return (
    <Link to={mine ? `/newyear/t/${mine.id}` : '/newyear/new'} class={main ? 'primary' : 'quiet own-town'}>
      <HouseIcon />
      <span>{mine ? w.goTo() : label}</span>
    </Link>
  )
}

/** A reminder for the calendar: the props of its button, and the sentence that follows once it's been pressed. */
export function useReminder(what: Parameters<typeof remind>[0]) {
  const [given, setGiven] = useState(false)
  return {
    button: {
      icon: given ? <CheckIcon /> : <BellIcon />,
      onClick: () => {
        remind(what)
        setGiven(true)
      },
    },
    status: (
      <p role="status" class={given ? 'hint' : 'hidden'}>
        {given ? w.reminded : ''}
      </p>
    ),
  }
}
