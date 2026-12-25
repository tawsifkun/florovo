import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Egg } from '../../shared/garden'
import { Confirm, Paper, Primary, Quiet, Title, Trouble } from './bits'
import { EggMark } from './icons'
import { markMoved } from './router'
import { play } from '../sound'
import { useShower, useStage } from './stage'

type HuntProps = {
  /** Tells one hunt from another, so each is welcomed once. */
  id: string
  eggs: Egg[]
  title: string
  intro: string
  onFound?: (egg: Egg) => Promise<void>
  /** Returns a sentence if the egg couldn't be removed. */
  onRemove?: (egg: Egg) => Promise<string>
  /** Shown once every egg has been found. */
  end: (total: number) => { title: string; body: ComponentChildren }
  /** More things to do, beside the hint. */
  more?: ComponentChildren
}

export function Hunt({ id: hunt, eggs: given, title, intro, onFound, onRemove, end, more }: HuntProps) {
  const { scene, trouble } = useStage()
  const [eggs, setEggs] = useState(given)
  const [note, setNote] = useState<Egg | null>(null)
  const [showNotes, setShowNotes] = useState(false)
  const [error, setError] = useState('')

  const hidden = eggs.filter((egg) => !egg.found)
  const found = eggs.filter((egg) => egg.found)
  const now = useRef(eggs)
  now.current = eggs
  /** Busy from the tap until the note is put away, so a second tap can't start another egg. */
  const opening = useRef(false)

  const open = async (id: string) => {
    const egg = now.current.find((e) => e.id === id && !e.found)
    if (!egg || opening.current) return
    opening.current = true
    setError('')
    try {
      await scene?.openEgg(id)
    } catch (problem) {
      console.error(problem)
    }
    setEggs((all) => all.map((e) => (e.id === id ? { ...e, found: true } : e)))
    setNote({ ...egg, found: true })
    onFound?.(egg).catch(() => setError('That one didn’t save, so it may be back in the garden next time. You can still read it under Notes for now.'))
  }
  /** Whose egg has popped up. The names are here only because the server gave them to the garden's owner. */
  const [peeked, setPeeked] = useState<string | null>(null)
  const tag = useRef<HTMLDivElement>(null)
  const sender = eggs.find((egg) => egg.id === peeked)?.from
  const lastSender = useRef('')
  if (sender) lastSender.current = sender

  const openLatest = useRef(open)
  openLatest.current = open

  useEffect(() => {
    if (!scene) return
    scene.setEggs(now.current.filter((egg) => !egg.found))
    scene.startHunt((id) => void openLatest.current(id), { tag: tag.current!, onPeek: setPeeked })
    return () => {
      scene.startHunt(null)
      scene.setEggs([])
    }
  }, [scene])

  useShower(hunt, hidden.length)

  const closeNote = () => {
    // The last note has been read: everything is found.
    if (note && opening.current && !hidden.length) play('done')
    markMoved()
    setNote(null)
    opening.current = false
  }

  const notes = (
    <ul class="notes" id="notes">
      {found.map((egg) => (
        <li key={egg.id}>
          <button type="button" onClick={() => setNote(egg)}>
            <EggMark style={egg.style} size={26} />
            <span>
              <b>{egg.from}</b>
              <span class="start">{egg.message}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )

  const done = hidden.length === 0 && !note
  const last = end(eggs.length)

  return (
    <>
      <div ref={tag} class="tag" aria-hidden="true" data-shown={sender ? '' : undefined}>
        <span>
          from <b>{sender ?? lastSender.current}</b>
        </span>
      </div>
      {done ? (
        <div class="step" key="done">
          <Title>{last.title}</Title>
          {last.body}
          <Trouble>{error}</Trouble>
          {found.length > 0 && (
            <>
              <h2>Notes</h2>
              {notes}
            </>
          )}
          {more && <div class="row">{more}</div>}
        </div>
      ) : (
        <div class="step" key="hunt">
          <Title>{title}</Title>
          <p>{intro}</p>
          <div class="score">
            <p role="status">
              {found.length} of {eggs.length} found
            </p>
            <progress value={found.length} max={eggs.length} aria-label="Eggs found" />
          </div>
          <Trouble>{error}</Trouble>
          <div class="row">
            {trouble ? (
              <Primary onClick={() => void open(hidden[0]?.id ?? '')}>Open an egg</Primary>
            ) : (
              <>
                <Quiet onClick={() => scene?.hint()}>Give me a hint</Quiet>
                {/* The garden needs a pointer. This is the same hunt for anyone using a keyboard or screen reader. */}
                <Quiet class="when-focused" onClick={() => void open(hidden[0]?.id ?? '')}>
                  Open the next egg
                </Quiet>
              </>
            )}
            {found.length > 0 && (
              <Quiet expanded={showNotes} controls="notes" onClick={() => setShowNotes(!showNotes)}>
                {showNotes ? 'Hide notes' : `Notes (${found.length})`}
              </Quiet>
            )}
            {more}
          </div>
          {showNotes && found.length > 0 && notes}
        </div>
      )}
      <Note
        egg={note}
        more={hidden.length > 0}
        onClose={closeNote}
        onRemove={
          onRemove &&
          (async (egg) => {
            const problem = await onRemove(egg)
            if (!problem) {
              setEggs((all) => all.filter((e) => e.id !== egg.id))
              closeNote()
            }
            return problem
          })
        }
      />
    </>
  )
}

type NoteProps = { egg: Egg | null; more: boolean; onClose: () => void; onRemove: HuntProps['onRemove'] }
function Note({ egg, more, onClose, onRemove }: NoteProps) {
  // Keeps the words on the paper while it leaves.
  const last = useRef(egg)
  if (egg) last.current = egg
  const shown = last.current
  const [error, setError] = useState('')
  useEffect(() => setError(''), [egg?.id])
  return (
    <Paper open={egg !== null} onClose={onClose} label={shown ? `A note from ${shown.from}` : 'A note'} class="note">
      {shown && (
        <>
          <blockquote>{shown.message}</blockquote>
          <p class="from">
            from {shown.from}
            <EggMark style={shown.style} size={24} />
          </p>
          <Trouble>{error}</Trouble>
          <Primary onClick={onClose}>{more ? 'Keep looking' : 'Done'}</Primary>
          {onRemove && (
            <Confirm
              key={shown.id}
              label="Remove this egg"
              question="Delete this egg and its note? You can’t get them back."
              yes="Delete it"
              no="Keep it"
              onYes={async () => setError(await onRemove(shown))}
            />
          )}
        </>
      )}
    </Paper>
  )
}
