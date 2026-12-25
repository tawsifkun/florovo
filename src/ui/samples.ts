import type { Egg, EggStyle } from '../../shared/garden'
import { onLawn } from './stage'

/** Made-up friends for the example hunt. Priya's egg really is behind the tree. Spots stay clear of the scenery in scene/world/layout.ts. */
const SAMPLES: { from: string; message: string; style: EggStyle; at: [number, number] }[] = [
  {
    from: 'Maya',
    message: 'You still have my blue umbrella. I’ve decided it lives with you now. Visit me when it rains.',
    style: { pattern: 'petals', base: 'rose', mark: 'cream' },
    at: [1.15, 0.75],
  },
  {
    from: 'Theo',
    message: 'Remember when we got locked out and ate a whole carrot cake on the stairs? Best dinner of the year.',
    style: { pattern: 'bands', base: 'yolk', mark: 'cream' },
    at: [-0.55, 1.15],
  },
  {
    from: 'Priya',
    message: 'I hid this behind the tree because you never look behind things. That’s also where your glasses are.',
    style: { pattern: 'dots', base: 'sky', mark: 'cream' },
    at: [-0.95, -1.95],
  },
  {
    from: 'Inés',
    message: 'Your lentil soup got me through February. Mine never tastes right without you behind me saying “more salt”.',
    style: { pattern: 'speckle', base: 'cream', mark: 'cocoa' },
    at: [-2.1, 1.15],
  },
  {
    from: 'Walt',
    message: 'I painted this with my reading glasses on and it’s still crooked. I’m very fond of you, and of the egg.',
    style: { pattern: 'petals', base: 'lilac', mark: 'yolk' },
    at: [1.05, 2.2],
  },
  {
    from: 'Jonas',
    message: 'This egg is good for one lift to the airport. Yes, even the 5 a.m. kind.',
    style: { pattern: 'zigzag', base: 'mint', mark: 'cocoa' },
    at: [1.55, -1.6],
  },
]

export async function sampleEggs(count = SAMPLES.length): Promise<Egg[]> {
  const chosen = SAMPLES.slice(0, count)
  const spots = await onLawn(chosen.map((sample) => sample.at))
  return chosen.map(({ from, message, style }, i) => ({ id: `sample-${i}`, from, message, style, spot: spots[i]!, found: false }))
}
