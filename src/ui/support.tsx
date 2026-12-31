import type { JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { type EggStyle, LIMITS, type ReviewPage } from '../../shared/garden'
import { cleanText } from '../../shared/rules'
import { api, messageOf } from '../api'
import { AMOUNTS, SUPPORT_URL } from '../config'
import { lang, t } from '../lang'
import { play } from '../sound'
import { Choices, Field, focusFirstProblem, Paper, Primary, Quiet, refusal, Trouble } from './bits'
import { EggMark, HeartIcon, ReviewIcon } from './icons'

type Sheet = 'note' | 'donate' | 'soon' | 'review' | 'thanks'

let show: (sheet: Sheet) => void = () => {}
/** Opens the sheet that <SupportSheet /> draws, from anywhere. */
export const openSupport = (sheet: Sheet = 'note') => show(sheet)

/** Donating is the one that stands out. Until config.ts has an address for it, the sheet says so. */
function SupportButtons() {
  return (
    <div class="row">
      <Primary icon={<HeartIcon />} onClick={() => openSupport(SUPPORT_URL ? 'donate' : 'soon')}>
        {t.donate}
      </Primary>
      <a class="quiet" href="https://github.com/tawsifkun/florovo" target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.85rem', flex: '0 1 auto' }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.72 2.63 1.22 3.27.93.1-.73.39-1.22.71-1.5-2.5-.29-5.13-1.25-5.13-5.56 0-1.23.44-2.23 1.16-3.02-.12-.29-.5-1.43.11-2.98 0 0 .95-.3 3.1 1.15a10.8 10.8 0 0 1 5.64 0c2.15-1.45 3.09-1.15 3.09-1.15.62 1.55.23 2.69.12 2.98.72.79 1.15 1.79 1.15 3.02 0 4.32-2.63 5.27-5.14 5.55.4.35.76 1.03.76 2.08v3.11c0 .3.2.65.78.54A11.25 11.25 0 0 0 12 .75Z"/></svg>
        <span>Star on GitHub</span>
      </a>
    </div>
  )
}

/** The thank-you, only once somebody has opened every egg their friends hid. */
export function SupportNote() {
  return (
    <section class="support">
      <h2>{t.smile}</h2>
      <p>{({ en: 'Florovo is a little open-source project built by just me, not a company. If it made you smile, a donation or even a free star on GitHub would mean a lot to me.', es: 'Florovo es un pequeño proyecto de código abierto que hice yo, sin ninguna empresa detrás. Si te hizo sonreír, una donación o una estrella gratuita en GitHub significaría mucho para mí.', pt: 'Florovo é um pequeno projeto de código aberto que fiz sozinho, sem nenhuma empresa por trás. Se fez você sorrir, uma doação ou até uma estrela gratuita no GitHub significaria muito para mim.' })[lang]}</p>
      <SupportButtons />
    </section>
  )
}

/**
 * The small button the rest of the time. It keeps to the corner where the controls stand beside the garden (`corner`),
 * and comes last on a few pages where they are below it.
 */
export function SupportButton({ corner }: { corner?: boolean }) {
  return (
    <Quiet icon={<HeartIcon />} class={`mini ${corner ? 'corner' : 'inline'}`} onClick={() => openSupport()}>
      {t.support}
    </Quiet>
  )
}

const LEAST = AMOUNTS[0]

/** Pick an amount, then pay it at Gumroad's checkout, which opens with that amount filled in. */
function Donate({ url }: { url: string }) {
  const [pick, setPick] = useState('5')
  const [custom, setCustom] = useState('')
  const [checked, setChecked] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const own = pick === 'custom'
  const amount = Number(own ? custom : pick)
  const enough = amount >= LEAST
  const typeIt = () => form.current?.querySelector<HTMLInputElement>('.field input')?.focus()
  useEffect(() => {
    if (own) typeIt()
  }, [own])
  return (
    <form
      ref={form}
      class="step"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        setChecked(true)
        // The Enter key, after typing an amount.
        if (enough) form.current?.querySelector<HTMLAnchorElement>('a.primary')?.click()
        else typeIt()
      }}
    >
      <p>{t.donateBody}</p>
      <Choices
        legend={t.donateTitle}
        value={pick}
        options={[...AMOUNTS.map((n) => ({ value: String(n), label: t.dollars(n) })), { value: 'custom', label: t.custom }]}
        onChange={(value) => {
          setChecked(false)
          setPick(value)
        }}
      />
      {own && (
        <Field
          label={t.customAmount}
          number
          value={custom}
          max={3}
          error={checked && !enough ? t.customMissing(LEAST) : ''}
          onChange={(value) => setCustom(value.replace(/\D/g, ''))}
          enterKeyHint="done"
        />
      )}
      {enough ? (
        <a class="primary" href={`${url}?wanted=true&price=${amount}`} target="_blank" rel="noreferrer">
          <HeartIcon />
          <span>{t.donateAmount(amount)}</span>
        </a>
      ) : (
        <Primary type="submit" icon={<HeartIcon />}>
          {t.donate}
        </Primary>
      )}
      <p class="hint">{t.donateWhere}</p>
    </form>
  )
}

const EGGS: EggStyle[] = [
  { pattern: 'dots', base: 'sky', mark: 'cream' },
  { pattern: 'bands', base: 'mint', mark: 'leaf' },
  { pattern: 'zigzag', base: 'yolk', mark: 'cream' },
  { pattern: 'petals', base: 'coral', mark: 'cream' },
  { pattern: 'hearts', base: 'rose', mark: 'berry' },
]

/** Draws the mark for a place in the rating, from 0. */
type Mark = (at: number) => JSX.Element
const eggMark: Mark = (at) => <EggMark style={EGGS[at]} size={34} />

function Rating({ value, onChange, mark }: { value: number; onChange: (value: number) => void; mark: Mark }) {
  return (
    <fieldset>
      <legend class="hidden">{t.yourRating}</legend>
      <div class="rating">
        {EGGS.map((_, at) => (
          <label key={at} data-on={at < value ? '' : undefined}>
            <input
              type="radio"
              name="rating"
              value={at + 1}
              checked={value === at + 1}
              onChange={() => {
                play('pop', { step: at, gain: 0.55 })
                onChange(at + 1)
              }}
            />
            {mark(at)}
            <span class="hidden">{`${t.outOfFive(at + 1)}, ${t.ratings[at]}`}</span>
          </label>
        ))}
        <span class="strong" aria-hidden="true">
          {t.ratings[value - 1]}
        </span>
      </div>
    </fieldset>
  )
}

const EMPTY = { rating: 0, name: '', message: '' }

/** One sheet for the two buttons, the amounts, the review and its thanks. Drawn once, at the root of the page. */
export function SupportSheet({ page, mark = eggMark, donate = SUPPORT_URL }: { page: ReviewPage; mark?: Mark; /** The product to pay for. */ donate?: string }) {
  const [open, setOpen] = useState(false)
  const [sheet, setSheet] = useState<Sheet>('note')
  const [review, setReview] = useState(EMPTY)
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    show = (next) => {
      setError('')
      setSheet(next)
      setOpen(true)
    }
    return () => void (show = () => {})
  }, [])
  // The button that was pressed has gone, so the new heading takes over.
  useEffect(() => {
    if (open) box.current?.closest('dialog')?.querySelector('h2')?.focus()
  }, [sheet])

  const change = (part: Partial<typeof EMPTY>) => {
    setError('')
    setReview({ ...review, ...part })
  }
  const nameError = checked ? refusal(review.name) : ''
  const messageError = checked ? refusal(review.message) : ''
  const send = async () => {
    setChecked(true)
    setError('')
    if (!review.rating) return setError(t.ratingMissing)
    if (refusal(review.name) || refusal(review.message)) return void focusFirstProblem(form.current)
    setBusy(true)
    try {
      await api.review({
        page,
        rating: review.rating,
        name: cleanText(review.name, LIMITS.from),
        message: cleanText(review.message, LIMITS.review, true),
      })
      play('sent')
      setReview(EMPTY)
      setChecked(false)
      setSheet('thanks')
    } catch (problem) {
      setError(messageOf(problem))
    }
    setBusy(false)
  }

  const titles: Record<Sheet, string> = { note: t.support, donate: t.donateTitle, soon: t.donateSoon, review: t.reviewTitle, thanks: t.reviewSent }
  return (
    <Paper open={open} onClose={() => setOpen(false)} label={titles[sheet]} class="help">
      <div ref={box} class="step">
        {sheet === 'note' && <SupportButtons />}
        {sheet === 'donate' && <Donate url={donate} />}
        {sheet === 'soon' && (
          <>
            <p>{t.donateSoonBody}</p>
            <Primary icon={<ReviewIcon />} onClick={() => setSheet('review')}>
              {t.leaveReview}
            </Primary>
          </>
        )}
        {sheet === 'thanks' && (
          <>
            <p role="status">{t.reviewSentBody}</p>
            <Primary onClick={() => setOpen(false)}>{t.done}</Primary>
          </>
        )}
        {sheet === 'review' && (
          <form
            ref={form}
            class="step"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy) void send()
            }}
          >
            <Rating value={review.rating} mark={mark} onChange={(rating) => change({ rating })} />
            <Field
              label={t.reviewText}
              optional
              value={review.message}
              max={LIMITS.review}
              lines={3}
              error={messageError}
              onChange={(message) => change({ message })}
            />
            <Field
              label={t.reviewName}
              optional
              value={review.name}
              max={LIMITS.from}
              error={nameError}
              hint={t.reviewHint}
              autoComplete="given-name"
              enterKeyHint="done"
              onChange={(name) => change({ name })}
            />
            <Trouble>{error}</Trouble>
            <Primary type="submit" busy={busy}>
              {busy ? t.sending : t.sendReview}
            </Primary>
          </form>
        )}
      </div>
    </Paper>
  )
}
