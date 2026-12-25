import type { Egg, EggStyle } from '../../shared/garden'
import { t } from '../lang'
import { onLawn } from './stage'

/** Made-up friends for the example hunt. Their notes are in src/words. Priya's egg really is behind the tree. Spots stay clear of the scenery in scene/world/layout.ts. */
const SAMPLES: { from: string; style: EggStyle; at: [number, number] }[] = [
  {
    from: 'Maya',
    style: { pattern: 'petals', base: 'rose', mark: 'cream' },
    at: [1.15, 0.75],
  },
  {
    from: 'Theo',
    style: { pattern: 'bands', base: 'yolk', mark: 'cream' },
    at: [-0.55, 1.15],
  },
  {
    from: 'Priya',
    style: { pattern: 'dots', base: 'sky', mark: 'cream' },
    at: [-0.95, -1.95],
  },
  {
    from: 'Inés',
    style: { pattern: 'speckle', base: 'cream', mark: 'cocoa' },
    at: [-2.1, 1.15],
  },
  {
    from: 'Walt',
    style: { pattern: 'petals', base: 'lilac', mark: 'yolk' },
    at: [1.05, 2.2],
  },
  {
    from: 'Jonas',
    style: { pattern: 'zigzag', base: 'mint', mark: 'cocoa' },
    at: [1.55, -1.6],
  },
]

export async function sampleEggs(count = SAMPLES.length): Promise<Egg[]> {
  const chosen = SAMPLES.slice(0, count)
  const spots = await onLawn(chosen.map((sample) => sample.at))
  return chosen.map(({ from, style }, i) => ({ id: `sample-${i}`, from, message: t.samples[i]!, style, spot: spots[i]!, found: false }))
}
