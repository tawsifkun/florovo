import { useEffect, useRef, useState } from 'preact/hooks'
import { type Codes, DEFAULT_LOOK, type GardenView, SITE } from '../../shared/garden'
import { showCode, tidyCode } from '../../shared/rules'
import { api, messageOf } from '../api'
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

  const both = codes ? `Tree code: ${showCode(codes.tree)}\nAccess code: ${showCode(codes.access)}\nUse them at ${visitPage()}` : ''
  const copy = useCopy(both)
  const keep = useCopy(privateLink)
  return (
    <div class="step" key="codes">
      <Title>Save your codes</Title>
      <p>
        <b>Keep them somewhere safe</b>, like your notes or a screenshot. Anyone you give both to can visit your garden at {visitPage()}.
      </p>
      <dl class="codes">
        <div>
          <dt>Tree code</dt>
          <dd>{codes ? showCode(codes.tree) : ' '}</dd>
        </div>
        <div>
          <dt>Access code</dt>
          <dd>{codes ? showCode(codes.access) : ' '}</dd>
        </div>
      </dl>
      <Trouble>{error}</Trouble>
      <div class="row">
        {error ? (
          <Primary onClick={load}>Try again</Primary>
        ) : (
          <Primary {...copyLabel(copy.copied, 'Copy both', <CopyIcon />)} disabled={!codes} onClick={() => void copy.copy()} />
        )}
        <Quiet onClick={() => go(`/g/${view.id}`, '', true)}>Go to my garden</Quiet>
      </div>
      {copy.status}
      <div>
        <p>Codes only let people visit. To get back in as the owner on another phone, you need your private link. Don’t share that one.</p>
        <Quiet {...copyLabel(keep.copied, 'Copy private link', <CopyIcon />)} onClick={() => void keep.copy()} />
        {keep.status}
      </div>
    </div>
  )
}

/** Both codes out of a pasted message, such as the one "Copy both" makes. A one-line field drops its line breaks. */
function pasted(text: string): Codes | null {
  const [, tree, access] = /tree code\W*([a-z0-9]{4}-?[a-z0-9]{4}).*?access code\W*([a-z0-9]{4}-?[a-z0-9]{4})/is.exec(text) ?? []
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
    document.title = `Visit a garden · ${SITE}`
  }, [])

  const change = (part: Partial<Codes>) => {
    setError('')
    setCodes({ ...codes, ...(pasted(Object.values(part)[0] ?? '') ?? part) })
  }
  const problem = (code: string) => (checked && tidyCode(code).length !== 8 ? 'This code has 8 letters and numbers.' : '')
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
      <Title>{locked ? 'This garden opens with codes' : 'Visit a garden'}</Title>
      <p>Type the two codes its owner gave you.</p>
      <div class="two">
        <Field label="Tree code" code value={codes.tree} max={200} error={problem(codes.tree)} enterKeyHint="next" onChange={(tree) => change({ tree })} />
        <Field label="Access code" code value={codes.access} max={200} error={problem(codes.access)} enterKeyHint="done" onChange={(access) => change({ access })} />
      </div>
      <Trouble>{error}</Trouble>
      <Primary type="submit" busy={busy}>
        {busy ? 'Opening…' : 'Open the garden'}
      </Primary>
    </form>
  )
}
