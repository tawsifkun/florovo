import { useEffect, useRef, useState } from 'preact/hooks'
import {
  CAPSULE_CASES, FIREWORK_SHAPES, type FireworkStyle, type GiftKind, type GiftStyle, LANTERN_FORMS, LANTERN_PATTERNS, type LanternStyle,
  type NewGift, type Paper, PAPERS, type Spark, SPARKS, type Styles, TOWN_LIMITS, type TownView,
} from '../../../shared/newyear'
import { roomFor } from '../../../shared/newyear-rules'
import { ApiError, messageOf } from '../../api'
import { t } from '../../lang'
import { Choices, Field, focusFirstProblem, Primary, Quiet, Tabs, Title, Trouble } from '../../ui/bits'
import { HintIcon, PlusIcon, ShuffleIcon } from '../../ui/icons'
import { go } from '../../ui/router'
import { useDraft } from '../../ui/store'
import { townApi } from '../api'
import { w } from '../lang'
import { playNight } from '../sound'
import { plant, usePreview, useStage } from '../stage'
import { BackButton, checked } from './bits'
import { CapsuleMark, FireworkMark, LanternMark, SparkMark } from './icons'

const SPARK_NAMES = Object.keys(SPARKS) as Spark[]
const PAPER_NAMES = Object.keys(PAPERS) as Paper[]
const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!

/** Never the same shape or the same main colour as before. */
function anyFirework(before?: FireworkStyle): FireworkStyle {
  const other = <T,>(list: readonly T[], not?: T) => any(list.filter((one) => one !== not))
  const main = other(SPARK_NAMES, before?.main)
  return { shape: other(FIREWORK_SHAPES, before?.shape), main, second: other(SPARK_NAMES, main) }
}
function anyLantern(before?: LanternStyle): LanternStyle {
  for (;;) {
    const style = { form: any(LANTERN_FORMS), pattern: any(LANTERN_PATTERNS), paper: any(PAPER_NAMES) }
    if (style.form !== before?.form && style.paper !== before?.paper) return style
  }
}

/** The firework someone starts from is a different one for everybody, so a sky isn't full of the same. */
type Draft = Styles & { from: string; wish: string; prediction: string }
const fresh = (): Draft => ({ firework: anyFirework(), lantern: anyLantern(), capsule: { case: any(CAPSULE_CASES) }, from: '', wish: '', prediction: '' })

type SendProps = {
  view: TownView
  /** `firework`, `firework-write` or `firework-sent`, and the same for the other two. */
  step: string
  /** The owner's, who can bury predictions of their own. */
  ownerKey?: string
  refresh: () => Promise<void>
  update: (part: Partial<TownView>) => void
}

/** Choosing, writing and sending one gift. */
export function SendGift({ view, step, ownerKey, refresh, update }: SendProps) {
  const suggested = fresh()
  if (view.look.shape) suggested.firework.shape = view.look.shape
  if (view.look.spark) {
    suggested.firework.main = view.look.spark
    if (suggested.firework.second === view.look.spark) suggested.firework.second = view.look.spark === 'gold' ? 'ice' : 'gold'
  }
  if (view.look.paper) suggested.lantern.paper = view.look.paper
  const [draft, change] = useDraft<Draft>(`gift-${view.id}`, suggested)
  const [error, setError] = useState('')
  const kind = step.split('-')[0] as GiftKind
  const writing = step.endsWith('-write')
  const path = `/newyear/t/${view.id}`
  const gift = { kind, style: draft[kind] } as GiftStyle
  usePreview(gift)

  if (writing) {
    return (
      <Write
        view={view}
        gift={gift}
        draft={draft}
        ownerKey={ownerKey}
        error={error}
        setError={setError}
        onChange={change}
        onRefused={() => void refresh()}
        onSent={(next) => {
          change({ ...(kind === 'capsule' ? { prediction: '' } : { wish: '' }), ...(kind === 'firework' && { firework: anyFirework(draft.firework) }) })
          update(next)
          if (ownerKey) void refresh()
          go(path, `${kind}-sent`, true)
        }}
      />
    )
  }
  const onNext = () => go(path, `${kind}-write`)
  if (kind === 'firework') return <PickFirework style={draft.firework} onChange={(firework) => change({ firework })} onNext={onNext} />
  if (kind === 'lantern') return <PickLantern style={draft.lantern} onChange={(lantern) => change({ lantern })} onNext={onNext} />
  return (
    <div class="step" key="capsule">
      <Title>{w.chooseCapsule}</Title>
      <p>{ownerKey ? w.ownCapsuleBody : w.capsuleBody(view.name)}</p>
      <Choices
        legend={w.capsuleKind}
        options={CAPSULE_CASES.map((value) => ({ value, label: w.cases[value], picture: <CapsuleMark style={{ case: value }} size={46} /> }))}
        value={draft.capsule.case}
        onChange={(value) => change({ capsule: { case: value } })}
      />
      <div class="row">
        <Primary onClick={onNext}>{t.next}</Primary>
        <BackButton />
      </div>
    </div>
  )
}

type PickProps<T> = { style: T; onChange: (style: T) => void; onNext: () => void }
const PickRow = ({ onNext, onSurprise }: { onNext: () => void; onSurprise: () => void }) => (
  <div class="row three">
    <Primary onClick={onNext}>{t.next}</Primary>
    <Quiet icon={<ShuffleIcon />} onClick={onSurprise}>
      {t.surprise}
    </Quiet>
    <BackButton />
  </div>
)

function PickFirework({ style, onChange, onNext }: PickProps<FireworkStyle>) {
  const [tab, setTab] = useState<keyof FireworkStyle>('shape')
  const names = { shape: w.shape, main: w.colour, second: w.secondColour }
  return (
    <div class="step" key="firework">
      <Title>{w.chooseFirework}</Title>
      <Tabs label={w.fireworkParts} tabs={(['shape', 'main', 'second'] as const).map((value) => ({ value, label: names[value] }))} value={tab} onChange={setTab}>
        <div class="tall">
          {tab === 'shape' ? (
            <Choices
              key="shape"
              legend={names.shape}
              columns={5}
              options={FIREWORK_SHAPES.map((value) => ({ value, label: w.shapes[value], picture: <FireworkMark style={{ ...style, shape: value }} size={44} /> }))}
              value={style.shape}
              onChange={(shape) => onChange({ ...style, shape })}
            />
          ) : (
            <Choices
              key={tab}
              legend={names[tab]}
              columns={6}
              options={SPARK_NAMES.map((value) => ({ value, label: w.sparks[value], picture: <SparkMark colour={value} /> }))}
              value={style[tab]}
              onChange={(colour) => onChange({ ...style, [tab]: colour })}
            />
          )}
        </div>
      </Tabs>
      <PickRow onNext={onNext} onSurprise={() => onChange(anyFirework(style))} />
    </div>
  )
}

function PickLantern({ style, onChange, onNext }: PickProps<LanternStyle>) {
  const [tab, setTab] = useState<keyof LanternStyle>('form')
  const names = { form: w.shape, pattern: w.pattern, paper: w.paper }
  return (
    <div class="step" key="lantern">
      <Title>{w.chooseLantern}</Title>
      <Tabs label={w.lanternParts} tabs={(['form', 'pattern', 'paper'] as const).map((value) => ({ value, label: names[value] }))} value={tab} onChange={setTab}>
        <div class="tall">
          {tab === 'form' && (
            <Choices
              key="form"
              legend={names.form}
              options={LANTERN_FORMS.map((value) => ({ value, label: w.forms[value], picture: <LanternMark style={{ ...style, form: value }} size={52} /> }))}
              value={style.form}
              onChange={(form) => onChange({ ...style, form })}
            />
          )}
          {tab === 'pattern' && (
            <Choices
              key="pattern"
              legend={names.pattern}
              options={LANTERN_PATTERNS.map((value) => ({ value, label: w.patterns[value], picture: <LanternMark style={{ ...style, pattern: value }} size={48} /> }))}
              value={style.pattern}
              onChange={(pattern) => onChange({ ...style, pattern })}
            />
          )}
          {tab === 'paper' && (
            <Choices
              key="paper"
              legend={names.paper}
              columns={4}
              options={PAPER_NAMES.map((value) => ({ value, label: w.papers[value], swatch: `radial-gradient(circle at 50% 64%, #fffdf0, ${PAPERS[value]} 62%)` }))}
              value={style.paper}
              onChange={(paper) => onChange({ ...style, paper })}
            />
          )}
        </div>
      </Tabs>
      <PickRow onNext={onNext} onSurprise={() => onChange(anyLantern(style))} />
    </div>
  )
}

type WriteProps = {
  view: TownView
  gift: GiftStyle
  draft: Draft
  ownerKey?: string
  error: string
  setError: (error: string) => void
  onChange: (part: Partial<Draft>) => void
  /** The town no longer takes this, so the page has to say so. */
  onRefused: () => void
  onSent: (next: Partial<TownView>) => void
}
/** Reasons that change what the page should offer, rather than what was typed. */
const SHUT = ['open', 'closed', 'full', 'enough', 'too_late', 'not_found', 'locked']

function Write({ view, gift, draft, ownerKey, error, setError, onChange, onRefused, onSent }: WriteProps) {
  const { scene } = useStage()
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const capsule = gift.kind === 'capsule'
  const typed = capsule ? draft.prediction : draft.wish
  const max = roomFor(gift.kind)
  const write = (text: string) => {
    setError('')
    onChange(capsule ? { prediction: text } : { wish: text })
  }
  useEffect(() => setError(''), [gift.kind])

  // Beginnings to borrow. They step aside as soon as someone has words of their own.
  const ideas = ownerKey ? w.ownIdeas : capsule ? w.predictionIdeas : w.wishIdeas
  const borrowed = ideas.findIndex((idea) => idea.trim() === typed.trim())
  const turn = useRef(borrowed)
  const giveIdea = () => {
    turn.current = (turn.current + 1) % ideas.length
    write(ideas[turn.current]!)
    requestAnimationFrame(() => {
      const area = form.current?.querySelector('textarea')
      area?.focus()
      area?.setSelectionRange(area.value.length, area.value.length)
    })
  }

  const from = ownerKey ? { text: view.name, error: '' } : checked(draft.from, TOWN_LIMITS.from, w.noName)
  const words = checked(typed, max, capsule ? w.noPrediction : w.noWish, true)
  if (!words.error && borrowed >= 0) words.error = w.unfinished

  const send = async () => {
    setTried(true)
    setError('')
    if (from.error || words.error) return void focusFirstProblem(form.current)
    setBusy(true)
    try {
      const { counts, left } = await townApi.send(view.id, { ...gift, from: from.text, message: words.text } as NewGift, ownerKey)
      playNight('send')
      plant(scene, view.id, gift, counts)
      onSent({ counts, left })
    } catch (problem) {
      setBusy(false)
      setError(messageOf(problem))
      if (problem instanceof ApiError && SHUT.includes(problem.code ?? '')) onRefused()
    }
  }

  return (
    <form
      ref={form}
      class="step"
      key="write"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) void send()
      }}
    >
      <Title>{capsule ? w.writePrediction : w.writeWish}</Title>
      <Trouble>{error}</Trouble>
      {!ownerKey && (
        <Field
          label={t.yourName}
          value={draft.from}
          max={TOWN_LIMITS.from}
          error={tried ? from.error : ''}
          autoComplete="given-name"
          enterKeyHint="next"
          onChange={(from) => {
            setError('')
            onChange({ from })
          }}
        />
      )}
      <div class="with-idea">
        <Field
          label={capsule ? w.yourPrediction : w.yourWish}
          value={typed}
          max={max}
          lines={3}
          error={tried ? words.error : ''}
          hint={ownerKey ? undefined : (capsule ? w.predictionHint : w.wishHint)(view.name)}
          onChange={write}
        />
        {(!typed.trim() || borrowed >= 0) && (
          <Quiet class="small idea" icon={<HintIcon />} onClick={giveIdea}>
            {borrowed >= 0 ? w.anotherIdea : w.needIdea}
          </Quiet>
        )}
      </div>
      <div class="row">
        <Primary type="submit" busy={busy}>
          {capsule ? (busy ? w.burying : w.bury) : busy ? t.sending : w.send}
        </Primary>
        <BackButton />
      </div>
    </form>
  )
}

/** Once it has been sent. What comes after the words depends on who sent it. */
export function OwnSent({ view }: { view: TownView }) {
  const path = `/newyear/t/${view.id}`
  const left = view.left.capsules
  return (
    <div class="step" key="sent">
      <Title>{w.sentCapsule}</Title>
      <p>{w.ownSentBody(left)}</p>
      <div class="row">
        <Primary onClick={() => go(path, '', true)}>{w.backToTown}</Primary>
        {left > 0 && (
          <Quiet icon={<PlusIcon />} onClick={() => go(path, 'capsule')}>
            {w.buryAnother(left)}
          </Quiet>
        )}
      </div>
    </div>
  )
}
