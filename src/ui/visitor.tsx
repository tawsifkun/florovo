import { useEffect, useRef, useState } from 'preact/hooks'
import { EGG_COLOURS, EGG_PATTERNS, type EggColour, type EggStyle, type GardenView, LIMITS, type Spot } from '../../shared/garden'
import { cleanText } from '../../shared/rules'
import { api, ApiError, messageOf } from '../api'
import { t } from '../lang'
import { Choices, Field, focusFirstProblem, Primary, Quiet, refusal, Tabs, Title, Trouble } from './bits'
import { BackIcon, EggMark, PinIcon, PlusIcon, ShuffleIcon } from './icons'
import { go, Link } from './router'
import { play } from '../sound'
import { anySpot, useShower, useStage } from './stage'
import { myGardens, useDraft } from './store'
import { SupportNote } from './support'
import { huntDay } from './words'

type Tab = 'pattern' | 'base' | 'mark'
const COLOURS = Object.keys(EGG_COLOURS) as EggColour[]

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
    const style = { pattern: any(EGG_PATTERNS), base: any(COLOURS), mark: any(COLOURS) }
    if (style.base !== style.mark && style.pattern !== before.pattern && style.base !== before.base) return style
  }
}

const checkFrom = (from: string) => {
  const text = cleanText(from, LIMITS.from)
  return text ? refusal(text) : t.noName
}
const checkMessage = (message: string) => {
  const text = cleanText(message, LIMITS.message, true)
  return text ? refusal(text) : t.noNote
}

type VisitorProps = { view: GardenView; step: string; refresh: () => Promise<void> }

export function Visitor({ view, step, refresh }: VisitorProps) {
  const { scene } = useStage()
  const [draft, change] = useDraft<Draft>(`egg-${view.id}`, FIRST)
  const [writeError, setWriteError] = useState('')
  const path = `/g/${view.id}`
  const garden = t.gardenOf(view.name)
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
        <Title>{t.hiddenTitle}</Title>
        <p>
          {t.hiddenBody(view.name, huntDay(view.holiday))}
          {left === 0 && ` ${t.lastEgg}`}
        </p>
        <div class="row">
          <Link to="/new" class="primary">
            {myGardens().length ? t.makeAnotherGarden : t.makeYourOwn}
          </Link>
          {taking && (
            <Quiet icon={<PlusIcon />} onClick={() => go(path, 'paint')}>
              {t.hideAnother(left)}
            </Quiet>
          )}
        </div>
        <SupportNote />
      </div>
    )
  }

  if (!taking) {
    const why = view.open
      ? `${t.tooLate} ${t.isFinding(view.name, view.count)}`
      : view.closed
        ? t.hasStopped(view.name)
        : left === 0 && !full
          ? t.allYours(view.name, huntDay(view.holiday))
          : t.noRoom
    return (
      <div class="step" key="shut">
        <Title>{garden}</Title>
        <p role="status">{view.open && view.count === 0 ? t.tooLate : why}</p>
        <Link to="/new" class="primary">
          {t.makeYourOwn}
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
          {t.hiddenSoFar(view.count)}
        </p>
        <p>
          {t.invite(view.name, huntDay(view.holiday))} {t.youCanHide(left, !!view.mine)}
        </p>
      </div>
      <Primary onClick={() => go(path, 'paint')}>{t.hideAnEgg}</Primary>
    </div>
  )
}

const BackButton = () => (
  <Quiet class="back" icon={<BackIcon />} onClick={() => history.back()}>
    {t.back}
  </Quiet>
)

function Paint({ style, onChange, onNext }: { style: EggStyle; onChange: (style: EggStyle) => void; onNext: () => void }) {
  const [tab, setTab] = useState<Tab>('pattern')
  const names: Record<Tab, string> = { pattern: t.pattern, base: t.eggColour, mark: t.patternColour }
  return (
    <div class="step" key="paint">
      <Title>{t.paintTitle}</Title>
      <Tabs label={t.eggParts} tabs={(['pattern', 'base', 'mark'] as const).map((value) => ({ value, label: names[value] }))} value={tab} onChange={setTab}>
        <div class="tall">
          {tab === 'pattern' ? (
            <Choices
              key="pattern"
              legend={names.pattern}
              columns={5}
              options={EGG_PATTERNS.map((value) => ({
                value,
                label: t.patterns[value],
                picture: <EggMark style={{ ...style, pattern: value }} size={32} />,
              }))}
              value={style.pattern}
              onChange={(pattern) => onChange({ ...style, pattern })}
            />
          ) : (
            <Choices
              key={tab}
              legend={names[tab]}
              columns={6}
              options={COLOURS.map((value) => ({ value, label: t.colours[value], swatch: EGG_COLOURS[value] }))}
              value={style[tab]}
              onChange={(colour) => onChange(repaint(style, { [tab]: colour }))}
            />
          )}
        </div>
      </Tabs>
      <div class="row">
        <Primary onClick={onNext}>{t.next}</Primary>
        <Quiet icon={<ShuffleIcon />} onClick={() => onChange(surprise(style))}>
          {t.surprise}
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
      <Title>{t.writeTitle}</Title>
      <Trouble>{error}</Trouble>
      <Field
        label={t.yourName}
        value={draft.from}
        max={LIMITS.from}
        error={fromError}
        autoComplete="given-name"
        enterKeyHint="next"
        onChange={(from) => onChange({ from })}
      />
      <Field
        label={t.yourNote}
        value={draft.message}
        max={LIMITS.message}
        lines={3}
        error={messageError}
        hint={t.noteHint(name, day)}
        onChange={(message) => onChange({ message })}
      />
      <div class="row">
        <Primary type="submit">{t.next}</Primary>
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
      setError(t.notLoaded)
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
      <Title>{t.hideTitle}</Title>
      <p role="status">
        {spot
          ? t.goodSpot
          : scene
            ? t.tapSpot
            : t.noSceneSpot}
      </p>
      <Trouble>{error}</Trouble>
      <div class="row first">
        <Primary disabled={!spot} busy={busy} onClick={() => void hide()}>
          {busy ? t.hiding : t.hideHere}
        </Primary>
        <Quiet icon={<PinIcon />} onClick={() => void pickForMe()}>
          {t.pickSpot}
        </Quiet>
        <BackButton />
      </div>
    </div>
  )
}
