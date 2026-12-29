import { TownTools } from './town-tools'
import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { SITE } from '../../../shared/garden'
import { type Counts, TOWN_LIMITS, DEFAULT_TOWN, type Gift, type TownLook, type TownView } from '../../../shared/newyear'
import { ApiError, messageOf } from '../../api'
import { lang, t } from '../../lang'
import { play } from '../../sound'
import { Primary, Quiet, Title, Trouble } from '../../ui/bits'
import { go, Link } from '../../ui/router'
import { arrivedKey, clearArrivedKey } from '../../ui/store'
import { townApi } from '../api'
import { w } from '../lang'
import { COUNT, type ShowItem } from '../plan'
import { useStage, useTownLook, useWaiting } from '../stage'
import { forgetTown, ownedTown, type Progress, progressOf, saveLeft, saveProgress, saveTown } from '../store'
import { Dig } from './capsules'
import { type Clock, usePassed } from './clock'
import { OwnerCodes, Visit } from './codes'
import { LookTabs } from './create'
import { Friend } from './friend'
import { OwnSent, SendGift } from './gift'
import { After, Late, Soon, Waiting } from './owner'
import { Rehearse } from './rehearse'
import { type Ending, isPlaying, playShow } from './show'

/** `ahead` is how far the server's clock is in front of this computer's, so a wrong clock still finds midnight. */
type Loaded = { view: TownView; key: string | undefined; ahead: number; badLink: boolean }

/** The town as the server wrote it into the page, once. Later looks always ask again. */
function written(id: string): { view: TownView; ahead: number } | undefined {
  const element = document.getElementById('town-data')
  element?.remove()
  const view = element?.textContent ? (JSON.parse(element.textContent) as TownView) : undefined
  if (view?.id !== id) return
  const [page] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  // Counted back from now: after a computer has slept, `performance.timeOrigin` can be hours behind.
  const arrived = Date.now() - (performance.now() - (page?.responseStart ?? 0))
  return { view, ahead: view.now - arrived }
}

async function ask(id: string, key?: string) {
  const asked = Date.now()
  const view = await townApi.view(id, key)
  // The answer was on its way for about half of the wait.
  return { view, ahead: view.now - (asked + Date.now()) / 2 }
}

async function load(id: string): Promise<Loaded> {
  let badLink = false
  const arrived = arrivedKey(id)
  if (arrived) {
    const got = await ask(id, arrived)
    clearArrivedKey(id)
    if (got.view.isOwner) {
      saveTown({ id, key: arrived, name: got.view.name })
      return { ...got, key: arrived, badLink }
    }
    badLink = true
  }
  const key = ownedTown(id)?.key
  const got = (key ? undefined : written(id)) ?? (await ask(id, key))
  if (got.view.isOwner && got.view.key) saveTown({ id, key: got.view.key, name: got.view.name })
  return { ...got, key: key ?? got.view.key, badLink }
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
/** Asks until midnight has come on the server too. A town that has gone is an answer as well: null. So is one that opens much later, when it was this page's clock that was wrong. */
async function untilOpen(id: string): Promise<Loaded | null> {
  // Every town in a time zone opens at once, so they don't all ask in the same instant.
  await wait(Math.random() * 500)
  for (let pause = 250; ; pause = Math.min(pause * 1.6, 4000)) {
    try {
      const loaded = await load(id)
      if (loaded.view.open || loaded.view.opensAt - loaded.view.now > 5000) return loaded
    } catch (error) {
      if (error instanceof ApiError && (error.code === 'not_found' || error.code === 'locked')) return null
    }
    await wait(pause)
  }
}

const itemsOf = (view: TownView): readonly ShowItem[] => view.gifts ?? view.sky ?? []

export type TownProps = { view: TownView; ownerKey: string; clock: Clock; refresh: () => Promise<void>; update: (part: Partial<TownView>) => void }

const NONE: Counts = { firework: 0, lantern: 0, capsule: 0 }
/** Pages the show may take over from. Someone in the middle of writing is left in peace. */
const canLeave = (step: string) => ['', 'saved', 'codes'].includes(step) || step.endsWith('-sent')

export function Town({ id, step }: { id: string; step: string }) {
  const { scene, trouble } = useStage()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [progress, setProgress] = useState(() => progressOf(id))
  const seen = progress !== ''
  const advance = (next: Progress) => {
    saveProgress(id, next)
    setProgress(next)
  }
  const latest = useRef(0)
  const arrived = arrivedKey(id)
  const path = `/newyear/t/${id}`

  const refresh = useCallback(
    async (quietly: boolean) => {
      const turn = ++latest.current
      try {
        const next = await load(id)
        if (turn !== latest.current) return
        setLoaded((before) => ({ ...next, badLink: next.badLink || (quietly && !!before?.badLink) }))
        setError(null)
      } catch (problem) {
        if (turn !== latest.current) return
        const known = problem instanceof ApiError ? problem : new ApiError(messageOf(problem))
        const gone = known.code === 'not_found'
        if (gone) forgetTown(id)
        // A failed check in the background leaves the page as it was.
        if (!quietly || gone) setError(known)
      }
    },
    [id],
  )
  const update = useCallback((part: Partial<TownView>) => {
    latest.current++
    setLoaded((now) => now && { ...now, view: { ...now.view, ...part } })
  }, [])

  useEffect(() => {
    setLoaded(null)
    void refresh(false)
  }, [id])
  useEffect(() => {
    if (arrived) void refresh(false)
  }, [arrived])

  const view = loaded?.view
  const ahead = loaded?.ahead ?? 0
  const clock = useMemo<Clock>(() => () => Date.now() + ahead, [ahead])
  const waiting = !!view && !view.open
  const opensAt = view?.opensAt ?? Infinity
  const soon = usePassed(opensAt - 60_000, clock)
  const nearly = usePassed(opensAt - COUNT * 1000, clock)
  const due = usePassed(opensAt, clock)

  // Until midnight more can arrive. In the last minute nothing but the clock matters.
  useEffect(() => {
    if (!waiting || soon) return
    const check = () => {
      if (!document.hidden) void refresh(true)
    }
    const timer = setInterval(check, 60_000)
    addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [waiting, soon, refresh])

  /** Midnight, fetched once however many ask for it. */
  const midnight = useRef<Promise<Loaded | null> | null>(null)
  const open = useCallback(() => {
    midnight.current ??= untilOpen(id).then((next) => {
      latest.current++
      if (next) setLoaded(next)
      else void refresh(false)
      if (!next?.view.open) midnight.current = null
      return next
    })
    return midnight.current
  }, [id, refresh])

  const ended = useCallback(
    (how: Ending) => {
      if (how !== 'early') {
        // Watching it again to the middle doesn't undo having seen it all.
        if (how === 'over' || !progressOf(id)) advance(how === 'over' ? 'read' : 'seen')
        // Looked up once more, for a wish that arrived in the very last moment.
        void (midnight.current ? midnight.current.then(() => refresh(true)) : open())
      }
      go(path, '', true)
    },
    [id, open, refresh],
  )

  // Ten seconds to go: the show takes over by itself, for whoever is looking.
  const ready = waiting && nearly && !!scene && canLeave(step)
  useEffect(() => {
    if (!ready || !view) return
    const midnightGifts = async () => {
      const next = await open()
      return next?.view.open ? itemsOf(next.view) : null
    }
    const begin = () => {
      const lead = view.opensAt - clock()
      if (document.hidden || isPlaying() || lead < 1200) return
      playShow({ lead, name: view.isOwner ? view.name : undefined, owner: view.name, gifts: midnightGifts, onEnd: ended })
    }
    begin()
    document.addEventListener('visibilitychange', begin)
    return () => document.removeEventListener('visibilitychange', begin)
  }, [ready])
  // Nobody was looking, or there is no sky to show: the page changes over quietly.
  useEffect(() => {
    if (waiting && due && !isPlaying()) void open()
  }, [waiting, due])

  // Someone has kept the page open until the capsules can be dug up.
  const capsulesDue = usePassed(view?.counts.capsule ? view.capsuleAt : Infinity, clock) && !!view?.open && !view.capsulesOpen
  useEffect(() => {
    if (!capsulesDue) return
    void refresh(true)
    const timer = setInterval(() => void refresh(true), 5000)
    return () => clearInterval(timer)
  }, [capsulesDue, refresh])

  const name = view?.name
  /** What the owner is trying out, until it is saved or put back. */
  const [trial, setTrial] = useState<TownLook | null>(null)
  const editing = step === 'edit' && !!view?.isOwner
  useEffect(() => {
    if (!editing) setTrial(null)
  }, [editing])
  useTownLook(view ? (editing && trial) || view.look : error ? DEFAULT_TOWN : undefined, name)
  // Once the show has been watched the snow is empty again, but for what is buried in it.
  const counts = view?.counts ?? NONE
  const gone = view?.open && seen
  const digging = !!view?.capsules?.length && step !== 'wishes'
  useWaiting(id, digging ? null : { firework: gone ? 0 : counts.firework, lantern: gone ? 0 : counts.lantern, capsule: view?.capsulesOpen ? 0 : counts.capsule })
  useEffect(() => {
    if (!view?.open) return
    scene?.setClock(0)
    scene?.setSpring(seen)
    return () => scene?.setSpring(false)
  }, [scene, view?.open, seen])

  useEffect(() => {
    if (view?.isOwner) saveLeft(id, { look: view.look, counts: view.counts })
  }, [view])

  useEffect(() => {
    document.title = name ? `${w.townOf(name)} · ${SITE}` : SITE
  }, [name, lang])

  if (error?.code === 'locked') {
    return (
      <Visit
        locked
        onOpened={(opened) => {
          if (opened === id) void refresh(false)
          else go(`/newyear/t/${opened}`, '', true)
        }}
      />
    )
  }
  if (error) return <Failed error={error} retry={() => void refresh(false)} />
  if (!loaded || !view) {
    return (
      <div class="finding" role="status">
        <span class="hidden">{w.finding}</span>
      </div>
    )
  }

  const summary = <TownTools view={view} />
  const { key, badLink } = loaded
  const again = () => refresh(true)
  if (!view.isOwner || !key) {
    return (
      <>
        {summary}
        {badLink && <Trouble>{w.badLink}</Trouble>}
        <Friend key={id} view={view} step={step} clock={clock} soon={soon} seen={seen} refresh={again} update={update} onWatched={ended} />
      </>
    )
  }

  const owner: TownProps = { view, ownerKey: key, clock, refresh: again, update }
  const remove = async (gift: Gift) => {
    try {
      await townApi.removeGift(id, gift.id, key)
      const without = (all?: Gift[]) => all?.filter((one) => one.id !== gift.id)
      void again()
      update({ gifts: without(view.gifts), capsules: without(view.capsules), counts: { ...view.counts, [gift.kind]: Math.max(0, view.counts[gift.kind] - 1) } })
      return ''
    } catch (problem) {
      return messageOf(problem)
    }
  }
  if (editing) return <>{summary}<Edit {...owner} look={trial ?? view.look} onChange={setTrial} /></>
  const codes = step === 'codes' && <OwnerCodes view={view} ownerKey={key} />
  if (step === 'capsule-sent') return <>{summary}<OwnSent view={view} /></>
  if (step.startsWith('capsule') && view.left.capsules > 0) return <>{summary}<SendGift view={view} step={step} ownerKey={key} refresh={again} update={update} /></>
  if (!view.open && soon) return <>{summary}<Soon {...owner} /></>
  return (
    <>
      {summary}
      {!view.open ? (
        <Waiting {...owner} saved={step === 'saved'} />
      ) : digging && view.capsules ? (
        <Dig view={view} capsules={view.capsules} onRemove={remove} />
      ) : seen || trouble ? (
        <After {...owner} onRemove={remove} onWatched={ended} read={progress === 'read'} onRead={() => advance('read')} />
      ) : (
        <Late {...owner} onWatched={ended} />
      )}
      {codes}
      {import.meta.env.DEV && <Rehearse view={view} />}
    </>
  )
}

function Failed({ error, retry }: { error: ApiError; retry: () => void }) {
  const missing = error.code === 'not_found'
  return (
    <div class="step" key="error">
      <Title>{missing ? w.townMissing : w.townFailed}</Title>
      <p role="alert">{error.message}</p>
      {missing ? (
        <Link to="/newyear/new" class="primary">
          {w.makeATown}
        </Link>
      ) : (
        <Primary onClick={retry}>{t.tryAgain}</Primary>
      )}
    </div>
  )
}

/** Renaming the sign keeps the same URL and owner credentials. */
function Edit({ view, ownerKey, look, onChange, refresh }: TownProps & { look: TownLook; onChange: (look: TownLook) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sign, setSign] = useState(view.name)
  const path = `/newyear/t/${view.id}`
  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await townApi.change(view.id, { look, name: sign.trim() }, ownerKey)
      saveTown({ id: view.id, key: ownerKey, name: sign.trim() })
      await refresh()
      play('sent')
      go(path, 'saved', true)
    } catch (problem) {
      setError(messageOf(problem))
      setBusy(false)
    }
  }
  return (
    <div class="step" key="edit">
      <Title>{w.editTitle}</Title>
      <label class="town-sign">{t.yourName}<input maxLength={TOWN_LIMITS.name} value={sign} onInput={e => setSign(e.currentTarget.value)} /></label>
      <LookTabs look={look} onChange={onChange} />
      <Trouble>{error}</Trouble>
      <div class="row">
        <Primary busy={busy} onClick={() => void save()}>
          {busy ? t.saving : t.save}
        </Primary>
        <Quiet onClick={() => go(path, '', true)}>{t.cancel}</Quiet>
      </div>
    </div>
  )
}
