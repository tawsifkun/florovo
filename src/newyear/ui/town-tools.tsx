import { w } from '../lang'
import { useState } from 'preact/hooks'
import type { TownView } from '../../../shared/newyear'
import { lang, t } from '../../lang'
import { Paper, Primary, Quiet, useCopy } from '../../ui/bits'
import { ShareIcon } from '../../ui/icons'
import { townLink } from '../links'
import { FireworkIcon, LanternIcon, CapsuleIcon } from './icons'

const words = () => ({
  en: ['Share', 'Link copied', 'Open in browser', 'Tap ••• and choose Open in external browser', 'Gifts', 'Senders', 'Fireworks', 'Lanterns', 'Capsules', 'Earlier gifts keep names sealed until they open.'],
  es: ['Compartir', 'Enlace copiado', 'Abrir en el navegador', 'Toca ••• y elige Abrir en navegador externo', 'Regalos', 'Remitentes', 'Fuegos', 'Faroles', 'Cápsulas', 'Los nombres de regalos anteriores se revelan al abrirlos.'],
  pt: ['Compartilhar', 'Link copiado', 'Abrir no navegador', 'Toque em ••• e escolha Abrir no navegador externo', 'Presentes', 'Remetentes', 'Fogos', 'Lanternas', 'Cápsulas', 'Os nomes dos presentes anteriores aparecem ao abrir.'],
})[lang]

function PublicLink({ url, copied }: { url: string; copied: boolean }) {
  return <label class="public-link">{copied ? words()[1] : t.copyLink}
    <input readOnly value={url} onFocus={e => e.currentTarget.select()} />
  </label>
}

export function ShareTown({ id }: { id: string }) {
  const url = townLink(id)
  const [result, setResult] = useState<boolean | null>(null)
  async function share() {
    setResult(null)
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare({ url }))) {
        await navigator.share({ url })
        return
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError' && !/Instagram/i.test(navigator.userAgent)) return
    }
    try {
      await navigator.clipboard.writeText(url)
      setResult(true)
    } catch { setResult(false) }
  }
  return <>
    <Primary icon={<ShareIcon />} onClick={() => void share()}>{w.shareTown}</Primary>
    {result !== null && <PublicLink url={url} copied={result} />}
  </>
}

function External({ id }: { id: string }) {
  const url = townLink(id)
  const copy = useCopy(url)
  const [shown, show] = useState(false)
  const android = /Android/i.test(navigator.userAgent)
  const intent = 'intent://' + new URL(url).host + new URL(url).pathname +
    '#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=' + encodeURIComponent(url) + ';end'
  return <aside class="browser-tip">
    {android ? <a class="quiet" href={intent}>{words()[2]}</a> : <span>{words()[3]}</span>}
    <Quiet onClick={() => { show(true); void copy.copy() }}>{copy.copied ? words()[1] : t.copyLink}</Quiet>
    {shown && !copy.copied && <PublicLink url={url} copied={false} />}
  </aside>
}

export function TownTools({ view }: { view: TownView }) {
  const [open, setOpen] = useState(false)
  const { firework, lantern, capsule } = view.counts
  const total = firework + lantern + capsule
  const labels = words()
  const names = { firework: labels[6], lantern: labels[7], capsule: labels[8] }
  return <>
    {/Instagram/i.test(navigator.userAgent) && <External id={view.id} />}
    <div class="gift-line">
      <div role="status">
        <b>{labels[4]} {total}</b>
        <span title={names.firework}><FireworkIcon /><span class="hidden">{names.firework}</span>{firework}</span>
        <span title={names.lantern}><LanternIcon /><span class="hidden">{names.lantern}</span>{lantern}</span>
        <span title={names.capsule}><CapsuleIcon /><span class="hidden">{names.capsule}</span>{capsule}</span>
      </div>
      {view.isOwner && total > 0 && <button type="button" onClick={() => setOpen(true)}>{labels[5]}</button>}
    </div>
    {view.isOwner && open && <Paper open label={labels[5]!} onClose={() => setOpen(false)}>
      <ol class="sender-roll">{view.senders?.map(({kind, from}, i) => <li key={i}><b>{from}</b><span>{names[kind]}</span></li>)}</ol>
      {(view.senders?.length ?? 0) < total && <p>{labels[9]}</p>}
    </Paper>}
  </>
}
