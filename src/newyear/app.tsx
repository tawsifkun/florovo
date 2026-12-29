import { useEffect, useRef, useState } from 'preact/hooks'
import { SITE } from '../../shared/garden'
import { isLang, LANGS } from '../../shared/lang'
import { TOWN_SUPPORT_URL } from '../config'
import { lang, t, useLang } from '../lang'
import { primeNight, playNight, unlock } from './sound'
import { setSound, soundOn } from '../sound'
import { Help } from '../ui/help'
import { SoundIcon } from '../ui/icons'
import { Link, usePlace } from '../ui/router'
import { SupportButton, SupportSheet } from '../ui/support'
import { chooseTownLang, w } from './lang'
import { Night, usePhone, StageContext, useInsets, useScene } from './stage'
import { Visit } from './ui/codes'
import { Create } from './ui/create'
import { Home, PhoneHeadline, NotFound } from './ui/home'
import { ratingMark, TownMark } from './ui/icons'
import { NamesLayer } from './ui/names'
import { ShowLayer, usePlaying } from './ui/show'
import { Town } from './ui/town'
import { Try } from './ui/try'

/** The browser's own list, laid invisibly over the two letters, so phones open their native picker. */
function LanguagePicker() {
  const [, redraw] = useState(0)
  return (
    <label class="lang">
      <span aria-hidden="true">{lang}</span>
      <select
        aria-label={t.language}
        value={lang}
        onChange={(event) => {
          const { value } = event.currentTarget
          // If the words can't be fetched, the list goes back to the language still in use.
          if (isLang(value)) chooseTownLang(value).catch(() => redraw((n) => n + 1))
        }}
      >
        {Object.entries(LANGS).map(([value, name]) => (
          <option key={value} value={value} lang={value}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}

function SoundButton() {
  const [sound, showSound] = useState(soundOn)
  return (
    <button
      type="button"
      class="sound"
      aria-label={t.sound}
      title={t.sound}
      aria-pressed={sound}
      onClick={() => {
        setSound(!sound)
        showSound(!sound)
        if (!sound) {
          primeNight()
          void unlock().then(ok => { if (ok) playNight('bell', { gain: .42 }) })
        }
      }}
    >
      <SoundIcon on={sound} />
    </button>
  )
}

export function App() {
  useLang()
  const { path, step } = usePlace()
  const [help, setHelp] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const header = useRef<HTMLElement>(null)
  const area = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const phone = usePhone()
  const stage = useScene(canvas)
  const [clear, setClear] = useState(false)
  useEffect(() => {
    setClear(false)
    const exit = (event: KeyboardEvent) => { if (event.key === 'Escape') setClear(false) }
    addEventListener('keydown', exit)
    return () => removeEventListener('keydown', exit)
  }, [path, step])
  useInsets(stage.scene, header, area, content, clear)
  // During the show there is nothing on the screen but the sky, the town and the wishes.
  const showing = usePlaying() !== null

  const town = /^\/newyear\/t\/([a-z0-9-]+)$/.exec(path)?.[1]
  return (
    <StageContext.Provider value={stage}>
      <Night />
      <canvas ref={canvas} aria-hidden="true" onClick={e => {
        if (clear && !e.defaultPrevented) setClear(false)
      }} />
      {!showing && (town || path === '/newyear') && (!step || step === 'saved' || step.endsWith('-sent')) && (
        <button type="button" class={clear ? 'sound view-eye restore' : 'sound view-eye'}
          aria-label={{en:'Town view', es:'Vista del pueblo', pt:'Vista da cidade'}[lang]}
          aria-pressed={clear} onClick={() => setClear(!clear)}>
          <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true">
            <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.5"/>
          </svg>
        </button>
      )}
      <div class="stage-note" role="status">
        {stage.trouble === 'unsupported' && <p>{w.noScene}</p>}
        {stage.trouble === 'offline' && <p>{w.sceneOffline}</p>}
        {!stage.scene && !stage.trouble && <span class="hidden">{w.loading}</span>}
      </div>
      <div class={phone ? "page phone" : "page"} inert={showing || clear}>
        <header ref={header}>
          <Link to="/newyear" class="wordmark">
            <TownMark />
            {SITE}
          </Link>
          <div class="tools">
            <LanguagePicker />
            {/* The show has a sound button of its own, so this one looks again when it's over. */}
            <SoundButton key={String(showing)} />
            <button type="button" class="quiet" aria-haspopup="dialog" onClick={() => setHelp(true)}>
              {t.howItWorks}
            </button>
          </div>
          {phone && path === '/newyear' && <PhoneHeadline />}
        </header>
        <main ref={area}>
          <div ref={content} class="content">
            {path === '/newyear' ? (
              <Home step={step} />
            ) : path === '/newyear/new' ? (
              <Create step={step} />
            ) : path === '/newyear/try' ? (
              <Try />
            ) : path === '/newyear/visit' ? (
              <Visit />
            ) : town ? (
              <Town key={town} id={town} step={step} />
            ) : (
              <NotFound />
            )}
          </div>
        </main>
        <SupportButton corner />
      </div>
      {!clear && <NamesLayer />}
      <ShowLayer />
      <Help open={help} onClose={() => setHelp(false)} />
      <SupportSheet page="newyear" mark={ratingMark} donate={TOWN_SUPPORT_URL} />
    </StageContext.Provider>
  )
}
