import { useState } from 'preact/hooks'
import type { TownView } from '../../../shared/newyear'
import { Quiet, Trouble } from '../../ui/bits'
import { go } from '../../ui/router'
import { saveDug, saveProgress } from '../store'

type What = 'midnight' | 'capsules' | 'back'

/**
 * Moves this town's midnight in the local database, to see the show before the year ends.
 * Only the dev site has this: town.tsx leaves it out of the built one, and the address it calls is part of `npm run dev`.
 */
export function Rehearse({ view }: { view: TownView }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const move = async (what: What) => {
    setBusy(true)
    setError('')
    const response = await fetch(`/__midnight?${new URLSearchParams({ town: view.id, what, in: '16' })}`, { method: 'POST' }).catch(() => undefined)
    if (!response?.ok) {
      setBusy(false)
      return setError('That didn’t work. Is the local server running?')
    }
    // As if nobody had watched or dug here yet.
    if (what !== 'capsules') saveProgress(view.id, '')
    saveDug(view.id, [])
    go(`/newyear/t/${view.id}`, '', true)
    location.reload()
  }
  const moved = view.open || view.opensAt - Date.now() < 60_000
  return (
    <section class="part rehearse">
      <p class="hint">Only on this computer, for trying things out. Visitors never see these.</p>
      <div class="row">
        <Quiet busy={busy} onClick={() => void move('midnight')}>
          Preview midnight
        </Quiet>
        {view.counts.capsule > 0 && !view.capsulesOpen && (
          <Quiet busy={busy} onClick={() => void move('capsules')}>
            Preview capsule day
          </Quiet>
        )}
        {moved && (
          <Quiet busy={busy} onClick={() => void move('back')}>
            Back to the real dates
          </Quiet>
        )}
      </div>
      <Trouble>{error}</Trouble>
    </section>
  )
}
