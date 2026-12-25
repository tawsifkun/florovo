import { useRef, useState } from 'preact/hooks'
import { SITE } from '../shared/garden'
import { isLang, LANGS } from '../shared/lang'
import { chooseLang, lang, t, useLang } from './lang'
import { setSound, soundOn } from './sound'
import { Visit } from './ui/codes'
import { Garden } from './ui/garden'
import { Help } from './ui/help'
import { SoundIcon } from './ui/icons'
import { Create, Home, NotFound, Try } from './ui/pages'
import { Link, usePlace } from './ui/router'
import { StageContext, useInsets, useScene } from './ui/stage'
import { SupportButton, SupportSheet } from './ui/support'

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
          if (isLang(value)) chooseLang(value).catch(() => redraw((n) => n + 1))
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

export function App() {
  useLang()
  const { path, step } = usePlace()
  const [help, setHelp] = useState(false)
  const [sound, showSound] = useState(soundOn)
  const canvas = useRef<HTMLCanvasElement>(null)
  const header = useRef<HTMLElement>(null)
  const area = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const stage = useScene(canvas)
  useInsets(stage.scene, header, area, content)

  const garden = /^\/g\/([a-z0-9-]+)$/.exec(path)?.[1]
  return (
    <StageContext.Provider value={stage}>
      <div class="sky" aria-hidden="true">
        <div class="morning" />
        <div class="noon" />
        <div class="dusk" />
        <div class="moonlit" />
        <div class="lavender" />
        <div class="rain" />
      </div>
      <canvas ref={canvas} aria-hidden="true" />
      <div class="stage-note" role="status">
        {stage.trouble === 'unsupported' && <p>{t.noScene}</p>}
        {stage.trouble === 'offline' && <p>{t.sceneOffline}</p>}
        {!stage.scene && !stage.trouble && <span class="hidden">{t.loading}</span>}
      </div>
      <header ref={header}>
        <Link to="/" class="wordmark">
          {SITE}
        </Link>
        <div class="tools">
          <LanguagePicker />
          <button
            type="button"
            class="sound"
            aria-label={t.sound}
            aria-pressed={sound}
            onClick={() => {
              setSound(!sound)
              showSound(!sound)
            }}
          >
            <SoundIcon on={sound} />
          </button>
          <button type="button" class="quiet" aria-haspopup="dialog" onClick={() => setHelp(true)}>
            {t.howItWorks}
          </button>
        </div>
      </header>
      <main ref={area}>
        <div ref={content} class="content">
          {path === '/' ? (
            <Home step={step} />
          ) : path === '/new' ? (
            <Create step={step} />
          ) : path === '/try' ? (
            <Try />
          ) : path === '/visit' ? (
            <Visit />
          ) : garden ? (
            <Garden key={garden} id={garden} step={step} />
          ) : (
            <NotFound />
          )}
        </div>
      </main>
      <SupportButton corner />
      <Help open={help} onClose={() => setHelp(false)} />
      <SupportSheet page="easter" />
    </StageContext.Provider>
  )
}
