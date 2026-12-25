import { useEffect, useRef, useState } from 'preact/hooks'
import { EGG_COLOURS, EGG_PATTERNS, type EggColour, type EggStyle, type GardenView, LIMITS, type Spot } from '../../shared/garden'
import { cleanText, textProblem } from '../../shared/rules'
import { api, ApiError, messageOf } from '../api'
import { Choices, Field, focusFirstProblem, Primary, Quiet, Tabs, Title, Trouble } from './bits'
import { BackIcon, EggMark, ShuffleIcon } from './icons'
import { capital } from './pages'
import { go, Link } from './router'
import { play } from '../sound'
import { anySpot, useShower, useStage } from './stage'
import { myGardens, useDraft } from './store'
import { eggs, huntDay, whose } from './words'

const TABS = [
  { value: 'pattern', label: 'Pattern' },
  { value: 'base', label: 'Egg colour' },
  { value: 'mark', label: 'Pattern colour' },
] as const
const COLOURS = (Object.keys(EGG_COLOURS) as EggColour[]).map((value) => ({ value, label: capital(value), swatch: EGG_COLOURS[value] }))

type Draft = { style: EggStyle; from: string; message: string }
const FIRST: Draft = { style: { pattern: 'petals', base: 'coral', mark: 'cream' }, from: '', message: '' }

/** Both colours the same would hide the pattern, so picking the other one's colour trades them. */
function repaint(style: EggStyle, part: Partial<EggStyle>): EggStyle {
  const next = { ...style, ...part }
  if (next.base !== next.mark) return next
  return part.base ? { ...next, mark: style.base } : { ...next, base: style.mark }
}

function surprise(before: EggStyle): EggStyle {
  const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!
  for (;;) {
    const style = { pattern: any(EGG_PATTERNS), base: any(COLOURS).value, mark: any(COLOURS).value }
    if (style.base !== style.mark && style.pattern !== before.pattern && style.base !== before.base) return style
  }
}

const checkFrom = (from: string) => {
  const text = cleanText(from, LIMITS.from)
  return text ? (textProblem(text) ?? '') : 'Add your name so they know who the egg is from.'
}
const checkMessage = (message: string) => {
  const text = cleanText(message, LIMITS.message, true)
  return text ? (textProblem(text) ?? '') : 'Write a little note to go inside the egg.'
}

type VisitorProps = { view: GardenView; step: string; refresh: () => Promise<void> }

export function Visitor({ view, step, refresh }: VisitorProps) {
  const { scene } = useStage()
  const [draft, change] = useDraft<Draft>(`egg-${view.id}`, FIRST)
  const [writeError, setWriteError] = useState('')
  const path = `/g/${view.id}`
  const garden = `${whose(view.name)} garden`
  const full = view.count >= LIMITS.eggs
  const ready = !checkFrom(draft.from) && !checkMessage(draft.message)
  const at = step === 'hide' && !ready ? 'write' : step
  const left = Math.max(0, LIMITS.each - (view.mine ?? 0))
  const taking = !view.open && !view.closed && !full && left > 0
  const painting = taking && (at === 'paint' || at === 'write')

  useShower(view.id, view.count, { active: at === '' && !view.open })

  // The egg floats in front of the garden while it is painted and written.
  const { pattern, base, mark } = draft.style
  useEffect(() => {
    if (painting) scene?.holdEgg({ pattern, base, mark })
  }, [scene, painting, pattern, base, mark])
  useEffect(() => {
    if (painting) return () => scene?.holdEgg(null)
  }, [scene, painting])
  // Whatever was hidden here goes when the visitor leaves the garden.
  useEffect(() => () => scene?.setEggs([]), [scene])

  if (at === 'done') {
    return (
      <div class="step" key="done">
        <Title>Hidden</Title>
        <p>
          {view.name} can’t see it until {huntDay(view.holiday)}. Then your note is there to find.
          {left === 0 && ' That was your last egg for this garden.'}
        </p>
        <div class="row">
          <Link to="/new" class="primary">
            {myGardens().length ? 'Make another garden' : 'Make your own garden'}
          </Link>
          {taking && <Quiet onClick={() => go(path, 'paint')}>{`Hide another (${left} left)`}</Quiet>}
        </div>
      </div>
    )
  }

  if (!taking) {
    const why = view.open
      ? `The hunt has started, so it’s too late to hide an egg. ${view.name} is finding ${view.count === 1 ? 'the one that’s' : 'the ones that are'} there.`
      : view.closed
        ? `${view.name} has stopped taking new eggs. If you still want to hide one, ask them to open it up again.`
        : left === 0 && !full
          ? `You’ve hidden all ${LIMITS.each} of your eggs here. ${view.name} goes looking on ${huntDay(view.holiday)}.`
          : `All ${LIMITS.eggs} hiding places are taken, so there’s no room for another egg.`
    return (
      <div class="step" key="shut">
        <Title>{garden}</Title>
        <p role="status">{view.open && view.count === 0 ? 'The hunt has started, so it’s too late to hide an egg.' : why}</p>
        <Link to="/new" class="primary">
          Make your own garden
        </Link>
      </div>
    )
  }

  if (at === 'paint') return <Paint style={draft.style} onChange={(style) => change({ style })} onNext={() => go(path, 'write')} />

  if (at === 'write') {
    return (
      <Write
        name={view.name}
        day={huntDay(view.holiday)}
        draft={draft}
        error={writeError}
        onChange={(part) => {
          setWriteError('')
          change(part)
        }}
        onNext={() => go(path, 'hide')}
      />
    )
  }

  if (at === 'hide') {
    return (
      <Hide
        view={view}
        draft={draft}
        refresh={refresh}
        onRefused={(message) => {
          setWriteError(message)
          go(path, 'write', true)
        }}
        onHidden={() => {
          change({ message: '' })
          go(path, 'done', true)
          void refresh()
        }}
      />
    )
  }

  return (
    <div class="step" key="start">
      <Title>{garden}</Title>
      <div>
        <p role="status" class="strong">
          {view.count === 0 ? 'No eggs yet. Yours would be the first.' : `${eggs(view.count)} hidden so far.`}
        </p>
        <p>
          Paint an egg, put a note inside and hide it. {view.name} goes looking on {huntDay(view.holiday)}.{' '}
          {view.mine ? `You can hide ${left} more.` : `You can hide up to ${LIMITS.each}.`}
        </p>
      </div>
      <Primary onClick={() => go(path, 'paint')}>Hide an egg</Primary>
    </div>
  )
}

const BackButton = () => (
  <Quiet icon={<BackIcon />} onClick={() => history.back()}>
    Back
  </Quiet>
)

function Paint({ style, onChange, onNext }: { style: EggStyle; onChange: (style: EggStyle) => void; onNext: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('pattern')
  return (
    <div class="step" key="paint">
      <Title>Paint your egg</Title>
      <Tabs label="Parts of the egg" tabs={TABS} value={tab} onChange={setTab}>
        <div class="tall">
          {tab === 'pattern' ? (
            <Choices
              key="pattern"
              legend="Pattern"
              columns={5}
              options={EGG_PATTERNS.map((value) => ({
                value,
                label: capital(value),
                picture: <EggMark style={{ ...style, pattern: value }} size={32} />,
              }))}
              value={style.pattern}
              onChange={(pattern) => onChange({ ...style, pattern })}
            />
          ) : (
            <Choices
              key={tab}
              legend={tab === 'base' ? 'Egg colour' : 'Pattern colour'}
              columns={6}
              options={COLOURS}
              value={style[tab]}
              onChange={(colour) => onChange(repaint(style, { [tab]: colour }))}
            />
          )}
        </div>
      </Tabs>
      <div class="row">
        <Primary onClick={onNext}>Next</Primary>
        <Quiet icon={<ShuffleIcon />} onClick={() => onChange(surprise(style))}>
          Surprise me
        </Quiet>
        <BackButton />
      </div>
    </div>
  )
}

type WriteProps = {
  name: string
  day: string
  draft: Draft
  error: string
  onChange: (part: Partial<Draft>) => void
  onNext: () => void
}
function Write({ name, day, draft, error, onChange, onNext }: WriteProps) {
  const [checked, setChecked] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const fromError = checked ? checkFrom(draft.from) : ''
  const messageError = checked ? checkMessage(draft.message) : ''
  return (
    <form
      ref={form}
      class="step"
      key="write"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        setChecked(true)
        if (checkFrom(draft.from) || checkMessage(draft.message)) focusFirstProblem(form.current)
        else onNext()
      }}
    >
      <Title>Write your note</Title>
      <Trouble>{error}</Trouble>
      <Field
        label="Your name"
        value={draft.from}
        max={LIMITS.from}
        error={fromError}
        autoComplete="given-name"
        enterKeyHint="next"
        onChange={(from) => onChange({ from })}
      />
      <Field
        label="Your note"
        value={draft.message}
        max={LIMITS.message}
        lines={3}
        error={messageError}
        hint={`${name} will see your name and note, but not before ${day}.`}
        onChange={(message) => onChange({ message })}
      />
      <div class="row">
        <Primary type="submit">Next</Primary>
        <BackButton />
      </div>
    </form>
  )
}

type HideProps = {
  view: GardenView
  draft: Draft
  refresh: () => Promise<void>
  onRefused: (message: string) => void
  onHidden: () => void
}
function Hide({ view, draft, refresh, onRefused, onHidden }: HideProps) {
  const { scene } = useStage()
  const [spot, setSpot] = useState<Spot | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { style } = draft

  /** Clears the trial egg and waits for a new spot. */
  const start = () => {
    if (!scene) return
    scene.stopPlacing(false)
    scene.startPlacing(style, (chosen) => {
      scene.setEggs([])
      setSpot(chosen)
      setError('')
    })
  }
  useEffect(() => {
    if (!scene) return
    scene.setEggs([])
    start()
    return () => scene.stopPlacing(false)
  }, [scene])

  const pickForMe = async () => {
    try {
      const chosen = await anySpot(view.look.extra)
      start()
      scene?.setEggs([{ id: 'mine', style, spot: chosen }])
      play('plop', { step: 2 })
      setSpot(chosen)
      setError('')
    } catch {
      setError('That didn’t load. Check your connection and try again.')
    }
  }

  const hide = async () => {
    if (!spot) return
    setBusy(true)
    setError('')
    try {
      await api.hide(view.id, {
        from: cleanText(draft.from, LIMITS.from),
        message: cleanText(draft.message, LIMITS.message, true),
        style,
        spot,
      })
      // Laid down as an ordinary egg, so it can be cleared when the visitor moves on.
      scene?.stopPlacing(false)
      scene?.setEggs([{ id: 'mine', style, spot }])
      scene?.cheer('mine')
      play('sent')
      onHidden()
    } catch (problem) {
      const code = problem instanceof ApiError ? problem.code : undefined
      if (code === 'bad_text') return onRefused(messageOf(problem))
      setBusy(false)
      setError(messageOf(problem))
      if (code === 'taken' || code === 'bad_spot') {
        setSpot(null)
        scene?.setEggs([])
        start()
      } else if (code === 'closed' || code === 'full' || code === 'enough' || code === 'open' || code === 'not_found') void refresh()
    }
  }

  return (
    <div class="step" key="hide">
      <Title>Hide it well</Title>
      <p role="status">
        {spot
          ? 'That’s a good spot. Tap somewhere else to move it.'
          : scene
            ? 'Turn the garden and tap a spot.'
            : 'The garden can’t be shown here, so let us pick a spot for you.'}
      </p>
      <Trouble>{error}</Trouble>
      <div class="row">
        <Primary disabled={!spot} busy={busy} onClick={() => void hide()}>
          {busy ? 'Hiding it…' : 'Hide it here'}
        </Primary>
        <Quiet onClick={() => void pickForMe()}>Pick a spot for me</Quiet>
      </div>
      <BackButton />
    </div>
  )
}
