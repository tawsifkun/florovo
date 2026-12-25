import { useEffect, useState } from 'preact/hooks'
import type { Gift } from '../../../shared/newyear'
import { clearedAt } from '../../../shared/newyear-rules'
import { messageOf } from '../../api'
import { t } from '../../lang'
import { Confirm, copyLabel, Primary, Quiet, Title, Trouble, useCopy } from '../../ui/bits'
import { BinIcon, BrushIcon, CopyIcon, KeyIcon, LockIcon, OptionsIcon, RenewIcon, SendIcon, ShareIcon } from '../../ui/icons'
import { go } from '../../ui/router'
import { SupportButton, SupportNote } from '../../ui/support'
import { townApi } from '../api'
import { w } from '../lang'
import { planShow } from '../plan'
import { needsTap, unlock } from '../sound'
import { useStage } from '../stage'
import { forgetTown } from '../store'
import { useReminder } from './bits'
import { Countdown, shortDate } from './clock'
import { AgainIcon, CapsuleIcon, FireworkIcon, PlayIcon } from './icons'
import { Letters } from './letters'
import { sealed, useStanding, useTheirSky } from './names'
import { type Ending, playShow, useAwake, useMusic } from './show'
import { Spring } from './spring'
import { Story } from './story'
import type { TownProps } from './town'

const isCancel = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

/** The last day a town can still be seen. */
const leaves = (view: TownProps['view']) => shortDate(clearedAt(view, view.counts.capsule))

/** What an owner can do with their town at any time, and the paper of options that unfolds under it. */
function useTownTools({ view, ownerKey, refresh }: TownProps) {
  const { trouble } = useStage()
  const { id, name, counts, closed, locked, open } = view
  const path = `/newyear/t/${id}`
  const link = location.origin + path
  const share = useCopy(link)
  const [more, setMore] = useState(false)
  const [story, setStory] = useState(false)
  const [changing, setChanging] = useState(false)
  const [error, setError] = useState('')
  const attempt = async (what: () => Promise<unknown>) => {
    setChanging(true)
    setError('')
    try {
      await what()
    } catch (problem) {
      setError(messageOf(problem))
    }
    setChanging(false)
  }
  const change = (what: { closed?: boolean; locked?: boolean }) =>
    attempt(async () => {
      await townApi.change(id, what, ownerKey)
      await refresh()
    })

  const canSend = 'share' in navigator
  const send = async () => {
    try {
      await navigator.share({ title: w.townOf(name), text: open ? undefined : w.shareText, url: link })
    } catch (problem) {
      if (!isCancel(problem)) await share.copy()
    }
  }

  return {
    trouble,
    copy: <Quiet {...copyLabel(share.copied, t.copyLink, <CopyIcon />)} onClick={() => void share.copy()} />,
    send: canSend && (
      <Quiet icon={<SendIcon />} onClick={() => void send()}>
        {t.sendLink}
      </Quiet>
    ),
    /** Sharing is the main thing to do. Without a picture to post, it's the link. */
    main: trouble ? (
      <Primary {...copyLabel(share.copied, t.copyLink, <CopyIcon />)} onClick={() => void share.copy()} />
    ) : (
      <Primary icon={<ShareIcon />} onClick={() => setStory(true)}>
        {t.toStory}
      </Primary>
    ),
    edit: (
      <Quiet icon={<BrushIcon />} onClick={() => go(path, 'edit')}>
        {w.editTown}
      </Quiet>
    ),
    codes: (
      <Quiet icon={<KeyIcon />} onClick={() => go(path, 'codes')}>
        {t.codes}
      </Quiet>
    ),
    options: (
      <Quiet icon={<OptionsIcon />} expanded={more} controls="more" onClick={() => setMore(!more)}>
        {t.options}
      </Quiet>
    ),
    status: (
      <>
        {share.status}
        <Trouble>{error}</Trouble>
      </>
    ),
    drawer: more && (
      <div class="drawer" id="more">
        <Quiet icon={<FireworkIcon off={!closed} />} busy={changing} onClick={() => void change({ closed: !closed })}>
          {closed ? w.allowNew : w.stopNew}
        </Quiet>
        <Quiet icon={<LockIcon open={locked} />} busy={changing} onClick={() => void change({ locked: !locked })}>
          {locked ? t.unlock : t.lock}
        </Quiet>
        <Confirm
          label={t.newCodes}
          icon={<RenewIcon />}
          question={t.newCodesAsk}
          yes={t.newCodesYes}
          no={t.newCodesNo}
          onYes={() =>
            attempt(async () => {
              await townApi.newCodes(id, ownerKey)
              go(path, 'codes')
            })
          }
        />
        <Confirm
          label={w.deleteTown}
          icon={<BinIcon />}
          question={w.deleteAsk(counts)}
          yes={t.deleteIt}
          no={t.keepIt}
          onYes={() =>
            attempt(async () => {
              await townApi.remove(id, ownerKey)
              forgetTown(id)
              go('/newyear', 'deleted', true)
            })
          }
        />
      </div>
    ),
    sheet: !trouble && <Story view={view} link={link} privateLink={`${link}#k=${ownerKey}`} open={story} onClose={() => setStory(false)} />,
  }
}

/** Before midnight: how many have come, how long it is, and everything there is to do meanwhile. */
export function Waiting(props: TownProps & { saved: boolean }) {
  const { view, clock, saved } = props
  const { id, name, counts, closed, locked } = view
  const link = `${location.origin}/newyear/t/${id}`
  const tools = useTownTools(props)
  useStanding(name, sealed, 'sealed')
  const reminder = useReminder({ at: view.opensAt, title: w.remindOwner(name), body: w.remindOwnerBody, link, name: 'midnight' })
  const notes = [saved && w.saved, closed && w.stopped, locked && t.onlyCodes, counts.capsule > 0 && w.sealed(counts.capsule)].filter(Boolean)
  return (
    <div class="step" key="waiting">
      <Title>{w.townOf(name)}</Title>
      <div>
        <p role="status" class="strong">
          {w.waiting(counts)}
        </p>
        {notes.length > 0 && <p>{notes.join(' ')}</p>}
      </div>
      <Countdown until={view.opensAt} clock={clock} />
      {tools.main}
      {tools.status}
      <div>
        <div class="tiles">
          {!tools.trouble && tools.copy}
          {tools.send}
          {tools.edit}
          {view.left.capsules > 0 && (
            <Quiet icon={<CapsuleIcon />} onClick={() => go(`/newyear/t/${id}`, 'capsule')}>
              {w.buryPrediction}
            </Quiet>
          )}
          <Quiet {...reminder.button}>{w.remindMe}</Quiet>
          {tools.codes}
          {tools.options}
        </div>
        {tools.drawer}
      </div>
      {reminder.status}
      {!tools.trouble && <p class="hint">{w.opensItself}</p>}
      <SupportButton />
      {tools.sheet}
    </div>
  )
}

/** Browsers stay silent until they are tapped, so the last minute asks for that tap. */
export function SoundOffer() {
  const [asking, setAsking] = useState(false)
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    // Browsers that need no tap take a moment to say so. Any other tap on the page wakes the sound as well.
    const look = () => setAsking(needsTap())
    const timer = setInterval(look, 500)
    return () => clearInterval(timer)
  }, [])
  return (
    <div role="status">
      {asking ? (
        <Primary
          onClick={() => {
            setAsked(true)
            void unlock().then(() => setAsking(needsTap()))
          }}
        >
          {w.soundOn}
        </Primary>
      ) : (
        asked && <p class="hint">{w.soundReady}</p>
      )}
    </div>
  )
}

/** The last minute. At ten seconds the show takes over from here by itself. */
export function Soon({ view, clock }: TownProps) {
  const { trouble } = useStage()
  useAwake()
  useMusic()
  return (
    <div class="step" key="soon">
      <Title>{w.soon}</Title>
      {!trouble && <p>{w.soonBody}</p>}
      <Countdown until={view.opensAt} clock={clock} />
      <SoundOffer />
    </div>
  )
}

/** Whether there is a mouse to point with. */
const mouse = matchMedia('(hover: hover)').matches

/** Seconds counted down when the show is started by hand. */
export const LEAD = 5000

/** Midnight has passed and the show hasn't been seen yet. */
export function Late({ view, onWatched }: TownProps & { onWatched: (how: Ending) => void }) {
  const { scene } = useStage()
  const gifts = view.gifts ?? []
  useMusic()
  // The rockets and lanterns stand in the order they came, so each can say whose it is.
  useStanding(
    view.name,
    (kind, nth) => {
      const gift = gifts.filter((one) => one.kind === kind)[nth]
      return gift ? { from: gift.from } : sealed(kind)
    },
    String(gifts.length),
  )
  const start = () => {
    void unlock()
    playShow({ lead: LEAD, name: view.name, gifts, onEnd: onWatched })
  }
  return (
    <div class="step" key="late">
      <Title big>{w.happyNewYear(view.name)}</Title>
      <div>
        <p class="strong">{w.wishesWaiting(gifts.length)}</p>
        <p>{w.lasts(Math.max(1, Math.round((planShow(gifts).end + LEAD) / 60_000)))}</p>
      </div>
      <div class="row even">
        <Primary icon={<PlayIcon />} disabled={!scene} onClick={start}>
          {w.startShow}
        </Primary>
        {gifts.length > 0 && <Quiet onClick={() => onWatched('left')}>{w.justRead}</Quiet>}
      </div>
    </div>
  )
}

/** After the show: the wishes to keep, and what comes next. */
type AfterProps = TownProps & {
  onRemove: (gift: Gift) => Promise<string>
  onWatched: (how: Ending) => void
  /** Whether every wish has been seen, in the show or on paper. */
  read: boolean
  onRead: () => void
}
export function After(props: AfterProps) {
  const { view, onRemove, onWatched, read, onRead } = props
  const { scene } = useStage()
  const { id, name, counts } = view
  const gifts = view.gifts ?? []
  const link = `${location.origin}/newyear/t/${id}`
  const tools = useTownTools(props)
  const wishes = useCopy([w.copyHeading(name), ...gifts.map((gift) => `${gift.message}\n${gift.from}`)].join('\n\n'))
  const reminder = useReminder({ at: view.capsuleAt, title: w.remindCapsules(name), body: w.remindCapsulesBody, link, name: 'capsules' })
  const buried = counts.capsule > 0 && !view.capsulesOpen
  const flying = useTheirSky(gifts, name)
  return (
    <div class="step" key="after">
      <Title>{w.after}</Title>
      <div>
        <p>{gifts.length ? w.afterWishes(gifts.length, leaves(view)) : w.afterNone(leaves(view))}</p>
        {flying && <p class="hint">{w.pointAt(mouse)}</p>}
      </div>
      {tools.main}
      {tools.status}
      {gifts.length > 0 && (
        <section class="part">
          <h2>{w.wishes}</h2>
          <Letters gifts={gifts} onRemove={onRemove} onRead={onRead} />
        </section>
      )}
      <div>
        <div class="tiles">
          {scene && (
            <Quiet
              icon={<AgainIcon />}
              onClick={() => {
                void unlock()
                playShow({ lead: LEAD, name, gifts, onEnd: onWatched })
              }}
            >
              {w.watchAgain}
            </Quiet>
          )}
          {gifts.length > 0 && <Quiet {...copyLabel(wishes.copied, w.copyWishes, <CopyIcon />)} onClick={() => void wishes.copy()} />}
          {view.left.capsules > 0 && (
            <Quiet icon={<CapsuleIcon />} onClick={() => go(`/newyear/t/${id}`, 'capsule')}>
              {w.buryPrediction}
            </Quiet>
          )}
          {tools.edit}
          {tools.codes}
          {tools.options}
        </div>
        {tools.drawer}
      </div>
      {wishes.status}
      {buried && (
        <section class="part">
          <p>{w.sealed(counts.capsule)}</p>
          <Quiet {...reminder.button}>{w.remindMe}</Quiet>
          {reminder.status}
        </section>
      )}
      {view.capsulesOpen && !!view.capsules?.length && (
        <Quiet icon={<CapsuleIcon />} onClick={() => go(`/newyear/t/${id}`)}>
          {w.predictions}
        </Quiet>
      )}
      {read && gifts.length > 0 && <SupportNote />}
      <Spring />
      {tools.sheet}
    </div>
  )
}
