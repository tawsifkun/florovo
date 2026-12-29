import { useEffect, useRef, useState } from 'preact/hooks'
import { SITE } from '../../../shared/garden'
import { DEFAULT_TOWN, TOWN_LIMITS, TOWN_LOOKS, type TownLook, type TownLookKey, FIREWORK_SHAPES, SPARKS, PAPERS, type TownDetails } from '../../../shared/newyear'
import { cleanText } from '../../../shared/rules'
import { messageOf } from '../../api'
import { lang, t } from '../../lang'
import { play } from '../../sound'
import { type Choice, Choices, Field, focusFirstProblem, Primary, Quiet, Tabs, Title, Trouble } from '../../ui/bits'
import { GLAZES, ShuffleIcon } from '../../ui/icons'
import { go } from '../../ui/router'
import { useDraft } from '../../ui/store'
import { townApi } from '../api'
import { w } from '../lang'
import { useTownLook, useWaiting } from '../stage'
import { saveTown } from '../store'
import { BackButton, checked } from './bits'
import { myCity, myMidnight, myZone } from './clock'
import { Home } from './home'
import { BowlMark, SkyMark } from './icons'

const TABS = ['houses', 'tower', 'trees', 'bowl', 'visitor', 'extra', 'sky'] as const
type Tab = (typeof TABS)[number]

const choices = <T extends string>(values: readonly T[], labels: Record<T, string>, more?: (value: T) => Partial<Choice<T>>): Choice<T>[] =>
  values.map((value) => ({ value, label: labels[value], ...more?.(value) }))

function Options({ tab, look, onChange }: { tab: Tab; look: TownLook; onChange: (part: Partial<TownLook>) => void }) {
  if (tab === 'bowl') {
    return (
      <div class="pair">
        <Choices
          legend={t.glaze}
          strip
          columns={5}
          options={choices(TOWN_LOOKS.bowl, w.looks.bowl, (value) => ({ swatch: GLAZES[value].glaze }))}
          value={look.bowl}
          onChange={(bowl) => onChange({ bowl })}
        />
        <Choices
          legend={t.decoration}
          options={choices(TOWN_LOOKS.paint, w.looks.paint, (value) => ({ picture: <BowlMark bowl={look.bowl} paint={value} /> }))}
          value={look.paint}
          onChange={(paint) => onChange({ paint })}
        />
      </div>
    )
  }
  if (tab === 'sky') {
    return (
      <Choices
        legend={w.parts.sky}
        options={choices(TOWN_LOOKS.sky, w.looks.sky, (value) => ({ picture: <SkyMark sky={value} /> }))}
        value={look.sky}
        onChange={(sky) => onChange({ sky })}
      />
    )
  }
  return (
    <Choices<string>
      legend={w.parts[tab]}
      options={choices<string>(TOWN_LOOKS[tab], w.looks[tab])}
      value={look[tab]}
      onChange={(value) => onChange({ [tab]: value })}
    />
  )
}

function shuffled(before: TownLook): TownLook {
  const pick = <K extends TownLookKey>(key: K) => TOWN_LOOKS[key][Math.floor(Math.random() * TOWN_LOOKS[key].length)] as TownLook[K]
  for (;;) {
    const look: TownLook = {
      houses: pick('houses'), tower: pick('tower'), trees: pick('trees'), bowl: pick('bowl'),
      paint: pick('paint'), visitor: pick('visitor'), extra: pick('extra'), sky: pick('sky'),
    }
    if ((Object.keys(look) as TownLookKey[]).filter((key) => look[key] !== before[key]).length > 4) return look
  }
}

/** Everything about a town's look, in tabs. */
export function LookTabs({ look, onChange }: { look: TownLook; onChange: (look: TownLook) => void }) {
  const [tab, setTab] = useState<Tab>('houses')
  return (
    <>
    <Tabs label={w.townParts} tabs={TABS.map((value) => ({ value, label: w.parts[value] }))} value={tab} onChange={setTab}>
      <div class="tall">
        <Options key={tab} tab={tab} look={look} onChange={(part) => onChange({ ...look, ...part })} />
      </div>
    </Tabs>
    <Details look={look} onChange={onChange} />
    </>
  )
}

function Details({ look, onChange }: { look: TownLook; onChange: (look: TownLook) => void }) {
  const labels = {
    en: ['More colours & weather', 'Default', 'Light', 'Dusk', 'Late night', 'Snow', 'Off', 'Light snow', 'Heavy snow', 'Houses', 'Rose', 'Mint', 'Blue', 'String lights', 'Festive', 'Ice', 'Lanterns', 'Fireworks', 'Gift defaults · friends can change them'],
    es: ['Colores y clima', 'Normal', 'Luz', 'Atardecer', 'Noche', 'Nieve', 'Sin nieve', 'Suave', 'Intensa', 'Casas', 'Rosa', 'Menta', 'Azul', 'Luces', 'Fiesta', 'Hielo', 'Faroles', 'Fuegos', 'Sugerencias para tus amigos'],
    pt: ['Cores e clima', 'Padrão', 'Luz', 'Entardecer', 'Noite', 'Neve', 'Sem neve', 'Leve', 'Forte', 'Casas', 'Rosa', 'Menta', 'Azul', 'Luzes', 'Festa', 'Gelo', 'Lanternas', 'Fogos', 'Sugestões para seus amigos'],
  }[lang]
  const option = (key: keyof TownDetails, title: string, list: readonly string[], names: readonly string[]) =>
    <label>{title}<select value={look[key] ?? ''} onChange={e => {
      const next = { ...look }, value = e.currentTarget.value
      if (!value) delete next[key]
      else Object.assign(next, { [key]: value })
      onChange(next)
    }}>
      <option value="">{labels[1]}</option>
      {list.map((v, i) => <option key={v} value={v}>{names[i]}</option>)}
    </select></label>
  return <details class="town-more"><summary>{labels[0]}</summary>
    <div>
      {option('time', labels[2]!, ['dusk','late'], labels.slice(3))}
      {option('snow', labels[5]!, ['none','light','heavy'], labels.slice(6))}
      {option('walls', labels[9]!, ['rose','jade','blue'], labels.slice(10))}
      {option('bulbs', labels[13]!, ['festive','ice'], labels.slice(14))}
      <small>{labels[18]}</small>
      {option('paper', labels[16]!, Object.keys(PAPERS), Object.keys(PAPERS).map(k => w.papers[k as keyof typeof PAPERS]))}
      {option('spark', labels[17]!, Object.keys(SPARKS), Object.keys(SPARKS).map(k => w.sparks[k as keyof typeof SPARKS]))}
      {option('shape', w.shape, FIREWORK_SHAPES, FIREWORK_SHAPES.map(k => w.shapes[k]))}
    </div>
  </details>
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

/** A town needs a midnight to wait for. Once it has gone by, the front page says what comes next. */
export const Create = ({ step }: { step: string }) => (Date.now() >= myMidnight() ? <Home step="" /> : <Build step={step} />)

function Build({ step }: { step: string }) {
  const [draft, change, clear] = useDraft('town', { look: DEFAULT_TOWN, name: '' })
  // A draft saved by an older version may lack the newer choices.
  const look: TownLook = { ...DEFAULT_TOWN, ...draft.look }
  const [nameError, setNameError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  useTownLook(look, useSettled(cleanText(draft.name, TOWN_LIMITS.name), 250))
  useWaiting('new')
  useEffect(() => {
    document.title = `${w.makeATown} · ${SITE}`
  }, [lang])

  if (step !== 'name') {
    return (
      <div class="step" key="look">
        <Title>{w.build}</Title>
        <LookTabs look={look} onChange={(look) => change({ look })} />
        <div class="row">
          <Primary onClick={() => go('/newyear/new', 'name')}>{t.next}</Primary>
          <Quiet icon={<ShuffleIcon />} onClick={() => change({ look: shuffled(look) })}>
            {t.surprise}
          </Quiet>
        </div>
      </div>
    )
  }

  const create = async () => {
    const { text: name, error: problem } = checked(draft.name, TOWN_LIMITS.name, w.nameMissing)
    setNameError(problem)
    setError('')
    if (problem) return void focusFirstProblem(form.current)
    setBusy(true)
    try {
      const { id, key } = await townApi.create({ name, look, tz: myZone() })
      saveTown({ id, key, name })
      clear()
      play('sent')
      go(`/newyear/t/${id}`, 'codes', true)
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
      <Title>{w.whoseTown}</Title>
      <Field
        label={t.yourName}
        value={draft.name}
        max={TOWN_LIMITS.name}
        error={nameError}
        hint={w.startsAt(myCity())}
        autoComplete="given-name"
        enterKeyHint="done"
        onChange={(name) => {
          change({ name })
          setNameError('')
        }}
      />
      <Trouble>{error}</Trouble>
      <div class="row">
        <Primary type="submit" busy={busy}>
          {busy ? w.building : w.makeMine}
        </Primary>
        <BackButton />
      </div>
    </form>
  )
}
