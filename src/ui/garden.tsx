import { useCallback, useEffect, useRef, useState } from 'preact/hooks'
import { DEFAULT_LOOK, type Egg, type GardenView, LIMITS, type Look, SITE } from '../../shared/garden'
import { api, ApiError, messageOf } from '../api'
import { Confirm, copyLabel, Primary, Quiet, Title, Trouble, useCopy } from './bits'
import { OwnerCodes, Visit } from './codes'
import { Hunt } from './hunt'
import { CopyIcon, ShareIcon } from './icons'
import { LookTabs } from './pages'
import { go, Link } from './router'
import { play } from '../sound'
import { useLook, useShower, useStage } from './stage'
import { arrivedKey, clearArrivedKey, forgetGarden, ownedGarden, saveGarden } from './store'
import { Story } from './story'
import { Visitor } from './visitor'
import { countdown, eggs, huntDay, shortDate, whose } from './words'

type Loaded = { view: GardenView; key: string | undefined; badLink: boolean }

/** The garden as the server wrote it into the page, once. Later looks always ask again. */
function written(id: string): GardenView | undefined {
  const element = document.getElementById('garden-data')
  element?.remove()
  const view = element?.textContent ? (JSON.parse(element.textContent) as GardenView) : undefined
  return view?.id === id ? view : undefined
}

async function load(id: string): Promise<Loaded> {
  let badLink = false
  const arrived = arrivedKey(id)
  if (arrived) {
    const view = await api.view(id, arrived)
    clearArrivedKey(id)
    if (view.isOwner) {
      saveGarden({ id, key: arrived, name: view.name })
      return { view, key: arrived, badLink }
    }
    badLink = true
  }
  const key = ownedGarden(id)?.key
  const view = (key ? undefined : written(id)) ?? (await api.view(id, key))
  if (view.isOwner && view.key) saveGarden({ id, key: view.key, name: view.name })
  return { view, key: key ?? view.key, badLink }
}

export function Garden({ id, step }: { id: string; step: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const latest = useRef(0)
  const arrived = arrivedKey(id)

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
        if (gone) forgetGarden(id)
        // A failed check in the background leaves the page as it was.
        if (!quietly || gone) setError(known)
      }
    },
    [id],
  )

  useEffect(() => {
    setLoaded(null)
    void refresh(false)
  }, [id])
  useEffect(() => {
    if (arrived) void refresh(false)
  }, [arrived])

  // Once the hunt is open nothing more can arrive, so checking stops.
  const waiting = loaded !== null && !loaded.view.open
  useEffect(() => {
    if (!waiting) return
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
  }, [waiting, refresh])

  const view = loaded?.view
  const name = view?.name
  /** What the owner is trying out, until it is saved or put back. */
  const [trial, setTrial] = useState<Look | null>(null)
  const editing = step === 'edit' && !!view?.isOwner
  useEffect(() => {
    if (!editing) setTrial(null)
  }, [editing])
  useLook(view ? { ...DEFAULT_LOOK, ...view.look, ...(editing && trial) } : error ? DEFAULT_LOOK : undefined, name)
  useEffect(() => {
    document.title = name ? `${whose(name)} garden · ${SITE}` : SITE
  }, [name])

  if (error?.code === 'locked') {
    return (
      <Visit
        locked
        onOpened={(opened) => {
          if (opened === id) void refresh(false)
          else go(`/g/${opened}`, '', true)
        }}
      />
    )
  }
  if (error) {
    const missing = error.code === 'not_found'
    return (
      <div class="step" key="error">
        <Title>{missing ? 'This garden isn’t here' : 'The garden didn’t load'}</Title>
        <p role="alert">{error.message}</p>
        <div class="row">
          {missing ? (
            <Link to="/new" class="primary">
              Make a garden
            </Link>
          ) : (
            <Primary onClick={() => void refresh(false)}>Try again</Primary>
          )}
        </div>
      </div>
    )
  }
  if (!loaded || !view) {
    return (
      <div class="finding" role="status">
        <span class="hidden">Finding the garden…</span>
      </div>
    )
  }

  const { key, badLink } = loaded
  if (editing && key) {
    return <Edit view={view} ownerKey={key} look={trial ?? { ...DEFAULT_LOOK, ...view.look }} onChange={setTrial} refresh={() => refresh(true)} />
  }
  if (step === 'codes' && view.isOwner && key) return <OwnerCodes view={view} ownerKey={key} privateLink={`${location.origin}/g/${id}#k=${key}`} />
  /** The hunt keeps its own list. This one is what it starts from when the owner comes back from changing the garden. */
  const updateEggs = (change: (eggs: Egg[]) => Egg[]) =>
    setLoaded((now) => now && { ...now, view: { ...now.view, eggs: now.view.eggs && change(now.view.eggs) } })
  return (
    <>
      {badLink && <Trouble>That private link didn’t fit this garden. Check that you copied all of it.</Trouble>}
      {view.isOwner && key ? (
        view.open ? (
          <OwnerHunt view={view} ownerKey={key} updateEggs={updateEggs} />
        ) : (
          <Waiting view={view} ownerKey={key} saved={step === 'saved'} refresh={() => refresh(true)} />
        )
      ) : (
        <Visitor key={id} view={view} step={step} refresh={() => refresh(true)} />
      )}
    </>
  )
}

const isCancel = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

type OwnerProps = { view: GardenView; ownerKey: string; refresh: () => Promise<void> }

/** Changes how a planted garden looks. Its eggs, name, link and codes all stay. */
function Edit({ view, ownerKey, look, onChange, refresh }: OwnerProps & { look: Look; onChange: (look: Look) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await api.change(view.id, { look }, ownerKey)
      await refresh()
      play('sent')
      go(`/g/${view.id}`, 'saved', true)
    } catch (problem) {
      setError(messageOf(problem))
      setBusy(false)
    }
  }
  return (
    <div class="step" key="edit">
      <Title>Edit your garden</Title>
      <LookTabs look={look} onChange={onChange} />
      <Trouble>{error}</Trouble>
      <div class="row">
        <Primary busy={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save changes'}
        </Primary>
        <Quiet onClick={() => go(`/g/${view.id}`, '', true)}>Cancel</Quiet>
      </div>
    </div>
  )
}

function Waiting({ view, ownerKey, saved, refresh }: OwnerProps & { saved: boolean }) {
  const { trouble } = useStage()
  const { id, name, count, closed, locked } = view
  const link = `${location.origin}/g/${id}`
  const privateLink = `${link}#k=${ownerKey}`
  const share = useCopy(link)
  const [more, setMore] = useState(false)
  useShower(id, count, { more: true })
  const [story, setStory] = useState(false)
  const [changing, setChanging] = useState(false)
  const [error, setError] = useState('')
  const change = async (what: { closed?: boolean; locked?: boolean }) => {
    setChanging(true)
    setError('')
    try {
      await api.change(id, what, ownerKey)
      await refresh()
    } catch (problem) {
      setError(messageOf(problem))
    }
    setChanging(false)
  }

  const canSend = 'share' in navigator
  const send = async () => {
    if (canSend) {
      try {
        await navigator.share({
          title: `${whose(name)} garden`,
          text: 'I made a little garden. Hide an egg in it with a note inside, and I’ll come looking on Easter.',
          url: link,
        })
        return
      } catch (problem) {
        if (isCancel(problem)) return
      }
    }
    await share.copy()
  }

  return (
    <div class="step" key="waiting">
      <Title>{whose(name)} garden</Title>
      <div>
        <p role="status" class="strong">
          {count === 0 ? 'No eggs yet. Share the link to get the first one.' : `${eggs(count)} hidden. No peeking.`}
          {closed && ' New eggs are stopped.'}
        </p>
        <p>
          {saved && 'Your changes are saved. '}
          {locked && 'Only people with your codes can visit. '}
          {countdown(view.opensAt, view.holiday)}
        </p>
      </div>
      <div class="row close">
        {trouble ? (
          <Primary {...copyLabel(share.copied, 'Copy link', <CopyIcon />)} onClick={() => void share.copy()} />
        ) : (
          <>
            <Primary icon={<ShareIcon />} onClick={() => setStory(true)}>
              Share to my story
            </Primary>
            <Quiet {...copyLabel(share.copied, 'Copy link', <CopyIcon />)} onClick={() => void share.copy()} />
          </>
        )}
      </div>
      {share.status}
      <Trouble>{error}</Trouble>
      <div>
        <div class="row">
          {canSend && <Quiet onClick={() => void send()}>Send link</Quiet>}
          <Quiet onClick={() => go(`/g/${id}`, 'edit')}>Edit garden</Quiet>
          <Quiet onClick={() => go(`/g/${id}`, 'codes')}>Codes</Quiet>
          <Quiet expanded={more} controls="more" onClick={() => setMore(!more)}>
            Options
          </Quiet>
        </div>
        {more && (
          <div class="drawer" id="more">
            <Quiet busy={changing} onClick={() => void change({ closed: !closed })}>
              {closed ? 'Allow new eggs' : 'Stop new eggs'}
            </Quiet>
            <Quiet busy={changing} onClick={() => void change({ locked: !locked })}>
              {locked ? 'Let anyone with the link visit' : 'Only let people with codes visit'}
            </Quiet>
            <Confirm
              label="Make new codes"
              question="Make new codes? The old ones stop working straight away."
              yes="Make new ones"
              no="Keep these"
              onYes={async () => {
                setError('')
                try {
                  await api.newCodes(id, ownerKey)
                  go(`/g/${id}`, 'codes')
                } catch (problem) {
                  setError(messageOf(problem))
                }
              }}
            />
            <Confirm
              label="Delete this garden"
              question={
                count === 0
                  ? 'Delete this garden? You can’t get it back.'
                  : `Delete this garden and the ${count === 1 ? 'egg' : eggs(count)} in it? You can’t get them back.`
              }
              yes="Delete it"
              no="Keep it"
              onYes={async () => {
                setError('')
                try {
                  await api.remove(id, ownerKey)
                  forgetGarden(id)
                  go('/', 'deleted', true)
                } catch (problem) {
                  setError(messageOf(problem))
                }
              }}
            />
          </div>
        )}
      </div>
      {!trouble && <Story view={view} link={link} privateLink={privateLink} open={story} onClose={() => setStory(false)} />}
    </div>
  )
}

type HuntOwner = { view: GardenView; ownerKey: string; updateEggs: (change: (eggs: Egg[]) => Egg[]) => void }
function OwnerHunt({ view, ownerKey, updateEggs }: HuntOwner) {
  const { id, name } = view
  const leaves = shortDate(view.opensAt + LIMITS.keepDays * 86_400_000)
  return (
    <Hunt
      id={id}
      eggs={view.eggs ?? []}
      title={`Happy Easter, ${name}`}
      intro="Turn the garden and tap any egg you spot. Rest on one to see who it’s from."
      more={
        <>
          <Quiet onClick={() => go(`/g/${id}`, 'edit')}>Edit garden</Quiet>
          <Quiet onClick={() => go(`/g/${id}`, 'codes')}>Codes</Quiet>
        </>
      }
      onFound={async (egg) => {
        updateEggs((all) => all.map((one) => (one.id === egg.id ? { ...one, found: true } : one)))
        const save = () => api.found(id, egg.id, ownerKey)
        await save().catch(() => new Promise((wait) => setTimeout(wait, 2500)).then(save))
      }}
      onRemove={async (egg) => {
        try {
          await api.removeEgg(id, egg.id, ownerKey)
          updateEggs((all) => all.filter((one) => one.id !== egg.id))
          return ''
        } catch (problem) {
          return messageOf(problem)
        }
      }}
      end={(total) =>
        total === 0 && view.eggs?.length
          ? { title: 'That was the last egg', body: <p>There’s nothing left to find. The garden is cleared away after {leaves}.</p> }
          : total === 0
          ? {
              title: 'No eggs this time',
              body: (
                <p>
                  Nobody hid one before the hunt opened on {huntDay(view.holiday)}. The garden is still yours to look around until {leaves}.
                </p>
              ),
            }
          : {
              title: total === 1 ? 'You found the only egg' : `You found all ${total}`,
              body: <p>The notes stay here until {leaves}, then the garden is cleared away. Save any you want to keep.</p>,
            }
      }
    />
  )
}
