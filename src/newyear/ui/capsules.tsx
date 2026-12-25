import { useState } from 'preact/hooks'
import type { Gift, TownView } from '../../../shared/newyear'
import { clearedAt } from '../../../shared/newyear-rules'
import { t } from '../../lang'
import { Primary, Quiet, Title } from '../../ui/bits'
import { NoteIcon } from '../../ui/icons'
import { go, markMoved } from '../../ui/router'
import { w } from '../lang'
import { playNight } from '../sound'
import { useStage, useWaiting } from '../stage'
import { dug, saveDug } from '../store'
import { shortDate } from './clock'
import { CapsuleIcon } from './icons'
import { Letter, Letters } from './letters'

/** December 31, 2027: the predictions come up out of the snow one by one, and stay as a list. */
export function Dig({ view, capsules, onRemove }: { view: TownView; capsules: readonly Gift[]; onRemove: (gift: Gift) => Promise<string> }) {
  const { scene } = useStage()
  const { id } = view
  const [out, setOut] = useState(() => dug(id))
  const [open, setOpen] = useState<Gift | null>(null)
  const [busy, setBusy] = useState(false)
  const buried = capsules.filter((capsule) => !out.includes(capsule.id))
  const found = capsules.filter((capsule) => out.includes(capsule.id))
  useWaiting(`${id}-capsules`, { firework: 0, lantern: 0, capsule: buried.length })

  const dig = async () => {
    const next = buried[0]
    if (!next || next.kind !== 'capsule' || busy) return
    setBusy(true)
    playNight('dig')
    try {
      await scene?.openCapsule(next.style)
    } catch (problem) {
      console.error(problem)
    }
    saveDug(id, [...out, next.id])
    setOpen(next)
    setBusy(false)
  }
  const close = () => {
    markMoved()
    // Listed only now, so the page keeps its size while the capsule stands open in front of the town.
    setOut(dug(id))
    setOpen(null)
  }
  const done = buried.length === 0
  return (
    <>
      <div class="step" key={done && !open ? 'dug' : 'dig'}>
        <Title>{done && !open ? w.allDug : w.digTitle}</Title>
        <p>{done && !open ? w.allDugBody(shortDate(clearedAt(view, capsules.length))) : w.digBody(capsules.length)}</p>
        {!done && (
          <Primary busy={busy} icon={<CapsuleIcon />} onClick={() => void dig()}>
            {busy ? w.digging : found.length ? w.digNext(buried.length) : w.digFirst}
          </Primary>
        )}
        {found.length > 0 && (
          <section class="part">
            <h2>{w.predictions}</h2>
            <Letters gifts={found} onRemove={onRemove} />
          </section>
        )}
        {!!view.gifts?.length && (
          <Quiet icon={<NoteIcon />} onClick={() => go(`/newyear/t/${id}`, 'wishes')}>
            {w.readWishes}
          </Quiet>
        )}
      </div>
      <Letter
        gift={open}
        button={buried.length > 1 ? w.backToTown : t.done}
        onButton={close}
        onClose={close}
        onRemove={async (gift) => {
          const problem = await onRemove(gift)
          if (!problem) close()
          return problem
        }}
      />
    </>
  )
}
