import { useEffect } from 'preact/hooks'
import { SITE } from '../../../shared/garden'
import { type Counts, DEFAULT_TOWN } from '../../../shared/newyear'
import { lang } from '../../lang'
import { Title } from '../../ui/bits'
import { EggMark, KeyIcon, PlusIcon } from '../../ui/icons'
import { Link } from '../../ui/router'
import { SupportButton } from '../../ui/support'
import { w } from '../lang'
import { usePlainTown, useStage, useTownLook, useWaiting } from '../stage'
import { leftAs, myTowns } from '../store'
import { myMidnight, SmallCountdown, usePassed } from './clock'
import { HouseIcon, PlayIcon } from './icons'
import { NEW_GARDEN } from './spring'

/** What stands in the snow of the town on the front page, so it is clear what friends send. */
const SHOWN: Counts = { firework: 7, lantern: 3, capsule: 1 }

export function Home({ step }: { step: string }) {
  const { scene } = useStage()
  const midnight = myMidnight()
  const over = usePassed(midnight)
  const [town, ...others] = myTowns()
  // Whoever has a town finds it here as they left it.
  const mine = town && leftAs(town.id)
  useTownLook(mine?.look ?? DEFAULT_TOWN, mine && town.name)
  useWaiting(mine ? `home ${town.id}` : 'home', over ? undefined : (mine?.counts ?? SHOWN))
  useEffect(() => {
    document.title = `${SITE}: ${w.headline}`
  }, [lang])
  useEffect(() => {
    scene?.setClock(over ? 0 : null)
    scene?.setSpring(over)
    scene?.ambient(true)
    return () => {
      scene?.ambient(false)
      scene?.setSpring(false)
    }
  }, [scene, over])

  const hero = over ? w.heroAfter : w.hero
  const deleted = step === 'deleted'
  const toTown = town && (
    <Link to={`/newyear/t/${town.id}`} class={over ? 'quiet' : 'primary'}>
      <HouseIcon />
      <span>{w.goTo(others.length ? town.name : undefined)}</span>
    </Link>
  )
  return (
    <div class="step" key="home">
      <Title big>
        <span>{hero[0]}</span> <span>{hero[1]}</span>
      </Title>
      <p role="status" class={deleted ? 'strong' : 'hidden'}>
        {deleted ? w.deleted : ''}
      </p>
      <p>{over ? w.pitchAfter : town && !deleted ? w.welcome(others.length + 1) : w.pitch}</p>
      {!over && <SmallCountdown until={midnight} />}
      {over ? (
        <a class="primary" href={NEW_GARDEN}>
          <EggMark style={{ pattern: 'petals', base: 'cream', mark: 'coral' }} size={18} />
          <span>{w.easterGarden}</span>
        </a>
      ) : (
        (toTown ?? (
          <Link to="/newyear/new" class="primary">
            {w.makeMine}
          </Link>
        ))
      )}
      {over && toTown}
      {others.map((other) => (
        <Link key={other.id} to={`/newyear/t/${other.id}`} class="quiet">
          <HouseIcon />
          <span>{w.goTo(other.name)}</span>
        </Link>
      ))}
      <div class="tiles">
        {town && !over && (
          <Link to="/newyear/new" class="quiet">
            <PlusIcon />
            {w.makeAnother}
          </Link>
        )}
        <Link to="/newyear/try" class="quiet">
          <PlayIcon />
          {town || over ? w.watchAShow : w.showFirst}
        </Link>
        <Link to="/newyear/visit" class="quiet">
          <KeyIcon />
          {w.haveCodes}
        </Link>
      </div>
      <SupportButton />
    </div>
  )
}

export function NotFound() {
  usePlainTown()
  useEffect(() => {
    document.title = `${w.noPage} · ${SITE}`
  }, [lang])
  return (
    <div class="step" key="lost">
      <Title>{w.noPage}</Title>
      <p>{w.noPageBody}</p>
      <Link to="/newyear" class="primary">
        {w.toStart}
      </Link>
    </div>
  )
}
