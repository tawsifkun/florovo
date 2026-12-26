import type * as THREE from 'three'
import type { CapsuleStyle, Counts, FireworkStyle, GiftKind, GiftStyle, LanternStyle, TownLook } from '../../../shared/newyear'
import type { Insets } from '../../scene/types'
import type { Cue, ShowItem, ShowPlan } from '../plan'

export type { Insets }
export type Quality = 'high' | 'low'

/**
 * The only surface the interface may use to talk to the 3D town. Implemented in scene.ts.
 * Every method is safe to call at any time and in any order, even before the first setLook has resolved.
 */
export interface TownScene {
  /** `name` is written on the wooden sign. Without one there is no sign. Resolves once the town can be seen. */
  setLook(look: TownLook, name?: string): Promise<void>
  /** Pixels of the viewport covered by interface on each side. Ignored while a show is on. */
  setInsets(insets: Insets): void
  /** Rockets and folded lanterns standing in the snow, and mounds where capsules are buried. Only numbers: how they look says nothing about the real ones. With `arrive`, those that weren't there before drop in. */
  setWaiting(counts: Counts, arrive?: boolean): void
  /** What the clock tower shows. Milliseconds left until midnight, or null for a quiet five to twelve. */
  setClock(left: number | null): void
  /** Show a gift while it is being chosen: a firework going off again and again above the town, a lantern or a capsule floating in front of it. null puts it away. */
  preview(gift: GiftStyle | null): void
  /** The gift that was previewed goes to its place in the snow. Resolves when it stands there. */
  plant(gift: GiftStyle): Promise<void>
  /** Front page: a small firework above the town every few seconds. With `friends` it is theirs that go up, in turn. */
  ambient(on: boolean, friends?: readonly FireworkStyle[]): void
  /** Takes over the whole screen. See ShowControl. */
  startShow(options: ShowOptions): ShowControl
  /** Everything friends sent that is up in the sky right now, in the show or over an everyday town. Worked out afresh every time. */
  lights(): Light[]
  /** What stands in the snow at this pixel of the screen, unless a house is in front of it. `nth` counts within its kind, in the order they came. */
  standing(x: number, y: number): { kind: GiftKind; nth: number } | null
  /** After the show: a painted egg lies in the snow by the tower, for whoever looks closely. */
  setSpring(on: boolean): void
  /** A capsule comes up out of the snow and opens in front of the town. Resolves when it is time to show the words. */
  openCapsule(style: CapsuleStyle): Promise<void>
  /** 1080x1920 JPEG for stories: sky with fireworks, town, heading and link text. */
  storyImage(heading: string, link: string, fireworks?: FireworkStyle[]): Promise<Blob>
  dispose(): void
}

/** One firework or lantern in the sky. Places and sizes are pixels of the screen, times are seconds and stand still while the show is paused. */
export type Light = {
  /** Its own number, the same from one call to the next. */
  key: number
  /** Points into the list given to feed() or ambient(). */
  item: number
  /** `gift`: it has the sky to itself. `echo` and `finale`: one of several. `lantern`: drifting, and there until the show is over. */
  part: 'gift' | 'echo' | 'finale' | 'lantern'
  x: number
  y: number
  /** From its middle to its edge. */
  r: number
  /** Since it opened, or since it left the snow. */
  age: number
  /** How long its sparks can be seen. A lantern's never go out. */
  lasts: number
}

export type ShowOptions = {
  /** Milliseconds of countdown before the stroke. The camera settles and the clock's hands meet during it. 0 starts on the stroke. */
  lead: number
  on: {
    /** Once a second during the lead: 10, 9 ... 1. Then 0 on the stroke. */
    count(left: number): void
    /** The gift now on screen, or null in between. `item` points into the list given to feed(). */
    cue(cue: Cue | null): void
    /** year: the sparks spell 2027. gifts: one by one. finale: all at once. end: quiet again; the sky stays as it is until stop(). */
    part(part: 'count' | 'year' | 'gifts' | 'finale' | 'end'): void
  }
}
/** The opening plays without the gifts. If they haven't been fed by the time it ends, gold sparks keep falling until they are. */
export type ShowControl = {
  feed(items: readonly ShowItem[], plan: ShowPlan): void
  pause(): void
  resume(): void
  readonly paused: boolean
  /** Straight to the next gift, or to the finale after the last. */
  next(): void
  /** Straight to the finale. */
  finale(): void
  /** Ends it at once and gives the screen back to the interface. */
  stop(): void
}

// ------------------------------------------------------------------ inside the scene folder

/** world.ts: buildTown(look, quality, name). Everything that stands in or on the bowl. */
export type Town = {
  group: THREE.Group
  /** Builds the first town bit by bit, with a turn for the page in between. Resolves when all of it stands. */
  grow(): Promise<void>
  /** Builds whatever of it is still missing right now. */
  finish(): void
  /** Change to another look or name, rebuilding only the parts that differ. */
  update(look: TownLook, name?: string): void
  /** Every frame, elapsed seconds. */
  tick(time: number): void
  /** Milliseconds left until midnight. Moves the hands. */
  setClock(left: number): void
  /** The bell swings once. The sound is played by whoever calls. */
  toll(): void
  /** How many gifts have come. A window lights up for each, from "a few are on" at 0 to "the whole town is awake" at about 40. */
  setLit(gifts: number): void
  /** 'show': the animal looks up at the sky and is delighted, and so does anyone else about. */
  setMood(mood: 'calm' | 'show'): void
  /** Solid things, as cheap invisible stand-ins. Rays test against these. */
  blockers: THREE.Object3D[]
  dispose(): void
}

/** fireworks.ts. All sparks of all bursts live in shared buffers and move on the graphics chip. */
export type Fireworks = {
  group: THREE.Group
  /** Works out the year's numerals between the frames. Call it once there is a picture and well before midnight; write() does it at once if need be. */
  prepare(): Promise<void>
  /** A rocket climbs from `from` to `to` in `rise` ms, trailing sparks, and opens there. `size` 1 is about 1.6 world units in radius. `onOpen` runs as it opens. */
  launch(o: { style: FireworkStyle; from: THREE.Vector3; to: THREE.Vector3; rise: number; size: number; onOpen?: () => void }): void
  /** Opens at once, without a rocket. `quiet` keeps it from lighting the town. */
  open(style: FireworkStyle, at: THREE.Vector3, size: number, quiet?: boolean): void
  /** Sparks fly together into this text, hold, and fall as glitter. `width` in world units. Always faces the camera. */
  write(text: string, at: THREE.Vector3, width: number, hold: number): void
  /** Gold glitter drifting down over the whole sky, on until turned off. */
  rain(on: boolean): void
  /** Every frame. `dt` in seconds, 0 while paused. `area` is where a pixel-size cap is worked out from. */
  step(dt: number, camera: THREE.PerspectiveCamera, pixelHeight: number): void
  /** The light the sky throws on the town right now: smoothed so it can never strobe. Read after step(). */
  light: { colour: THREE.Color; /** 0 to about 1.5 */ power: number; from: THREE.Vector3 }
  /** Everything goes out. */
  clear(): void
  dispose(): void
}

/** gifts.ts: the models, all made in code. The origin is on the ground under the model unless said otherwise. */
export type LanternModel = {
  /** Origin in the middle of the lantern, about 0.62 tall. */
  group: THREE.Group
  /** 0 is folded paper with no flame, 1 is lit. */
  setGlow(v: number): void
  dispose(): void
}
export type CapsuleModel = {
  /** About 0.5 tall. */
  group: THREE.Group
  /** 0 shut, 1 wide open. */
  setOpen(v: number): void
  dispose(): void
}
export type MakeLantern = (style: LanternStyle) => LanternModel
export type MakeCapsule = (style: CapsuleStyle) => CapsuleModel
