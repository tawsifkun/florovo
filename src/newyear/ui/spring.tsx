import { EggMark } from '../../ui/icons'
import { w } from '../lang'

/** On to the other edition. An ordinary link, because the garden is a page of its own. `main` where it is the best thing left to do. */
export const Spring = ({ main }: { main?: boolean }) => (
  <section class="part">
    <h2>{w.springNext}</h2>
    <p>{w.springBody}</p>
    <a class={main ? 'primary' : 'quiet'} href="/new">
      <EggMark style={{ pattern: 'petals', base: main ? 'cream' : 'coral', mark: main ? 'coral' : 'cream' }} size={18} />
      <span>{w.easterGarden}</span>
    </a>
  </section>
)
