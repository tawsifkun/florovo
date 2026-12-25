import { useEffect, useRef, useState } from 'preact/hooks'
import type { FireworkStyle, TownView } from '../../../shared/newyear'
import { lang, t } from '../../lang'
import { Paper, Primary, Quiet, Trouble } from '../../ui/bits'
import { CopyIcon } from '../../ui/icons'
import { w } from '../lang'
import { useStage } from '../stage'

/*
 * Websites can't open Instagram's story editor themselves. What works is the phone's own share sheet
 * with a picture and nothing else: adding text or a link makes Instagram disappear from it. So the
 * link travels on the clipboard, ready for a Link sticker.
 */

const NAME = 'florovo-story.jpg'
const TYPE = 'image/jpeg'

/** Browsers inside other apps, where sharing and saving files mostly doesn't work. */
const insideApp = /Instagram|FBAN|FBAV|FB_IAB|musical_ly|Bytedance|TikTok|Snapchat|Pinterest|Twitter|Line\/|; wv\)/i.test(navigator.userAgent)
const onPhone = matchMedia('(pointer: coarse)').matches

type Way = 'share' | 'save' | 'hold'
function bestWay(): Way {
  if (insideApp) return 'hold'
  try {
    const files = [new File(['x'], NAME, { type: TYPE })]
    // Computers can share files too, but not to Instagram.
    if (onPhone && navigator.canShare?.({ files })) return 'share'
  } catch {
    // Very old browsers can't even make a File.
  }
  return 'save'
}

type Picture = { file: File; src: string }

const whenIdle = (run: () => void) => {
  if ('requestIdleCallback' in window) {
    const id = requestIdleCallback(run, { timeout: 3000 })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(run, 800)
  return () => clearTimeout(id)
}

const asDataUrl = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done(String(reader.result))
    reader.onerror = () => fail(reader.error)
    reader.readAsDataURL(blob)
  })

/** Draws the picture before anyone asks, so that sharing can start in the same instant as the tap. */
function usePicture(view: TownView, link: string) {
  const { scene } = useStage()
  const [picture, setPicture] = useState<Picture | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const look = JSON.stringify(view.look)
  // After midnight the picture has the fireworks that friends really sent.
  const fireworks = view.gifts?.flatMap((gift): FireworkStyle[] => (gift.kind === 'firework' ? [gift.style] : [])).slice(0, 7)
  const sent = JSON.stringify(fireworks)
  useEffect(() => {
    setPicture(null)
    setFailed(false)
    if (!scene) return
    let gone = false
    let made = ''
    const cancel = whenIdle(() => {
      void (async () => {
        try {
          const blob = await scene.storyImage((view.open ? w.storyHeadingAfter : w.storyHeading)(view.name), link.replace(/^https?:\/\//, ''), fireworks?.length ? fireworks : undefined)
          const file = new File([blob], NAME, { type: TYPE })
          // Holding a picture to save it works more often with a data URL.
          const src = insideApp ? await asDataUrl(blob) : URL.createObjectURL(file)
          if (gone) return URL.revokeObjectURL(src)
          made = src
          setPicture({ file, src })
        } catch (problem) {
          console.error(problem)
          if (!gone) setFailed(true)
        }
      })()
    })
    return () => {
      gone = true
      cancel()
      if (made) URL.revokeObjectURL(made)
    }
  }, [scene, view.name, view.open, look, sent, link, attempt, lang])
  return { picture, failed, retry: () => setAttempt((n) => n + 1) }
}

const SHARED = 'shared'
const nameOf = (problem: unknown) => (problem instanceof DOMException ? problem.name : '')

type StoryProps = { view: TownView; link: string; privateLink: string; open: boolean; onClose: () => void }

export function Story({ view, link, privateLink, open, onClose }: StoryProps) {
  const { picture, failed, retry } = usePicture(view, link)
  const [way, setWay] = useState<Way>(bestWay)
  const [linkCopied, setLinkCopied] = useState(false)
  const [privateCopied, setPrivateCopied] = useState(false)
  const [said, setSaid] = useState('')
  const [error, setError] = useState('')
  const [waiting, setWaiting] = useState(false)
  const sharing = useRef(false)

  // Never awaited before sharing: waiting could use up the tap.
  const copyLink = () => {
    try {
      navigator.clipboard.writeText(link).then(
        () => setLinkCopied(true),
        () => setLinkCopied(false),
      )
    } catch {
      setLinkCopied(false)
    }
  }

  // Opening is itself a tap, so the link can be copied straight away.
  useEffect(() => {
    if (!open) return
    setSaid('')
    setError('')
    setWaiting(false)
    setPrivateCopied(false)
    copyLink()
  }, [open])

  const share = async ({ file }: Picture) => {
    if (sharing.current) return
    sharing.current = true
    setError('')
    setSaid('')
    copyLink()
    try {
      await navigator.share({ files: [file] })
      setSaid(SHARED)
    } catch (problem) {
      const why = nameOf(problem)
      if (why === 'NotAllowedError') setSaid(t.tapAgain)
      else if (why !== 'AbortError') {
        setWay('save')
        setError(t.shareRefused)
      }
    } finally {
      sharing.current = false
    }
  }

  const save = ({ src }: Picture) => {
    copyLink()
    const anchor = document.createElement('a')
    anchor.href = src
    anchor.download = NAME
    anchor.click()
    setSaid(way === 'hold' ? t.pressHold : t.inDownloads)
  }

  const act = (ready: Picture) => {
    if (way === 'share') void share(ready)
    else save(ready)
  }

  // Tapped before the picture was ready: carry on as soon as it is.
  useEffect(() => {
    if (!open || !waiting || !picture) return
    setWaiting(false)
    act(picture)
  }, [open, waiting, picture])

  const paste = linkCopied ? t.linkIsCopied : ''
  return (
    <Paper open={open} onClose={onClose} label={t.toStory} class="story">
      <div class="story-how">
        <div class="story-picture">
          {picture ? (
            <img src={picture.src} width="1080" height="1920" alt={w.storyAlt(view.name)} />
          ) : (
            <p role="status">{failed ? t.drawFailed : t.drawing}</p>
          )}
        </div>
        <ol>
          {way === 'share' && (
            <>
              <li>{t.stepShare}</li>
              <li>
                {t.stepPaste} {paste}
              </li>
            </>
          )}
          {way === 'save' && (
            <>
              <li>{onPhone ? t.stepSavePhone : t.stepSaveComputer}</li>
              <li>
                {w.stepPasteLink} {onPhone ? paste : linkCopied && t.copiedHere}
              </li>
            </>
          )}
          {way === 'hold' && (
            <>
              <li>{t.stepHold}</li>
              <li>
                {t.stepPaste} {paste}
              </li>
            </>
          )}
        </ol>
      </div>
      <Trouble>{error}</Trouble>
      <p role="status" class="strong">
        {said !== SHARED ? said : linkCopied ? t.sharedCopied : t.sharedNotCopied}
      </p>
      <div class="row">
        {failed ? (
          <Primary onClick={retry}>{t.drawAgain}</Primary>
        ) : (
          <Primary busy={waiting} onClick={() => (picture ? act(picture) : setWaiting(true))}>
            {waiting ? t.almostReady : way === 'share' ? t.shareInstagram : t.savePicture}
          </Primary>
        )}
        {!linkCopied && (
          <Quiet icon={<CopyIcon />} onClick={copyLink}>
            {t.copyLink}
          </Quiet>
        )}
      </div>
      {!linkCopied && <p class="story-link">{link}</p>}
      {way === 'hold' && (
        <div>
          <p class="hint">{t.notSaving}</p>
          <Quiet
            icon={<CopyIcon />}
            onClick={() => {
              navigator.clipboard?.writeText(privateLink).then(
                () => {
                  setPrivateCopied(true)
                  setLinkCopied(false)
                },
                () => setError(w.privateRefused),
              )
            }}
          >
            {privateCopied ? t.privateCopied : t.copyPrivate}
          </Quiet>
        </div>
      )}
    </Paper>
  )
}
