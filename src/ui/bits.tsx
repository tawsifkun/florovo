import type { ComponentChildren, JSX } from 'preact'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { textProblem } from '../../shared/rules'
import { AlertIcon, CheckIcon, CloseIcon } from './icons'
import { t } from '../lang'
import { play } from '../sound'
import { hasMoved } from './router'

/** The heading of a page or step. Takes focus when it appears, except on the first load. */
export function Title({ children, big }: { children: ComponentChildren; big?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!hasMoved) return
    document.querySelector('main')?.scrollTo(0, 0)
    ref.current?.focus({ preventScroll: true })
  }, [])
  return (
    <h1 ref={ref} tabIndex={-1} class={big ? 'big' : undefined}>
      {children}
    </h1>
  )
}

type ButtonProps = {
  children: ComponentChildren
  onClick?: () => void
  type?: 'button' | 'submit'
  busy?: boolean
  disabled?: boolean
  icon?: JSX.Element
  class?: string
  expanded?: boolean
  controls?: string
}

/** While `busy` it keeps focus and ignores presses. */
function BaseButton({ children, onClick, type = 'button', busy, disabled, icon, class: name, expanded, controls }: ButtonProps) {
  return (
    <button
      type={type}
      class={name}
      disabled={disabled}
      aria-disabled={busy || undefined}
      aria-expanded={expanded}
      aria-controls={expanded ? controls : undefined}
      onClick={(event) => {
        if (busy) event.preventDefault()
        else onClick?.()
      }}
    >
      {icon}
      <span>{children}</span>
    </button>
  )
}
export const Primary = (props: ButtonProps) => <BaseButton {...props} class="primary" />
export const Quiet = (props: ButtonProps) => <BaseButton {...props} class={`quiet ${props.class ?? ''}`} />

export function Trouble({ children }: { children: string }) {
  return (
    <div role="alert">
      {children && (
        <p class="trouble">
          <AlertIcon />
          <span>{children}</span>
        </p>
      )}
    </div>
  )
}

/** Copies, says so in place, and shows the text to copy by hand if the browser refuses. */
export function useCopy(text: string) {
  const [state, setState] = useState<'' | 'copied' | 'refused'>('')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
      timer.current = window.setTimeout(() => setState(''), 3000)
      return true
    } catch {
      setState('refused')
      return false
    }
  }
  const status = (
    <div role="status">
      {state === 'copied' && <span class="hidden">{t.copied}</span>}
      {state === 'refused' && (
        <label class="by-hand">
          {t.copyRefused}
          <input readOnly value={text} onFocus={(event) => event.currentTarget.select()} />
        </label>
      )}
    </div>
  )
  return { copied: state === 'copied', copy, status }
}
export const copyLabel = (copied: boolean, label: string, icon: JSX.Element) =>
  copied ? { children: t.copied, icon: <CheckIcon /> } : { children: label, icon }

/** A quiet action that asks again, in place, before doing something that can't be undone. */
export function Confirm(props: { label: string; icon?: JSX.Element; question: string; yes: string; no: string; onYes: () => Promise<void> }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const question = useRef<HTMLParagraphElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const asked = useRef(false)
  useEffect(() => {
    if (asking) question.current?.focus()
    else if (asked.current) box.current?.querySelector('button')?.focus()
    asked.current = asking
  }, [asking])
  return (
    <div ref={box} class="confirm">
      {asking ? (
        <>
          <p ref={question} tabIndex={-1}>
            {props.question}
          </p>
          <div class="row">
            <Quiet
              busy={busy}
              class="danger"
              onClick={async () => {
                setBusy(true)
                await props.onYes()
                setBusy(false)
              }}
            >
              {props.yes}
            </Quiet>
            <Quiet onClick={() => setAsking(false)}>{props.no}</Quiet>
          </div>
        </>
      ) : (
        <Quiet icon={props.icon} onClick={() => setAsking(true)}>
          {props.label}
        </Quiet>
      )}
    </div>
  )
}

type TabsProps<T extends string> = {
  label: string
  tabs: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  children: ComponentChildren
}
export function Tabs<T extends string>({ label, tabs, value, onChange, children }: TabsProps<T>) {
  const id = useId()
  const list = useStrip(true, value)
  const move = (event: KeyboardEvent) => {
    const at = tabs.findIndex((tab) => tab.value === value)
    const steps: Record<string, number> = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }
    const to = steps[event.key]
    if (to === undefined) return
    event.preventDefault()
    const next = (to + tabs.length) % tabs.length
    onChange(tabs[next]!.value)
    list.current?.querySelectorAll('button')[next]?.focus()
  }
  return (
    <div class="tabs">
      <div ref={list} role="tablist" aria-label={label} onKeyDown={move}>
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={`${id}-${tab.value}`}
            aria-selected={tab.value === value}
            aria-controls={`${id}-panel`}
            tabIndex={tab.value === value ? 0 : -1}
            onClick={() => onChange(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${value}`}>
        {children}
      </div>
    </div>
  )
}

/** Marks which ends of a sideways strip have more to see, and keeps the chosen thing in view. */
function useStrip(active: boolean, value: string) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const strip = ref.current
    if (!active || !strip) return
    const look = () => {
      strip.toggleAttribute('data-before', strip.scrollLeft > 4)
      strip.toggleAttribute('data-after', strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 4)
    }
    const watch = new ResizeObserver(look)
    watch.observe(strip)
    strip.addEventListener('scroll', look, { passive: true })
    return () => {
      watch.disconnect()
      strip.removeEventListener('scroll', look)
    }
  }, [active])
  useLayoutEffect(() => {
    const strip = ref.current
    const chosen = strip?.querySelector<HTMLElement>(':checked, [aria-selected="true"]')
    const item = chosen?.closest('label') ?? chosen
    if (!active || !strip || !item) return
    const box = strip.getBoundingClientRect()
    const at = item.getBoundingClientRect()
    const edge = 52
    if (at.left < box.left + edge) strip.scrollLeft -= box.left + edge - at.left
    else if (at.right > box.right - edge) strip.scrollLeft += at.right - box.right + edge
  }, [active, value])
  return ref
}

export type Choice<T extends string> = { value: T; label: string; swatch?: string; picture?: JSX.Element }
type ChoicesProps<T extends string> = {
  legend: string
  showLegend?: boolean
  options: readonly Choice<T>[]
  columns?: number
  /** One row that scrolls sideways under a finger, and wraps for a mouse. */
  strip?: boolean
  value: T
  onChange: (value: T) => void
}
/** Native radio buttons, drawn as words, colours or little pictures. */
export function Choices<T extends string>({ legend, showLegend, options, columns, strip, value, onChange }: ChoicesProps<T>) {
  const name = useId()
  const row = useStrip(!!strip, value)
  const drawn = options.some((option) => option.swatch || option.picture)
  return (
    <fieldset>
      <legend class={showLegend ? undefined : 'hidden'}>{legend}</legend>
      <div ref={row} class={`choices ${drawn ? 'drawn' : ''} ${strip ? 'strip' : ''}`} style={{ '--columns': columns ?? options.length }}>
        {options.map((option, at) => (
          <label key={option.value}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => {
                play('pop', { step: at % 6, gain: 0.55 })
                onChange(option.value)
              }}
            />
            {option.swatch && <span class="swatch" style={{ background: option.swatch }} />}
            {option.picture}
            <span class="word">{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

type FieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  max: number
  error?: string
  hint?: string
  lines?: number
  autoComplete?: string
  enterKeyHint?: 'done' | 'next'
  /** A code, not a word: phones shouldn't correct it. */
  code?: boolean
  /** Whole numbers only, typed on the number keys. */
  number?: boolean
  optional?: boolean
}
export function Field({ label, value, onChange, max, error, hint, lines, code, number, optional, autoComplete = 'off', enterKeyHint }: FieldProps) {
  const id = useId()
  const left = max - value.length
  const near = !number && left <= Math.max(8, max * 0.2)
  const about = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined
  const shared = {
    id,
    value,
    maxLength: max,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': about,
    'aria-required': optional ? undefined : true,
    autoComplete,
    enterKeyHint,
    ...(code && { autoCapitalize: 'characters' as const, autoCorrect: 'off', spellcheck: false, class: 'code' }),
    ...(number && { inputMode: 'numeric' as const }),
  }
  return (
    <div class="field">
      <label for={id}>{label}</label>
      {lines ? (
        <textarea {...shared} rows={lines} onInput={(event) => onChange(event.currentTarget.value)} />
      ) : (
        <input {...shared} type="text" onInput={(event) => onChange(event.currentTarget.value)} />
      )}
      {error && (
        <p class="trouble" id={`${id}-error`}>
          <AlertIcon />
          <span>{error}</span>
        </p>
      )}
      {near && (
        <p class="left" aria-hidden="true">
          {t.charactersLeft(left)}
        </p>
      )}
      {/* Spoken in steps of ten, not on every key. */}
      <p class="hidden" role="status">
        {near ? t.charactersSpoken(left) : ''}
      </p>
      {hint && (
        <p class="hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  )
}

/** Why typed text can't be used, as a sentence for a Field, or '' if it's fine. */
export const refusal = (text: string) => {
  const problem = textProblem(text)
  return problem ? t.refused[problem] : ''
}

/** Puts the cursor in the first field that needs fixing. */
export const focusFirstProblem = (form: HTMLFormElement | null) =>
  requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())

/** A sheet of paper over the garden. Escape, the backdrop and the close button all put it away. */
export function Paper(props: { open: boolean; onClose: () => void; label: string; class?: string; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog || dialog.open === props.open) return
    if (props.open) dialog.showModal()
    else dialog.close()
  }, [props.open])
  return (
    <dialog
      ref={ref}
      class={`paper ${props.class ?? ''}`}
      aria-labelledby={id}
      onClose={props.onClose}
      onClick={(event) => {
        if (event.target === ref.current) ref.current?.close()
      }}
    >
      <div class="paper-in">
        <div class="paper-top">
          <h2 id={id} tabIndex={-1} autofocus>
            {props.label}
          </h2>
          <button type="button" class="round" aria-label={t.close} onClick={() => ref.current?.close()}>
            <CloseIcon />
          </button>
        </div>
        {props.children}
      </div>
    </dialog>
  )
}
