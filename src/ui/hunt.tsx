import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Egg } from '../../shared/garden'
import { t } from '../lang'
import { Confirm, Paper, Primary, Quiet, Title, Trouble } from './bits'
import { BinIcon, EggMark, HintIcon, NoteIcon } from './icons'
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
  /** Said after the last note has been read. */
  thanks?: ComponentChildren
  /** More things to do, beside the hint. */
  more?: ComponentChildren
}

export function Hunt({ id: hunt, eggs: given, title, intro, onFound, onRemove, end, thanks, more }: HuntProps) {
  const { scene, trouble } = useStage()
  const [eggs, setEggs] = useState(given)
  // The example's notes change language with the page.
  useEffect(() => setEggs((all) => all.map((egg) => ({ ...egg, message: given.find((one) => one.id === egg.id)?.message ?? egg.message }))), [given])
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
    onFound?.(egg).catch(() => setError(t.notSaved))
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
          {t.from} <b>{sender ?? lastSender.current}</b>
        </span>
      </div>
      {done ? (
        <div class="step" key="done">
          <Title>{last.title}</Title>
          {last.body}
          {found.length > 0 && thanks}
          <Trouble>{error}</Trouble>
          {found.length > 0 && (
            <>
              <h2>{t.notes}</h2>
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
              {t.foundOf(found.length, eggs.length)}
            </p>
            <progress value={found.length} max={eggs.length} aria-label={t.eggsFound} />
          </div>
          <Trouble>{error}</Trouble>
          <div class={trouble ? 'row' : 'tiles hunting'}>
            {trouble ? (
              <Primary onClick={() => void open(hidden[0]?.id ?? '')}>{t.openAnEgg}</Primary>
            ) : (
              <>
                <Quiet icon={<HintIcon />} onClick={() => scene?.hint()}>
                  {t.hint}
                </Quiet>
                {/* The garden needs a pointer. This is the same hunt for anyone using a keyboard or screen reader. */}
                <Quiet class="when-focused" onClick={() => void open(hidden[0]?.id ?? '')}>
                  {t.openNext}
                </Quiet>
              </>
            )}
            {found.length > 0 && (
              <Quiet icon={<NoteIcon />} expanded={showNotes} controls="notes" onClick={() => setShowNotes(!showNotes)}>
                {showNotes ? t.hideNotes : `${t.notes} (${found.length})`}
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
    <Paper open={egg !== null} onClose={onClose} label={shown ? t.noteFrom(shown.from) : t.aNote} class="note">
      {shown && (
        <>
          <blockquote>{shown.message}</blockquote>
          <p class="from">
            {t.from} {shown.from}
            <EggMark style={shown.style} size={24} />
          </p>
          <Trouble>{error}</Trouble>
          <Primary onClick={onClose}>{more ? t.keepLooking : t.done}</Primary>
          {onRemove && (
            <Confirm
              key={shown.id}
              label={t.removeEgg}
              icon={<BinIcon />}
              question={t.removeEggAsk}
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
