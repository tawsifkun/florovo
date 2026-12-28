import { saveTown } from '../store'
import { ApiError } from '../../api'
import { useEffect, useRef, useState } from 'preact/hooks'
import { type Codes, SITE } from '../../../shared/garden'
import type { TownView } from '../../../shared/newyear'
import { showCode, tidyCode } from '../../../shared/rules'
import { messageOf } from '../../api'
import { lang, t } from '../../lang'
import { copyLabel, Field, focusFirstProblem, Paper, Primary, Quiet, Title, Trouble, useCopy } from '../../ui/bits'
import { CopyIcon } from '../../ui/icons'
import { go } from '../../ui/router'
import { townApi } from '../api'
import { w } from '../lang'
import { visitPage } from '../links'
import { usePhone, usePlainTown } from '../stage'

export const access = () => ({
  en: { login: 'Log in to my town', mine: 'My access code', save: 'Save your access code', hint: 'Save this to log in on another device. Never share it.', copy: 'Copy access code', guest: 'Visitor codes', invalid: 'Check your private access code and try again.' },
  es: { login: 'Entrar en mi pueblo', mine: 'Mi código de acceso', save: 'Guarda tu código de acceso', hint: 'Guárdalo para entrar desde otro dispositivo. No lo compartas.', copy: 'Copiar código de acceso', guest: 'Códigos de visita', invalid: 'Revisa tu código privado e inténtalo de nuevo.' },
  pt: { login: 'Entrar na minha cidade', mine: 'Meu código de acesso', save: 'Guarde seu código de acesso', hint: 'Guarde para entrar em outro aparelho. Não compartilhe.', copy: 'Copiar código de acesso', guest: 'Códigos de visita', invalid: 'Confira seu código privado e tente de novo.' },
})[lang]

export function Login({ close }: { close: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const words = access()
  const login = async (key: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const town = await townApi.login(key)
      saveTown({ ...town, key })
      go('/newyear/t/' + town.id, '', true)
    } catch (problem) {
      setError(problem instanceof ApiError && problem.code === 'not_owner' ? words.invalid : messageOf(problem))
      setBusy(false)
    }
  }
  return <Paper open class="town-access" label={words.login} onClose={close}>
    <form class="access-body" onSubmit={event => {
      event.preventDefault()
      void login(String(new FormData(event.currentTarget).get('key')).replace(/\s/g, ''))
    }}>
      <label>{words.mine}
        <input type="password" required name="key" autoComplete="current-password" autoCapitalize="none" spellcheck={false} />
      </label>
      <Trouble>{error}</Trouble>
      <Primary type="submit" busy={busy}>{words.login}</Primary>
    </form>
  </Paper>
}

export function OwnerCodes({ view, ownerKey }: { view: TownView; ownerKey: string }) {
  const words = access()
  const copy = useCopy(ownerKey)
  const save = () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 440
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#142345'
    ctx.fillRect(0, 0, 1200, 440)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ffcc62'
    ctx.font = '42px Georgia'
    ctx.fillText('Florovo · ' + view.name, 600, 92, 1100)
    ctx.fillStyle = 'white'
    ctx.font = '40px monospace'
    ctx.fillText(ownerKey, 600, 215, 1120)
    ctx.font = '30px sans-serif'
    ctx.fillText(words.hint, 600, 340, 1100)
    const a = document.createElement('a')
    a.download = 'florovo-private.png'
    a.href = canvas.toDataURL()
    a.click()
  }
  return <Paper open class="town-access" label={words.save} onClose={() => go('/newyear/t/' + view.id, '', true)}>
    <div class="access-body">
      <p>{words.hint}</p>
      <code dir="ltr">{ownerKey}</code>
      <Primary {...copyLabel(copy.copied, words.copy, <CopyIcon />)} onClick={() => void copy.copy()} />
      {copy.status}
      <Quiet onClick={save}>{t.savePicture}</Quiet>
    </div>
  </Paper>
}

export function GuestCodes({ view, ownerKey, close }: { view: TownView; ownerKey: string; close: () => void }) {
  const phone = usePhone()
  const [codes, setCodes] = useState<Codes | null>(null)
  const [error, setError] = useState('')
  const load = () => {
    setError('')
    townApi.codes(view.id, ownerKey).then(setCodes, (problem) => setError(messageOf(problem)))
  }
  useEffect(load, [view.id, ownerKey])

  const both = codes ? `${w.townCode}: ${showCode(codes.tree)}\n${t.accessCode}: ${showCode(codes.access)}\n${t.useAt(visitPage)}` : ''
  const copy = useCopy(both)
  const [keepSafe, andThen] = w.saveCodesBody(visitPage)
  const body = (
    <div class="step" key="codes">
      {!phone && <Title>{w.saveCodes}</Title>}
      <p>
        {phone ? <>{w.phoneCodes} {visitPage}.</> : <><b>{keepSafe}</b>{andThen}</>}
      </p>
      <dl class="codes">
        <div>
          <dt>{w.townCode}</dt>
          <dd>{codes ? showCode(codes.tree) : ' '}</dd>
        </div>
        <div>
          <dt>{t.accessCode}</dt>
          <dd>{codes ? showCode(codes.access) : ' '}</dd>
        </div>
      </dl>
      <Trouble>{error}</Trouble>
      <div class="row even">
        {error ? (
          <Primary onClick={load}>{t.tryAgain}</Primary>
        ) : (
          <Primary {...copyLabel(copy.copied, t.copyBoth, <CopyIcon />)} disabled={!codes} onClick={() => void copy.copy()} />
        )}
        <Quiet onClick={close}>{w.goTo()}</Quiet>
      </div>
      {copy.status}
    </div>
  )
  return <Paper open label={access().guest} class="town-codes" onClose={close}>{body}</Paper>
}

/** Both codes out of a pasted message, in any language: the first two of the shape XXXX-XXXX. */
function pasted(text: string): Codes | null {
  const [tree, access] = text.match(/[a-z0-9]{4}-[a-z0-9]{4}/gi) ?? []
  return tree && access ? { tree, access } : null
}

/** Where friends type the codes. `locked` is for a town whose link alone isn't enough. */
export function Visit({ locked, onOpened }: { locked?: boolean; onOpened?: (id: string) => void }) {
  const [codes, setCodes] = useState<Codes>({ tree: '', access: '' })
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  usePlainTown()
  useEffect(() => {
    document.title = `${w.visit} · ${SITE}`
  }, [lang])

  const change = (part: Partial<Codes>) => {
    setError('')
    setCodes({ ...codes, ...(pasted(Object.values(part)[0] ?? '') ?? part) })
  }
  const problem = (code: string) => (checked && tidyCode(code).length !== 8 ? t.codeLength : '')
  const open = async () => {
    setChecked(true)
    if (tidyCode(codes.tree).length !== 8 || tidyCode(codes.access).length !== 8) return void focusFirstProblem(form.current)
    setBusy(true)
    setError('')
    try {
      const { id } = await townApi.visit(codes)
      if (onOpened) onOpened(id)
      else go(`/newyear/t/${id}`)
    } catch (trouble) {
      setError(messageOf(trouble))
      setBusy(false)
    }
  }
  return (
    <form
      ref={form}
      class="step"
      key="visit"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) void open()
      }}
    >
      <Title>{locked ? w.opensWithCodes : w.visit}</Title>
      <p>{t.typeCodes}</p>
      <div class="two">
        <Field label={w.townCode} code value={codes.tree} max={200} error={problem(codes.tree)} enterKeyHint="next" onChange={(tree) => change({ tree })} />
        <Field label={t.accessCode} code value={codes.access} max={200} error={problem(codes.access)} enterKeyHint="done" onChange={(access) => change({ access })} />
      </div>
      <Trouble>{error}</Trouble>
      <Primary type="submit" busy={busy}>
        {busy ? t.opening : w.openTown}
      </Primary>
    </form>
  )
}
