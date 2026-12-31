import { useEffect, useState } from 'preact/hooks'
import { SITE } from '../../../shared/garden'
import { type Counts, DEFAULT_TOWN, type Gift, type GiftStyle } from '../../../shared/newyear'
import { lang } from '../../lang'
import { Primary, Quiet, Title } from '../../ui/bits'
import { go, hasMoved, markMoved } from '../../ui/router'
import { w } from '../lang'
import { unlock } from '../sound'
import { useStage, useTownLook, useWaiting } from '../stage'
import { myTowns } from '../store'
import { OwnTown } from './bits'
import { myMidnight } from './clock'
import { AgainIcon, PlayIcon } from './icons'
import { Letters } from './letters'
import { LEAD } from './owner'
import { playShow, useMusic } from './show'
import { Spring } from './spring'

/** One for each of the made-up friends in w.samples, in the same order. */
const STYLES: GiftStyle[] = [
  { kind: 'firework', style: { shape: 'peony', main: 'scarlet', second: 'gold' } },
  { kind: 'firework', style: { shape: 'willow', main: 'honey', second: 'snow' } },
  { kind: 'firework', style: { shape: 'crackle', main: 'gold', second: 'ember' } },
  { kind: 'lantern', style: { form: 'globe', pattern: 'petals', paper: 'blush' } },
  { kind: 'firework', style: { shape: 'ring', main: 'ice', second: 'orchid' } },
  { kind: 'firework', style: { shape: 'palm', main: 'sea', second: 'lime' } },
  { kind: 'firework', style: { shape: 'spiral', main: 'orchid', second: 'lime' } },
  { kind: 'lantern', style: { form: 'house', pattern: 'plain', paper: 'amber' } },
]
const gifts = (): Gift[] => STYLES.map((gift, i) => ({ ...gift, ...w.samples[i]!, id: `try-${i}` }))
const COUNTS: Counts = { firework: STYLES.filter(({ kind }) => kind === 'firework').length, lantern: STYLES.filter(({ kind }) => kind === 'lantern').length, capsule: 0 }
const NONE: Counts = { firework: 0, lantern: 0, capsule: 0 }

/** A whole midnight with made-up friends, for people who want to see what they are asking for. */
export function Try() {
  const [town] = myTowns()
  useEffect(() => {
    go(town ? `/newyear/t/${town.id}` : '/newyear', '', true)
  }, [town?.id])
  return null
}

/** Retained sample implementation, not exposed by the public route. */
export function SampleShow() {
  const { scene, trouble } = useStage()
  const [seen, setSeen] = useState(false)
  useMusic()
  useTownLook(DEFAULT_TOWN, w.exampleName)
  useWaiting('try', seen ? NONE : COUNTS)
  useEffect(() => {
    document.title = `${w.watchShow} · ${SITE}`
  }, [lang])
  useEffect(() => scene?.setClock(seen ? 0 : null), [scene, seen])

  const start = () => {
    void unlock()
    playShow({
      lead: LEAD,
      name: w.exampleName,
      gifts: gifts(),
      onEnd: (how) => {
        markMoved()
        if (how !== 'early') setSeen(true)
      },
    })
  }
  // Whoever came here by pressing "Watch a show" has already asked for it.
  useEffect(() => {
    if (scene && hasMoved) start()
  }, [scene])

  const late = Date.now() >= myMidnight()
  const make = <OwnTown main={seen || !!trouble} label={w.makeMine} />
  if (seen || trouble) {
    return (
      <div class="step" key="end">
        <Title>{trouble ? w.example : w.exampleEnd}</Title>
        <p>{trouble ? w.exampleFailed : late ? w.exampleEndLate : w.exampleEndBody}</p>
        {make}
        {!trouble && (
          <Quiet icon={<AgainIcon />} onClick={start}>
            {w.watchAgain}
          </Quiet>
        )}
        <section class="part">
          <h2>{w.exampleWishes}</h2>
          <Letters gifts={gifts()} />
        </section>
        {late && <Spring main />}
      </div>
    )
  }
  return (
    <div class="step" key="start">
      <Title>{w.example}</Title>
      <p>{w.exampleBody}</p>
      <div class="row">
        <Primary icon={<PlayIcon />} disabled={!scene} onClick={start}>
          {w.startShow}
        </Primary>
        {make}
      </div>
    </div>
  )
}
