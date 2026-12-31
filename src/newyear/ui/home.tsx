import { Login, access } from './codes'
import { useEffect, useState } from 'preact/hooks'
import { SITE } from '../../../shared/garden'
import { type Counts, DEFAULT_TOWN } from '../../../shared/newyear'
import { lang } from '../../lang'
import { Title } from '../../ui/bits'
import { KeyIcon, PlusIcon } from '../../ui/icons'
import { Link } from '../../ui/router'
import { SupportButton } from '../../ui/support'
import { w } from '../lang'
import { usePhone, usePlainTown, useStage, useTownLook, useWaiting } from '../stage'
import { leftAs, myTowns } from '../store'
import { myMidnight, usePassed } from './clock'
import { HouseIcon, PlayIcon } from './icons'

/** What stands in the snow of the town on the front page, so it is clear what friends send. */
const SHOWN: Counts = { firework: 7, lantern: 3, capsule: 1 }

export function PhoneHeadline() {
  const over = usePassed(myMidnight())
  return over ? null : <Title>{w.phoneHero}</Title>
}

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
    document.title = lang === 'en' ? 'Florovo – A Little World Made for Your Friends' : `${SITE}: ${w.headline}`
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

  const short = usePhone() && !over
  const [login, setLogin] = useState(false)
  const deleted = step === 'deleted'
  const toTown = town && (
    <Link to={`/newyear/t/${town.id}`} class={over ? 'quiet' : 'primary'}>
      <HouseIcon />
      <span>{w.goTo(others.length ? town.name : undefined)}</span>
    </Link>
  )
  return (
    <div class="step town-front home-front" key="home">
      {!short && <Title big>
        {over ? <><span>{w.heroAfter[0]}</span> <span>{w.heroAfter[1]}</span></> : <>
          <span class="sky-compact">{w.phoneHero}</span>
          <span class="sky-title">{w.skyTitle} <em>{w.skyAccent}</em></span>
        </>}
      </Title>}
      {!over && !short && <p class="sky-intro">{w.skyIntro}</p>}
      <p role="status" class={deleted ? 'strong' : 'hidden'}>
        {deleted ? w.deleted : ''}
      </p>
      {over && <p>{w.pitchAfter}</p>}
      {over ? (
        town ? <Link to={`/newyear/t/${town.id}`} class="primary">
          <PlayIcon />
          <span>{w.startShow}</span>
        </Link> : <button type="button" class="primary" onClick={() => setLogin(true)}>
          <KeyIcon />
          <span>{access().login}</span>
        </button>
      ) : (
        (toTown ?? (
          <Link to="/newyear/new" class="primary">
            {w.makeMine}
          </Link>
        ))
      )}
      {!over && others.map((other) => (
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
        {!over && town && <Link to="/newyear/try" class="quiet">
          <PlayIcon />
          {w.watchAShow}
        </Link>}
        {(!over || town) && <button type="button" class="quiet" onClick={() => setLogin(true)}>
          <KeyIcon />
          {access().login}
        </button>}
      </div>
      <div class="home-info">
        <SupportButton />
        <a class="about-link" href="/about/">{lang === 'en' ? 'About Florovo' : 'Sobre Florovo'}</a>
      </div>
      {login && <Login close={() => setLogin(false)} />}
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
