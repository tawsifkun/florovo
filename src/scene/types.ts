import type { EggStyle, Look, Spot } from '../../shared/garden'

/** Pixels of the viewport covered by interface on each side; the garden centres itself in what is left. */
export type Insets = { top: number; right: number; bottom: number; left: number }

export type SceneEgg = { id: string; style: EggStyle; spot: Spot }

/** `tag` is kept just above the egg that has popped up. `onPeek` says which egg that is. */
export type Peek = { tag: HTMLElement; onPeek: (id: string | null) => void }

/** The only surface the interface may use to talk to the 3D garden. Implemented in src/scene/scene.ts. */
export interface GardenSceneApi {
  /** `name` is written on the little wooden sign. Without one there is no sign. Resolves once it can be seen. */
  setLook(look: Look, name?: string): Promise<void>
  setInsets(insets: Insets): void
  /** Replace all eggs lying in the garden. With `fall` they drop in from the sky, otherwise they are simply there. */
  setEggs(eggs: SceneEgg[], fall?: boolean): void
  /** That many eggs drop from the sky, land and scurry off to hide. They are only for show: where they land says nothing about the real ones. */
  shower(count: number): void
  /** A happy little hop. */
  cheer(id: string): void
  /** Show an egg floating in front of the garden while it is being painted. null puts it away. */
  holdEgg(style: EggStyle | null): void
  /** Start letting the visitor tap to try spots with this egg. Callback gets each valid spot. */
  startPlacing(style: EggStyle, onSpot: (spot: Spot) => void): void
  /** Stop placing. `keep: false` also removes the trial egg. */
  stopPlacing(keep: boolean): void
  /** Eggs become tappable. Pass null to stop hunting. With `peek`, an egg under the mouse or a resting finger pops up. */
  startHunt(onFind: ((id: string) => void) | null, peek?: Peek): void
  /** Lift the egg out, crack it open. Resolves when it is time to show the note. */
  openEgg(id: string): Promise<void>
  /** Wiggle one remaining egg and turn the garden so it can be seen. */
  hint(): void
  /** 1080x1920 JPEG for stories: sky, garden, heading and link text. Quick enough to make ahead of a tap. */
  storyImage(heading: string, link: string): Promise<Blob>
  dispose(): void
}
