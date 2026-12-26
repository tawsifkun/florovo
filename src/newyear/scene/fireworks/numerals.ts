import { rng } from '../../../scene/util'
import type { Slowly } from '../slowly'

/** Where the sparks of a text belong, in widths of the whole text with its middle at 0,0, and a small picture of it for the glow. */
export type Numerals = {
  /** x, y and 1 for a spark on the outline, 0 for one inside. */
  points: Float32Array
  count: number
  /** Height of the ink. */
  tall: number
  picture: { data: Uint8Array<ArrayBuffer>; w: number; h: number; /** Width and height of the picture in the same measure. */ span: [number, number] }
}

const SIZE = 260
const PAD = 70
/**
 * 2027 in Young Serif's figures that all stand on one line, 1000 to the em. A canvas can't ask a font for those in every
 * browser, and its usual 7 hangs below the others.
 */
const LINING: Record<string, { wide: number; tall: number; path: string }> = {
  '2027': { wide: 2554, tall: 778, path: 'M2098 0 2094 2 2087 9 1991 213 1992 220 1998 226 2036 248 2043 249 2051 244 2070 209 2088 181 2103 162 2118 147 2142 129 2171 115 2206 106 2258 100 2292 99 2417 99 2417 100 2194 608 2173 652 2163 667 2153 678 2140 689 2130 696 2122 699 2102 703 2047 704 2041 707 2038 710 2036 717 2036 750 2037 756 2041 761 2046 763 2064 764 2459 764 2465 763 2469 759 2472 750 2472 717 2471 711 2468 707 2459 704 2421 704 2401 702 2379 697 2361 691 2352 686 2343 680 2332 666 2326 653 2326 636 2329 623 2337 602 2547 112 2553 97 2554 88 2554 25 2551 18 2545 14 2129 14 2121 13 2115 9 2108 2 2104 0zM267 2 224 7 201 12 179 19 149 32 132 41 113 53 94 67 79 80 56 103 42 121 29 141 16 165 4 197 1 213 2 224 5 229 11 234 25 240 142 281 155 285 165 284 169 280 170 275 168 255 168 230 170 208 174 188 181 164 187 150 203 124 220 106 229 100 242 92 254 87 270 83 288 81 308 81 321 83 334 87 347 93 355 98 368 109 378 121 387 135 394 149 400 166 405 187 408 209 409 251 405 280 396 315 382 346 363 378 339 408 310 436 261 479 130 572 104 592 64 627 41 649 15 683 1 708 0 718 0 753 5 761 14 764 346 764 497 764 506 767 515 775 519 777 525 778 529 776 535 768 545 747 628 572 631 560 629 555 625 551 590 531 582 529 575 531 568 537 556 561 538 592 523 612 505 630 492 642 475 653 454 663 430 670 394 676 350 679 152 678 168 661 189 645 239 613 335 556 404 510 438 484 484 443 508 419 523 401 537 382 552 358 568 325 576 300 579 284 583 256 583 227 581 201 574 167 567 147 553 119 536 96 518 77 499 61 471 43 444 30 410 18 387 12 347 5 306 2zM968 2 940 5 904 12 881 19 846 34 811 56 795 68 779 82 753 113 739 134 719 172 704 212 695 245 686 296 683 328 681 383 682 429 686 475 691 508 700 548 711 583 720 605 741 645 755 666 779 695 797 711 830 735 852 747 883 760 916 769 945 774 977 777 1009 776 1038 774 1074 767 1112 754 1144 738 1166 723 1181 711 1200 693 1221 668 1238 643 1257 607 1266 584 1277 551 1286 509 1293 455 1295 420 1294 345 1291 308 1286 272 1278 235 1266 196 1257 174 1236 134 1222 113 1200 86 1178 65 1146 42 1115 26 1097 19 1066 10 1033 4 1000 2zM1607 2 1564 7 1541 12 1519 19 1489 32 1472 41 1453 53 1434 67 1419 80 1396 103 1382 121 1369 141 1356 165 1344 197 1341 213 1342 224 1345 229 1351 234 1365 240 1482 281 1495 285 1505 284 1509 280 1510 275 1508 255 1508 230 1510 208 1514 188 1521 164 1527 150 1543 124 1560 106 1569 100 1582 92 1594 87 1610 83 1628 81 1648 81 1661 83 1674 87 1687 93 1695 98 1708 109 1718 121 1727 135 1734 149 1740 166 1745 187 1748 209 1749 251 1745 280 1736 315 1722 346 1703 378 1679 408 1650 436 1601 479 1470 572 1444 592 1404 627 1381 649 1355 683 1341 708 1340 718 1340 753 1345 761 1354 764 1686 764 1837 764 1846 767 1855 775 1859 777 1865 778 1869 776 1875 768 1885 747 1968 572 1971 560 1969 555 1965 551 1930 531 1922 529 1915 531 1908 537 1896 561 1878 592 1863 612 1845 630 1832 642 1815 653 1794 663 1770 670 1734 676 1690 679 1492 678 1508 661 1529 645 1579 613 1675 556 1744 510 1778 484 1824 443 1848 419 1863 401 1877 382 1892 358 1908 325 1916 300 1919 284 1923 256 1923 227 1921 201 1914 167 1907 147 1893 119 1876 96 1858 77 1839 61 1811 43 1784 30 1750 18 1727 12 1687 5 1646 2zM975 78 1000 78 1014 79 1038 84 1052 89 1071 99 1082 108 1094 119 1106 134 1114 147 1123 166 1138 212 1148 266 1154 333 1155 418 1150 494 1143 539 1137 567 1122 613 1116 626 1105 646 1090 664 1077 675 1060 686 1049 691 1029 697 1001 700 977 701 963 699 939 694 925 689 906 679 894 670 882 659 870 644 862 631 853 612 838 566 828 512 822 446 821 361 826 283 833 239 839 211 854 165 860 152 872 132 887 115 900 104 917 93 928 88 948 82z' },
}
/** False for a text that has figures of its own in here, and looks the same whichever fonts there are. */
export const needsFont = (text: string) => !LINING[text]
const FONT = `400 ${SIZE}px "Young Serif", "Noto Serif", Georgia, serif`

/** Follows the edge of the ink and sets sparks along it at even steps, then fills the inside loosely. `outline` and `inside` are how many to aim for. */
export function* drawNumerals(text: string, outline: number, inside: number): Slowly<Numerals> {
  const canvas = document.createElement('canvas'), own = LINING[text], scale = SIZE / 1000
  let g = canvas.getContext('2d', { willReadFrequently: true })!
  g.font = FONT
  const m = own
    ? { actualBoundingBoxLeft: 0, actualBoundingBoxRight: own.wide * scale, actualBoundingBoxAscent: own.tall * scale, actualBoundingBoxDescent: 0 }
    : g.measureText(text)
  const left = m.actualBoundingBoxLeft, right = m.actualBoundingBoxRight, up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent
  const inkW = Math.max(1, left + right), inkH = Math.max(1, up + down)
  const w = (canvas.width = Math.ceil((inkW + PAD * 2) / 4) * 4), h = (canvas.height = Math.ceil((inkH + PAD * 2) / 4) * 4)
  g = canvas.getContext('2d', { willReadFrequently: true })!
  g.font = FONT
  g.fillStyle = '#fff'
  if (own) {
    g.translate(w / 2 - inkW / 2, h / 2 - inkH / 2)
    g.scale(scale, scale)
    g.fill(new Path2D(own.path), 'evenodd')
  } else g.fillText(text, w / 2 - inkW / 2 + left, h / 2 + inkH / 2 - down)
  const pixels = g.getImageData(0, 0, w, h).data
  const ink = new Float32Array(w * h)
  for (let i = 0; i < ink.length; i++) ink[i] = pixels[i * 4 + 3]! / 255
  yield

  const loops = yield* trace(ink, w, h)
  yield
  const long = loops.reduce((sum, l) => sum + l.length, 0)
  const step = long / outline
  const out: number[] = []
  const add = (x: number, y: number, edge: number) => out.push((x - w / 2) / inkW, (h / 2 - y) / inkW, edge)
  for (const loop of loops) {
    // A whole number of steps round each loop, so there is no seam.
    const n = Math.max(6, Math.round(loop.length / step))
    let at = 0, walked = 0
    for (let k = 0; k < n; k++) {
      const goal = (k * loop.length) / n
      let [ax, ay] = loop.at(at), [bx, by] = loop.at(at + 1), piece = Math.hypot(bx - ax, by - ay)
      while (walked + piece < goal && at < loop.count - 1) {
        walked += piece
        at++
        ;[ax, ay] = [bx, by]
        ;[bx, by] = loop.at(at + 1)
        piece = Math.hypot(bx - ax, by - ay)
      }
      const t = piece ? (goal - walked) / piece : 0
      add(ax + (bx - ax) * t, ay + (by - ay) * t, 1)
    }
    yield
  }

  // Inside, sparks keep their distance from one another and from the edge.
  const r = rng(27)
  let room = 0
  for (const v of ink) room += v > 0.5 ? 1 : 0
  const apart = Math.sqrt((room / Math.max(1, inside)) * 0.8)
  const cell = Math.max(2, apart), cols = Math.ceil(w / cell)
  const taken = new Map<number, [number, number][]>()
  const far = (x: number, y: number) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell)
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const [px, py] of taken.get((cy + j) * cols + cx + i) ?? []) if (Math.hypot(px - x, py - y) < apart) return false
    return true
  }
  const edge = apart * 0.62
  const deep = (x: number, y: number) => [[edge, 0], [-edge, 0], [0, edge], [0, -edge]].every(([dx, dy]) => ink[Math.round(y + dy!) * w + Math.round(x + dx!)]! > 0.6)
  for (let tries = 0, put = 0; tries < inside * 60 && put < inside; tries++) {
    if (tries % 256 === 255) yield
    const x = PAD + r() * inkW, y = PAD + r() * inkH
    if (ink[Math.floor(y) * w + Math.floor(x)]! < 0.6 || !deep(x, y) || !far(x, y)) continue
    const key = Math.floor(y / cell) * cols + Math.floor(x / cell)
    taken.set(key, [...(taken.get(key) ?? []), [x, y]])
    add(x, y, 0)
    put++
  }

  return { points: new Float32Array(out), count: out.length / 3, tall: inkH / inkW, picture: yield* picture(ink, w, h, inkW) }
}

type Loop = { length: number; count: number; at(i: number): [number, number] }
/** Marching squares: the closed lines where the ink is half there, exact to a fraction of a pixel. */
function* trace(ink: Float32Array, w: number, h: number): Slowly<Loop[]> {
  const next = new Map<number, number>()
  const place = new Map<number, [number, number]>()
  // Every line crosses the edges between neighbouring pixels. An even key is a horizontal edge, an odd one a vertical edge.
  const across = (x: number, y: number) => {
    const k = (y * w + x) * 2, a = ink[y * w + x]!, b = ink[y * w + x + 1]!
    if (!place.has(k)) place.set(k, [x + 0.5 + (0.5 - a) / (b - a), y + 0.5])
    return k
  }
  const downward = (x: number, y: number) => {
    const k = (y * w + x) * 2 + 1, a = ink[y * w + x]!, b = ink[(y + 1) * w + x]!
    if (!place.has(k)) place.set(k, [x + 0.5, y + 0.5 + (0.5 - a) / (b - a)])
    return k
  }
  for (let y = 0; y < h - 1; y++) {
    if (y % 24 === 23) yield
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x
      const kind = (ink[i]! >= 0.5 ? 1 : 0) | (ink[i + 1]! >= 0.5 ? 2 : 0) | (ink[i + w + 1]! >= 0.5 ? 4 : 0) | (ink[i + w]! >= 0.5 ? 8 : 0)
      if (kind === 0 || kind === 15) continue
      const T = () => across(x, y), B = () => across(x, y + 1), L = () => downward(x, y), R = () => downward(x + 1, y)
      // Ink is always on the same hand, so each crossing has one line in and one line out.
      if (kind === 1) next.set(L(), T())
      else if (kind === 2) next.set(T(), R())
      else if (kind === 3) next.set(L(), R())
      else if (kind === 4) next.set(R(), B())
      else if (kind === 5) (next.set(L(), T()), next.set(R(), B()))
      else if (kind === 6) next.set(T(), B())
      else if (kind === 7) next.set(L(), B())
      else if (kind === 8) next.set(B(), L())
      else if (kind === 9) next.set(B(), T())
      else if (kind === 10) (next.set(T(), R()), next.set(B(), L()))
      else if (kind === 11) next.set(B(), R())
      else if (kind === 12) next.set(R(), L())
      else if (kind === 13) next.set(R(), T())
      else next.set(T(), L())
    }
  }
  const loops: Loop[] = []
  while (next.size) {
    const start = next.keys().next().value!
    const line: [number, number][] = []
    for (let k: number | undefined = start; k !== undefined && next.has(k); ) {
      line.push(place.get(k)!)
      const to: number = next.get(k)!
      next.delete(k)
      k = to
    }
    if (line.length < 12) continue
    const at = (i: number) => line[i % line.length]!
    let length = 0
    for (let i = 0; i < line.length; i++) length += Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1])
    loops.push({ length, count: line.length, at })
  }
  return loops
}

/** Red is the ink itself, green a soft copy, blue a wide haze. Blurred by hand, because Safari's canvas can't. */
function* picture(ink: Float32Array, w: number, h: number, inkW: number): Slowly<Numerals['picture']> {
  const W = w / 2, H = h / 2
  const small = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) small[y * W + x] = (ink[y * 2 * w + x * 2]! + ink[y * 2 * w + x * 2 + 1]! + ink[(y * 2 + 1) * w + x * 2]! + ink[(y * 2 + 1) * w + x * 2 + 1]!) / 4
  yield
  const soft = yield* blur(small, W, H, 3), wide = yield* blur(soft, W, H, 12)
  const data = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const from = y * W + x, to = ((H - 1 - y) * W + x) * 4
      // The haze must reach nothing before the picture ends.
      const rim = Math.min(1, Math.min(x, y, W - 1 - x, H - 1 - y) / 14)
      data[to] = small[from]! * 255
      data[to + 1] = soft[from]! * 255
      data[to + 2] = wide[from]! * 255 * rim
      data[to + 3] = 255
    }
  }
  return { data, w: W, h: H, span: [w / inkW, h / inkW] }
}

/** Three box blurs, which is as good as a real one. */
function* blur(from: Float32Array, w: number, h: number, r: number): Slowly<Float32Array> {
  let a: Float32Array = from.slice(), b: Float32Array = new Float32Array(from.length)
  const pass = (n: number, lines: number, step: number, jump: number) => {
    for (let l = 0; l < lines; l++) {
      let sum = 0
      const o = l * jump
      for (let i = -r; i < n; i++) {
        if (i + r < n) sum += a[o + (i + r) * step]!
        if (i - r - 1 >= 0) sum -= a[o + (i - r - 1) * step]!
        if (i >= 0) b[o + i * step] = sum / (r * 2 + 1)
      }
    }
    ;[a, b] = [b, a]
  }
  for (let k = 0; k < 3; k++) {
    pass(w, h, 1, w)
    yield
    pass(h, w, w, 1)
    yield
  }
  return a
}
