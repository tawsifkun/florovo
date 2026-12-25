import { useEffect, useRef, useState } from 'preact/hooks'
import { type Codes, SITE } from '../../../shared/garden'
import type { TownView } from '../../../shared/newyear'
import { showCode, tidyCode } from '../../../shared/rules'
import { messageOf } from '../../api'
import { lang, t } from '../../lang'
import { copyLabel, Field, focusFirstProblem, Primary, Quiet, Title, Trouble, useCopy } from '../../ui/bits'
import { CopyIcon } from '../../ui/icons'
import { go } from '../../ui/router'
import { townApi } from '../api'
import { w } from '../lang'
import { usePlainTown } from '../stage'

const visitPage = () => `${location.host}/newyear/visit`

/** The owner's own page of codes, shown once after building and whenever they come back to it. */
export function OwnerCodes({ view, ownerKey, privateLink }: { view: TownView; ownerKey: string; privateLink: string }) {
  const [codes, setCodes] = useState<Codes | null>(null)
  const [error, setError] = useState('')
  const load = () => {
    setError('')
    townApi.codes(view.id, ownerKey).then(setCodes, (problem) => setError(messageOf(problem)))
  }
  useEffect(load, [view.id, ownerKey])

  const both = codes ? `${w.townCode}: ${showCode(codes.tree)}\n${t.accessCode}: ${showCode(codes.access)}\n${t.useAt(visitPage())}` : ''
  const copy = useCopy(both)
  const [keepSafe, andThen] = w.saveCodesBody(visitPage())
  const keep = useCopy(privateLink)
  return (
    <div class="step" key="codes">
      <Title>{w.saveCodes}</Title>
      <p>
        <b>{keepSafe}</b>
        {andThen}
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
        <Quiet onClick={() => go(`/newyear/t/${view.id}`, '', true)}>{w.goTo()}</Quiet>
      </div>
      {copy.status}
      <section class="part">
        <p>{t.codesOnlyVisit}</p>
        <Quiet {...copyLabel(keep.copied, t.copyPrivate, <CopyIcon />)} onClick={() => void keep.copy()} />
        {keep.status}
      </section>
    </div>
  )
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
