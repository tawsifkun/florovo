import { useEffect, useRef, useState } from 'preact/hooks'
import { DEFAULT_LOOK, type Egg, HEADLINE, HOLIDAYS, type Holiday, LIMITS, type Look, type LookKey, LOOKS, SITE } from '../../shared/garden'
import { cleanText, textProblem } from '../../shared/rules'
import { api, messageOf } from '../api'
import { type Choice, Choices, Field, focusFirstProblem, Primary, Quiet, Tabs, Title, Trouble } from './bits'
import { Hunt } from './hunt'
import { BackIcon, BowlMark, GLAZES, ShuffleIcon } from './icons'
import { go, Link } from './router'
import { sampleEggs } from './samples'
import { play } from '../sound'
import { firstTime, useLook, useStage } from './stage'
import { myGardens, saveGarden, useDraft } from './store'
import { whose } from './words'

const gardenOf = (name: string) => (name ? `${whose(name)} garden` : 'my garden')

/** The main button: into the garden someone already has, or on to making their first. */
function MyGarden() {
  const [garden, ...more] = myGardens()
  return garden ? (
    <Link to={`/g/${garden.id}`} class="primary">
      Go to {more.length ? gardenOf(garden.name) : 'my garden'}
    </Link>
  ) : (
    <Link to="/new" class="primary">
      Make my garden
    </Link>
  )
}

export function Home({ step }: { step: string }) {
  const { scene } = useStage()
  const mine = myGardens()
  useLook(DEFAULT_LOOK)
  useEffect(() => {
    document.title = HEADLINE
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
        <span>Your friends hide eggs.</span> <span>You go and find them.</span>
      </Title>
      <p role="status" class={step === 'deleted' ? 'strong' : 'hidden'}>
        {step === 'deleted' ? 'Your garden and everything in it has been deleted.' : ''}
      </p>
      <p>
        {mine.length && step !== 'deleted'
          ? `Welcome back. ${mine.length > 1 ? 'Your gardens are' : 'Your garden is'} right where you left ${mine.length > 1 ? 'them' : 'it'}.`
          : 'Make a tiny garden, share the link, and open the notes inside the eggs on Easter morning.'}
      </p>
      <div class="row">
        <MyGarden />
        {mine.length ? (
          <Link to="/new" class="quiet">
            Make another
          </Link>
        ) : (
          <Link to="/try" class="quiet">
            Try a hunt first
          </Link>
        )}
      </div>
      {mine.slice(1).map((garden) => (
        <Link key={garden.id} to={`/g/${garden.id}`} class="quiet">
          Go to {gardenOf(garden.name)}
        </Link>
      ))}
      <div class="row">
        {mine.length > 0 && (
          <Link to="/try" class="quiet">
            Try a hunt
          </Link>
        )}
        <Link to="/visit" class="quiet">
          I have a garden’s codes
        </Link>
      </div>
    </div>
  )
}

const TABS = [
  { value: 'tree', label: 'Tree' },
  { value: 'flowers', label: 'Flowers' },
  { value: 'bowl', label: 'Bowl' },
  { value: 'visitor', label: 'Visitor' },
  { value: 'extra', label: 'Extra' },
  { value: 'sky', label: 'Sky' },
] as const
type Tab = (typeof TABS)[number]['value']

const SKIES: Record<Look['sky'], string> = {
  morning: 'linear-gradient(#cfe3ea, #f7ecd6)', noon: 'linear-gradient(#a9d3e6, #e6f1ea)', dusk: 'linear-gradient(#e8b4a4, #f7e2c4)',
  moonlit: 'linear-gradient(#1c2948, #4a5a86)', lavender: 'linear-gradient(#cdbfe6, #f6e3ea)', rain: 'linear-gradient(#b9c7cf, #dfe5e2)',
}
export const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1)
const labelOf = (value: string) => (value === 'none' ? 'Nothing' : capital(value))
const choices = <T extends string>(values: readonly T[], more?: (value: T) => Partial<Choice<T>>): Choice<T>[] =>
  values.map((value) => ({ value, label: labelOf(value), ...more?.(value) }))

function Options({ tab, look, onChange }: { tab: Tab; look: Look; onChange: (part: Partial<Look>) => void }) {
  if (tab === 'bowl') {
    return (
      <div class="pair">
        <Choices
          legend="Glaze"
          strip
          columns={5}
          options={choices(LOOKS.bowl, (value) => ({ swatch: GLAZES[value].glaze }))}
          value={look.bowl}
          onChange={(bowl) => onChange({ bowl })}
        />
        <Choices
          legend="Painted decoration"
          options={choices(LOOKS.paint, (value) => ({ picture: <BowlMark bowl={look.bowl} paint={value} /> }))}
          value={look.paint}
          onChange={(paint) => onChange({ paint })}
        />
      </div>
    )
  }
  if (tab === 'sky') {
    return (
      <Choices
        legend="Sky"
        columns={3}
        options={choices(LOOKS.sky, (value) => ({ swatch: SKIES[value] }))}
        value={look.sky}
        onChange={(sky) => onChange({ sky })}
      />
    )
  }
  return (
    <Choices<string>
      legend={capital(tab)}
      options={choices<string>(LOOKS[tab])}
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
    <Tabs label="Parts of the garden" tabs={TABS} value={tab} onChange={setTab}>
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
    document.title = `Make a garden · ${SITE}`
  }, [])

  if (step !== 'name') {
    return (
      <div class="step" key="look">
        <Title>Plant your garden</Title>
        <LookTabs look={look} onChange={(look) => change({ look })} />
        <div class="row">
          <Primary onClick={() => go('/new', 'name')}>Next</Primary>
          <Quiet icon={<ShuffleIcon />} onClick={() => change({ look: shuffled(look) })}>
            Surprise me
          </Quiet>
        </div>
      </div>
    )
  }

  const create = async () => {
    const name = cleanText(draft.name, LIMITS.name)
    const problem = name ? (textProblem(name) ?? '') : 'Add a name so friends know whose garden it is.'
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
      <Title>Whose garden is it?</Title>
      <Field
        label="Your name"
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
        legend="Hunt day"
        showLegend
        options={days.map((value) => ({ value, label: HOLIDAYS[value].label }))}
        value={draft.holiday}
        onChange={(holiday) => change({ holiday })}
      />
      <Trouble>{error}</Trouble>
      <div class="row">
        <Primary type="submit" busy={busy}>
          {busy ? 'Making it…' : 'Make my garden'}
        </Primary>
        <Quiet icon={<BackIcon />} onClick={() => history.back()}>
          Back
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
    document.title = `Try a hunt · ${SITE}`
    sampleEggs().then(setEggs, () => setError('The example didn’t load. Check your connection and reload the page.'))
  }, [])
  if (!eggs) {
    return (
      <div class="step">
        <Title>An example hunt</Title>
        <Trouble>{error}</Trouble>
      </div>
    )
  }
  return (
    <Hunt
      id="try"
      eggs={eggs}
      title="An example hunt"
      intro="Six made-up friends hid an egg each. Turn the garden and tap the ones you spot."
      end={() => ({
        title: 'You found all six',
        body: (
          <>
            <p>Those friends were made up. Yours will write better notes.</p>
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
    document.title = `Page not found · ${SITE}`
  }, [])
  return (
    <div class="step">
      <Title>There’s no page here</Title>
      <p>The link may be missing a few letters. If a friend sent it, ask them to send it again.</p>
      <Link to="/" class="primary">
        Go to the start
      </Link>
    </div>
  )
}
