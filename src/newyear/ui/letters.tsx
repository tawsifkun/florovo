import { useEffect, useRef, useState } from 'preact/hooks'
import type { Gift } from '../../../shared/newyear'
import { t } from '../../lang'
import { Confirm, Paper, Primary, Quiet, Trouble } from '../../ui/bits'
import { BinIcon } from '../../ui/icons'
import { w } from '../lang'
import { GiftMark } from './icons'

type Remove = (gift: Gift) => Promise<string>
type LetterProps = {
  gift: Gift | null
  /** The button that puts it away or goes on to the next. */
  button: string
  onButton: () => void
  onClose: () => void
  /** Returns a sentence if it couldn't be removed. */
  onRemove?: Remove
}

/** One wish or prediction, on paper. */
export function Letter({ gift, button, onButton, onClose, onRemove }: LetterProps) {
  // Keeps the words on the paper while it leaves.
  const last = useRef(gift)
  if (gift) last.current = gift
  const shown = last.current
  const [error, setError] = useState('')
  useEffect(() => setError(''), [gift?.id])
  const capsule = shown?.kind === 'capsule'
  const label = shown ? (capsule ? w.predictionFrom : w.wishFrom)(shown.from) : w.aWish
  return (
    <Paper open={gift !== null} onClose={onClose} label={label} class="note">
      {shown && (
        <>
          <blockquote class="wish-enter" key={shown.id}>{shown.message}</blockquote>
          <p class="from wish-enter" key={`from:${shown.id}`}>
            {t.from} {shown.from}
            <GiftMark gift={shown} size={30} />
          </p>
          <Trouble>{error}</Trouble>
          <Primary onClick={onButton}>{button}</Primary>
          {onRemove && (
            <Confirm
              key={shown.id}
              label={capsule ? w.removePrediction : w.removeWish}
              icon={<BinIcon />}
              question={capsule ? w.removePredictionAsk : w.removeWishAsk}
              yes={t.deleteIt}
              no={t.keepIt}
              onYes={async () => setError(await onRemove(shown))}
            />
          )}
        </>
      )}
    </Paper>
  )
}

const FEW = 5

/** Every wish in a row of its own, to open on paper and leaf through. */
/** `onRead` runs once the last unopened one has been read and put away. */
export function Letters({ gifts, onRemove, onRead }: { gifts: readonly Gift[]; onRemove?: Remove; onRead?: () => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const opened = useRef(new Set<string>())
  if (open) opened.current.add(open)
  const close = () => {
    setOpen(null)
    if (gifts.length && gifts.every((gift) => opened.current.has(gift.id))) onRead?.()
  }
  const at = gifts.findIndex((gift) => gift.id === open)
  const next = gifts[at + 1]
  const listed = all || gifts.length <= FEW + 1 ? gifts : gifts.slice(0, FEW)
  return (
    <>
      <ul class="notes" id="letters">
        {listed.map((gift) => (
          <li key={gift.id}>
            <button type="button" onClick={() => setOpen(gift.id)}>
              <GiftMark gift={gift} size={38} />
              <span>
                <b>{gift.from}</b>
                <span class="start">{gift.message}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {gifts.length > FEW + 1 && (
        <Quiet onClick={() => setAll(!all)}>{all ? w.showFewer : w.showAll(gifts.length)}</Quiet>
      )}
      <Letter
        gift={gifts[at] ?? null}
        button={next ? (next.kind === 'capsule' ? w.nextPrediction : w.nextWish) : t.done}
        onButton={() => (next ? setOpen(next.id) : close())}
        onClose={close}
        onRemove={
          onRemove &&
          (async (gift) => {
            const problem = await onRemove(gift)
            if (!problem) setOpen(null)
            return problem
          })
        }
      />
    </>
  )
}
