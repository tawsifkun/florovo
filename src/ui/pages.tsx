import { useEffect, useRef, useState } from 'preact/hooks'
import { DEFAULT_LOOK, type Egg, HOLIDAYS, type Holiday, LIMITS, type Look, type LookKey, LOOKS, SITE } from '../../shared/garden'
import { cleanText } from '../../shared/rules'
import { api, messageOf } from '../api'
import { lang, t } from '../lang'
import { type Choice, Choices, Field, focusFirstProblem, Primary, Quiet, refusal, Tabs, Title, Trouble } from './bits'
import { Hunt } from './hunt'
import { BackIcon, BowlMark, GLAZES, HeartIcon, KeyIcon, PlusIcon, SearchIcon, ShuffleIcon } from './icons'
import { go, Link } from './router'
import { sampleEggs } from './samples'
import { play } from '../sound'
import { firstTime, useLook, useStage } from './stage'
import { myGardens, saveGarden, useDraft } from './store'
import { openSupport, SupportNote } from './support'

/** The main button: into the garden someone already has, or on to making their first. */
function MyGarden() {
  const [garden, ...more] = myGardens()
  return garden ? (
    <Link to={`/g/${garden.id}`} class="primary">
      {t.goTo(more.length ? garden.name : '')}
    </Link>
  ) : (
    <Link to="/new" class="primary">
      {t.makeMine}
    </Link>
  )
}

export function Home({ step }: { step: string }) {
  const { scene } = useStage()
  const mine = myGardens()
  useLook(DEFAULT_LOOK)
  useEffect(() => {
    document.title = t.headline
  }, [lang])
  useEffect(() => {
    if (!scene) return
    let gone = false
    void sampleEggs(5).then((eggs) => gone || scene.setEggs(eggs, firstTime('home')))
    return () => {
      gone = true
      scene.setEggs([])
    }
  }, [scene])
  return (
    <div class="step">
      <Title big>
        <span>{t.hero[0]}</span> <span>{t.hero[1]}</span>
      </Title>
      <p role="status" class={step === 'deleted' ? 'strong' : 'hidden'}>
        {step === 'deleted' ? t.deleted : ''}
      </p>
      <p>
        {mine.length && step !== 'deleted'
          ? t.welcome(mine.length)
          : t.pitch}
      </p>
      <MyGarden />
      {mine.slice(1).map((garden) => (
        <Link key={garden.id} to={`/g/${garden.id}`} class="quiet">
          {t.goTo(garden.name)}
        </Link>
      ))}
      <div class="tiles fit">
        {mine.length > 0 && (
          <Link to="/new" class="quiet">
            <PlusIcon />
            {t.makeAnother}
          </Link>
        )}
        <Link to="/try" class="quiet">
          <SearchIcon />
          {mine.length ? t.tryHunt : t.tryFirst}
        </Link>
        <Link to="/visit" class="quiet">
          <KeyIcon />
          {t.haveCodes}
        </Link>
        {/* On a phone the whole note would cover the garden, so there it is behind this button. */}
        <Quiet icon={<HeartIcon />} class="heart narrow" onClick={() => openSupport()}>
          {t.support}
        </Quiet>
      </div>
      <SupportNote class="wide" />
    </div>
  )
}

const TABS = ['tree', 'flowers', 'bowl', 'visitor', 'extra', 'sky'] as const
type Tab = (typeof TABS)[number]

const SKIES: Record<Look['sky'], string> = {
  morning: 'linear-gradient(#cfe3ea, #f7ecd6)', noon: 'linear-gradient(#a9d3e6, #e6f1ea)', dusk: 'linear-gradient(#e8b4a4, #f7e2c4)',
  moonlit: 'linear-gradient(#1c2948, #4a5a86)', lavender: 'linear-gradient(#cdbfe6, #f6e3ea)', rain: 'linear-gradient(#b9c7cf, #dfe5e2)',
}
const choices = <T extends string>(values: readonly T[], labels: Record<T, string>, more?: (value: T) => Partial<Choice<T>>): Choice<T>[] =>
  values.map((value) => ({ value, label: labels[value], ...more?.(value) }))

function Options({ tab, look, onChange }: { tab: Tab; look: Look; onChange: (part: Partial<Look>) => void }) {
  if (tab === 'bowl') {
    return (
      <div class="pair">
        <Choices
          legend={t.glaze}
          strip
          columns={5}
          options={choices(LOOKS.bowl, t.looks.bowl, (value) => ({ swatch: GLAZES[value].glaze }))}
          value={look.bowl}
          onChange={(bowl) => onChange({ bowl })}
        />
        <Choices
          legend={t.decoration}
          options={choices(LOOKS.paint, t.looks.paint, (value) => ({ picture: <BowlMark bowl={look.bowl} paint={value} /> }))}
          value={look.paint}
          onChange={(paint) => onChange({ paint })}
        />
      </div>
    )
  }
  if (tab === 'sky') {
    return (
      <Choices
        legend={t.parts.sky}
        columns={3}
        options={choices(LOOKS.sky, t.looks.sky, (value) => ({ swatch: SKIES[value] }))}
        value={look.sky}
        onChange={(sky) => onChange({ sky })}
      />
    )
  }
  return (
    <Choices<string>
      legend={t.parts[tab]}
      options={choices<string>(LOOKS[tab], t.looks[tab])}
      value={look[tab]}
      onChange={(value) => onChange({ [tab]: value })}
    />
  )
}

function shuffled(before: Look): Look {
  const pick = <K extends LookKey>(key: K) => LOOKS[key][Math.floor(Math.random() * LOOKS[key].length)] as Look[K]
  for (;;) {
    const look: Look = {
      tree: pick('tree'), flowers: pick('flowers'), bowl: pick('bowl'), paint: pick('paint'),
      visitor: pick('visitor'), extra: pick('extra'), sky: pick('sky'),
    }
    if ((Object.keys(look) as LookKey[]).filter((key) => look[key] !== before[key]).length > 3) return look
  }
}

/** Everything about a garden's look, in tabs. */
export function LookTabs({ look, onChange }: { look: Look; onChange: (look: Look) => void }) {
  const [tab, setTab] = useState<Tab>('tree')
  return (
    <Tabs label={t.gardenParts} tabs={TABS.map((value) => ({ value, label: t.parts[value] }))} value={tab} onChange={setTab}>
      <div class="tall">
        <Options key={tab} tab={tab} look={look} onChange={(part) => onChange({ ...look, ...part })} />
      </div>
    </Tabs>
  )
}

/** The value once it has stopped changing for a moment. */
function useSettled<T>(value: T, ms: number) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

/** Days that have already come can't be picked. */
const holidays = () => {
  const all = Object.keys(HOLIDAYS) as Holiday[]
  const ahead = all.filter((day) => Date.parse(`${HOLIDAYS[day].date}T00:00:00`) > Date.now())
  return ahead.length ? ahead : all
}

export function Create({ step }: { step: string }) {
  const days = holidays()
  const [draft, change, clear] = useDraft('garden', { look: DEFAULT_LOOK, name: '', holiday: days[0]! })
  // A draft saved by an older version may lack the newer choices.
  const look: Look = { ...DEFAULT_LOOK, ...draft.look }
  const [nameError, setNameError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  useLook(look, useSettled(cleanText(draft.name, LIMITS.name), 250))
  useEffect(() => {
    document.title = `${t.makeAGarden} · ${SITE}`
  }, [lang])

  if (step !== 'name') {
    return (
      <div class="step" key="look">
        <Title>{t.plant}</Title>
        <LookTabs look={look} onChange={(look) => change({ look })} />
        <div class="row">
          <Primary onClick={() => go('/new', 'name')}>{t.next}</Primary>
          <Quiet icon={<ShuffleIcon />} onClick={() => change({ look: shuffled(look) })}>
            {t.surprise}
          </Quiet>
        </div>
      </div>
    )
  }

  const create = async () => {
    const name = cleanText(draft.name, LIMITS.name)
    const problem = name ? refusal(name) : t.nameMissing
    setNameError(problem)
    setError('')
    if (problem) return void focusFirstProblem(form.current)
    setBusy(true)
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      const { id, key } = await api.create({ name, look, tz, holiday: draft.holiday })
      saveGarden({ id, key, name })
      clear()
      play('sent')
      go(`/g/${id}`, 'codes', true)
    } catch (problem) {
      setError(messageOf(problem))
      setBusy(false)
    }
  }

  return (
    <form
      ref={form}
      class="step"
      key="name"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) void create()
      }}
    >
      <Title>{t.whoseGarden}</Title>
      <Field
        label={t.yourName}
        value={draft.name}
        max={LIMITS.name}
        error={nameError}
        autoComplete="given-name"
        enterKeyHint="done"
        onChange={(name) => {
          change({ name })
          setNameError('')
        }}
      />
      <Choices
        legend={t.huntDay}
        showLegend
        options={days.map((value) => ({ value, label: t.holidays[value] }))}
        value={draft.holiday}
        onChange={(holiday) => change({ holiday })}
      />
      <Trouble>{error}</Trouble>
      <div class="row">
        <Primary type="submit" busy={busy}>
          {busy ? t.making : t.makeMine}
        </Primary>
        <Quiet class="back" icon={<BackIcon />} onClick={() => history.back()}>
          {t.back}
        </Quiet>
      </div>
    </form>
  )
}

export function Try() {
  const [eggs, setEggs] = useState<Egg[] | null>(null)
  const [error, setError] = useState('')
  useLook(DEFAULT_LOOK)
  useEffect(() => {
    document.title = `${t.tryHunt} · ${SITE}`
    sampleEggs().then(setEggs, () => setError(t.exampleFailed))
  }, [lang])
  if (!eggs) {
    return (
      <div class="step">
        <Title>{t.example}</Title>
        <Trouble>{error}</Trouble>
      </div>
    )
  }
  return (
    <Hunt
      id="try"
      eggs={eggs}
      title={t.example}
      intro={t.exampleIntro}
      end={() => ({
        title: t.exampleEnd,
        body: (
          <>
            <p>{t.exampleEndBody}</p>
            <MyGarden />
          </>
        ),
      })}
    />
  )
}

export function NotFound() {
  useLook(DEFAULT_LOOK)
  useEffect(() => {
    document.title = `${t.notFound} · ${SITE}`
  }, [lang])
  return (
    <div class="step">
      <Title>{t.noPage}</Title>
      <p>{t.noPageBody}</p>
      <Link to="/" class="primary">
        {t.toStart}
      </Link>
    </div>
  )
}
