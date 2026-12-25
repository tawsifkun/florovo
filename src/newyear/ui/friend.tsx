import type { ComponentChildren } from 'preact'
import { type GiftKind, TOWN_LIMITS, type TownView } from '../../../shared/newyear'
import { Primary, Quiet, Title } from '../../ui/bits'
import { BackIcon, PlusIcon } from '../../ui/icons'
import { go, Link } from '../../ui/router'
import { w } from '../lang'
import { useStage } from '../stage'
import { myTowns } from '../store'
import { unlock } from '../sound'
import { useReminder } from './bits'
import { type Clock, Countdown, dayOf, myMidnight, timeOf } from './clock'
import { SendGift } from './gift'
import { AgainIcon, CapsuleIcon, FireworkIcon, HouseIcon, LanternIcon, PlayIcon } from './icons'
import { LEAD, SoundOffer } from './owner'
import { sealed, useStanding, useTheirSky } from './names'
import { type Ending, playShow, useAwake, useMusic } from './show'
import { Spring } from './spring'

type FriendProps = {
  view: TownView
  step: string
  clock: Clock
  /** The last minute has begun. */
  soon: boolean
  seen: boolean
  refresh: () => Promise<void>
  update: (part: Partial<TownView>) => void
  onWatched: (how: Ending) => void
}

const kindOf = (step: string) => step.split('-')[0] as GiftKind
const KINDS: readonly string[] = ['firework', 'lantern', 'capsule']

/** Making a town is only possible until midnight has come where this friend is. */
function OwnTown({ main }: { main?: boolean }) {
  if (Date.now() >= myMidnight()) return null
  const label = myTowns().length ? w.makeAnother : w.makeYourOwn
  return (
    <Link to="/newyear/new" class={main ? 'primary' : 'quiet'}>
      <HouseIcon />
      <span>{label}</span>
    </Link>
  )
}

export function Friend(props: FriendProps) {
  const { view, step, clock, soon, refresh, update } = props
  const { id, name, counts, left } = view
  const kind = KINDS.includes(kindOf(step)) ? kindOf(step) : null
  const can = kind && (kind === 'capsule' ? left.capsules : left.sky) > 0
  const sent = step.endsWith('-sent')
  const { remind, status } = useRemind(view)
  useStanding(name, sealed, 'sealed', !view.open)

  if (sent && kind) return <Sent {...props} kind={kind} />
  if (kind && can) return <SendGift view={view} step={step} refresh={refresh} update={update} />
  if (view.open) return <Morning {...props} missed={!!kind && kind !== 'capsule' && step.endsWith('-write')} />
  if (soon) return <Nearly {...props} />

  const path = `/newyear/t/${id}`
  const capsule = left.capsules > 0 && (
    <Quiet icon={<CapsuleIcon />} onClick={() => go(path, 'capsule')}>
      {w.buryCapsule}
    </Quiet>
  )
  if (left.sky > 0) {
    return (
      <div class="step" key="start">
        <Title>{w.townOf(name)}</Title>
        <div>
          <p role="status" class="strong">
            {w.soFar(counts)}
          </p>
          <p>{w.invite(name)}</p>
        </div>
        <Countdown until={view.opensAt} clock={clock} />
        <TheirTime view={view} />
        <Primary icon={<FireworkIcon />} onClick={() => go(path, 'firework')}>
          {w.sendFirework}
        </Primary>
        <div class="tiles">
          <Quiet icon={<LanternIcon />} onClick={() => go(path, 'lantern')}>
            {w.sendLantern}
          </Quiet>
          {capsule || remind}
        </div>
        {status}
      </div>
    )
  }

  const full = counts.firework + counts.lantern >= TOWN_LIMITS.sky
  return (
    <Shut view={view} clock={clock} why={view.closed ? w.hasStopped(name) : full ? w.noRoom : w.allYours}>
      <div class="tiles">
        {capsule}
        {remind}
      </div>
      {status}
    </Shut>
  )
}

/** When their midnight falls at another time here, it says so. */
function TheirTime({ view }: { view: TownView }) {
  if (Math.abs(view.opensAt - myMidnight()) < 60_000) return null
  return <p class="hint">{w.yourTime(timeOf(view.opensAt), dayOf(view.opensAt))}</p>
}

/** The button for a calendar entry, and what is said once it's been pressed. */
function useRemind(view: TownView) {
  const { button, status } = useReminder({
    at: view.opensAt,
    title: w.remindFriend(view.name),
    body: w.remindFriendBody(view.name),
    link: `${location.origin}/newyear/t/${view.id}`,
    name: 'midnight',
  })
  return { remind: <Quiet {...button}>{w.remindMidnight}</Quiet>, status }
}

/** Nothing more can go up from here, but there is still something to do. */
function Shut({ view, clock, why, children }: { view: TownView; clock: Clock; why: string; children: ComponentChildren }) {
  return (
    <div class="step" key="shut">
      <Title>{w.townOf(view.name)}</Title>
      <p role="status">{why}</p>
      <Countdown until={view.opensAt} clock={clock} />
      <TheirTime view={view} />
      <OwnTown main />
      {children}
    </div>
  )
}

function Sent({ view, kind }: FriendProps & { kind: GiftKind }) {
  const { scene } = useStage()
  const { remind, status } = useRemind(view)
  const { id, name, left, open } = view
  const path = `/newyear/t/${id}`
  const more = kind === 'capsule' ? left.capsules : left.sky
  const [title, body] = {
    firework: [w.sentFirework, w.sentFireworkBody(name)],
    lantern: [w.sentLantern, w.sentLanternBody(name)],
    capsule: [w.sentCapsule, w.sentCapsuleBody(name)],
  }[kind]
  return (
    <div class="step" key="sent">
      <Title>{title}</Title>
      <p>{body}</p>
      {open ? (
        <>
          {scene && <Primary onClick={() => go(path, '', true)}>{w.backToTown}</Primary>}
          <Spring />
        </>
      ) : (
        <>
          <OwnTown main />
          <div class="tiles">
            {more > 0 && (
              <Quiet icon={<PlusIcon />} onClick={() => go(path, kind)}>
                {kind === 'capsule' ? w.buryAnother(more) : w.sendAnother(more)}
              </Quiet>
            )}
            {remind}
            <Quiet icon={<BackIcon />} onClick={() => go(path, '', true)}>
              {w.backToTown}
            </Quiet>
          </div>
          {status}
        </>
      )}
    </div>
  )
}

/** The last minute, for a friend who stayed to watch. */
function Nearly({ view, clock }: FriendProps) {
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

/** Midnight has come. The sky can be watched, but the words belong to the owner. */
function Morning({ view, seen, onWatched, missed }: FriendProps & { missed: boolean }) {
  const { scene } = useStage()
  const { id, name, counts, left } = view
  useMusic()
  useTheirSky(view.sky ?? [], name, seen)
  const watch = () => {
    void unlock()
    playShow({ lead: LEAD, owner: name, gifts: view.sky ?? [], onEnd: onWatched })
  }
  return (
    <div class="step" key="morning">
      <Title>{seen ? w.skyOver(name) : w.townOf(name)}</Title>
      {missed && (
        <p role="alert" class="strong">
          {w.missed}
        </p>
      )}
      <p>{seen ? w.skyOverBody(name) : `${w.wentUp(name, counts)} ${scene ? w.wordless(name) : ''}`}</p>
      {scene && !seen && (
        <Primary icon={<PlayIcon />} onClick={watch}>
          {w.watchSky(name)}
        </Primary>
      )}
      <div class="tiles">
        {scene && seen && (
          <Quiet icon={<AgainIcon />} onClick={watch}>
            {w.watchAgain}
          </Quiet>
        )}
        {left.capsules > 0 && (
          <Quiet icon={<CapsuleIcon />} onClick={() => go(`/newyear/t/${id}`, 'capsule')}>
            {w.buryCapsule}
          </Quiet>
        )}
        <OwnTown />
      </div>
      <Spring main={seen || !scene} />
    </div>
  )
}
