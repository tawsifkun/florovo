import { useEffect, useRef, useState } from 'preact/hooks'
import { type Codes, DEFAULT_LOOK, type GardenView, SITE } from '../../shared/garden'
import { showCode, tidyCode } from '../../shared/rules'
import { api, messageOf } from '../api'
import { lang, t } from '../lang'
import { copyLabel, Field, focusFirstProblem, Primary, Quiet, Title, Trouble, useCopy } from './bits'
import { CopyIcon } from './icons'
import { go } from './router'
import { useLook } from './stage'

const visitPage = () => `${location.host}/visit`

/** The owner's own page of codes, shown once after planting and whenever they come back to it. */
export function OwnerCodes({ view, ownerKey, privateLink }: { view: GardenView; ownerKey: string; privateLink: string }) {
  const [codes, setCodes] = useState<Codes | null>(null)
  const [error, setError] = useState('')
  const load = () => {
    setError('')
    api.codes(view.id, ownerKey).then(setCodes, (problem) => setError(messageOf(problem)))
  }
  useEffect(load, [view.id, ownerKey])

  const both = codes ? `${t.treeCode}: ${showCode(codes.tree)}\n${t.accessCode}: ${showCode(codes.access)}\n${t.useAt(visitPage())}` : ''
  const copy = useCopy(both)
  const [keepSafe, andThen] = t.saveCodesBody(visitPage())
  const keep = useCopy(privateLink)
  return (
    <div class="step" key="codes">
      <Title>{t.saveCodes}</Title>
      <p>
        <b>{keepSafe}</b>
        {andThen}
      </p>
      <dl class="codes">
        <div>
          <dt>{t.treeCode}</dt>
          <dd>{codes ? showCode(codes.tree) : ' '}</dd>
        </div>
        <div>
          <dt>{t.accessCode}</dt>
          <dd>{codes ? showCode(codes.access) : ' '}</dd>
        </div>
      </dl>
      <Trouble>{error}</Trouble>
      <div class="row">
        {error ? (
          <Primary onClick={load}>{t.tryAgain}</Primary>
        ) : (
          <Primary {...copyLabel(copy.copied, t.copyBoth, <CopyIcon />)} disabled={!codes} onClick={() => void copy.copy()} />
        )}
        <Quiet onClick={() => go(`/g/${view.id}`, '', true)}>{t.goTo()}</Quiet>
      </div>
      {copy.status}
      <div>
        <p>{t.codesOnlyVisit}</p>
        <Quiet {...copyLabel(keep.copied, t.copyPrivate, <CopyIcon />)} onClick={() => void keep.copy()} />
        {keep.status}
      </div>
    </div>
  )
}

/** Both codes out of a pasted message, such as the one "Copy both" makes in any language. A one-line field drops its line breaks. */
function pasted(text: string): Codes | null {
  const [, tree, access] =
    /(?:tree code|código del árbol|código da árvore)\W*([a-z0-9]{4}-?[a-z0-9]{4}).*?(?:access code|código de (?:acceso|acesso))\W*([a-z0-9]{4}-?[a-z0-9]{4})/is.exec(
      text.normalize('NFC'),
    ) ?? []
  return tree && access ? { tree, access } : null
}

/** Where friends type the codes. `locked` is for a garden whose link alone isn't enough. */
export function Visit({ locked, onOpened }: { locked?: boolean; onOpened?: (id: string) => void }) {
  const [codes, setCodes] = useState<Codes>({ tree: '', access: '' })
  const [checked, setChecked] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  useLook(DEFAULT_LOOK)
  useEffect(() => {
    document.title = `${t.visit} · ${SITE}`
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
      const { id } = await api.visit(codes)
      if (onOpened) onOpened(id)
      else go(`/g/${id}`)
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
      <Title>{locked ? t.opensWithCodes : t.visit}</Title>
      <p>{t.typeCodes}</p>
      <div class="two">
        <Field label={t.treeCode} code value={codes.tree} max={200} error={problem(codes.tree)} enterKeyHint="next" onChange={(tree) => change({ tree })} />
        <Field label={t.accessCode} code value={codes.access} max={200} error={problem(codes.access)} enterKeyHint="done" onChange={(access) => change({ access })} />
      </div>
      <Trouble>{error}</Trouble>
      <Primary type="submit" busy={busy}>
        {busy ? t.opening : t.openGarden}
      </Primary>
    </form>
  )
}
