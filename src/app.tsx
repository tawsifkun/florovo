import { useRef, useState } from 'preact/hooks'
import { SITE } from '../shared/garden'
import { setSound, soundOn } from './sound'
import { Visit } from './ui/codes'
import { Garden } from './ui/garden'
import { Help } from './ui/help'
import { SoundIcon } from './ui/icons'
import { Create, Home, NotFound, Try } from './ui/pages'
import { Link, usePlace } from './ui/router'
import { StageContext, useInsets, useScene } from './ui/stage'

export function App() {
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
        {stage.trouble === 'unsupported' && <p>This browser can’t draw the 3D garden. Everything else still works.</p>}
        {stage.trouble === 'offline' && <p>The 3D garden didn’t load. Check your connection and reload the page.</p>}
        {!stage.scene && !stage.trouble && <span class="hidden">Loading the garden</span>}
      </div>
      <header ref={header}>
        <Link to="/" class="wordmark">
          {SITE}
        </Link>
        <div class="tools">
          <button
            type="button"
            class="sound"
            aria-label="Sound"
            aria-pressed={sound}
            onClick={() => {
              setSound(!sound)
              showSound(!sound)
            }}
          >
            <SoundIcon on={sound} />
          </button>
          <button type="button" class="quiet" aria-haspopup="dialog" onClick={() => setHelp(true)}>
            How it works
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
      <Help open={help} onClose={() => setHelp(false)} />
    </StageContext.Provider>
  )
}
