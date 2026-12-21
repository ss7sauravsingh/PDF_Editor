import { rotatedPoint } from './coordinates'
import { isPermanent, isText, type Item, type Page } from './model'
import type { TextHit } from './pdf'
import { linesFor, loadItemFonts, makeCanvas, textStyle } from './paint'

type TextBox = Pick<TextHit, 'x' | 'y' | 'w' | 'h' | 'angle' | 'baseline'>

function pageClearance(item: Item, page: Page) {
  const right = rotatedPoint({ x: item.w, y: 0 }, item.angle)
  const down = rotatedPoint({ x: 0, y: 1 }, item.angle)
  function edgeDistance(start: number, end: number, step: number, limit: number) {
    if (step > 1e-8) return (limit - Math.max(start, end)) / step
    if (step < -1e-8) return -Math.min(start, end) / step
    return Infinity
  }
  return Math.min(20_000,
    edgeDistance(item.x, item.x + right.x, down.x, page.w),
    edgeDistance(item.y, item.y + right.y, down.y, page.h))
}

function textClearance(item: Item, baseline: number, text: TextBox) {
  const origin = rotatedPoint({ x: text.x - item.x, y: text.y - item.y }, -item.angle)
  const angle = text.angle - item.angle
  const otherBaseline = origin.y + rotatedPoint({ x: 0, y: text.baseline }, angle).y
  if (otherBaseline <= baseline + .01) return Infinity

  const right = rotatedPoint({ x: text.w, y: 0 }, angle)
  const down = rotatedPoint({ x: 0, y: text.h }, angle)
  const left = origin.x + Math.min(0, right.x) + Math.min(0, down.x)
  const end = origin.x + Math.max(0, right.x) + Math.max(0, down.x)
  if (end <= 0 || left >= item.w) return Infinity
  return origin.y + Math.min(0, right.y) + Math.min(0, down.y) - (isPermanent(item) ? 1.5 : .5)
}

export async function fitSourceReplacement(item: Item, page: Page, hits: TextHit[]) {
  const size = item.size ?? 16
  const baseline = item.baseline ?? size
  const width = Math.max(1, item.w - 4)
  const pageHeight = pageClearance(item, page)
  let textHeight = Infinity
  for (const hit of hits) textHeight = Math.min(textHeight, textClearance(item, baseline, hit))
  for (const other of page.items) {
    if (other.id === item.id || !isText(other) || !other.text || other.opacity === 0) continue
    const box = { ...other, baseline: other.baseline ?? other.size ?? 16 }
    textHeight = Math.min(textHeight, textClearance(item, baseline, box))
  }
  const available = Math.min(pageHeight, textHeight)
  if (!item.text) {
    if (available < .1) throw new Error('There is not enough space to cover the original text without covering the line below.')
    return item.h <= available ? item : { ...item, h: available }
  }
  await loadItemFonts([item])
  const { ctx } = makeCanvas(1, 1)
  ctx.letterSpacing = `${item.letterSpacing ?? 0}px`

  function fit(fontSize: number) {
    ctx.font = textStyle({ ...item, size: fontSize })
    const measure = (line: string) => ctx.measureText(line).width
    const lines = linesFor(item.text ?? '', width, measure)
    const leading = fontSize * (item.lineHeight ?? 1.25)
    const descender = Math.max(fontSize * .28, ctx.measureText(lines[lines.length - 1]).actualBoundingBoxDescent)
    const height = baseline + descender + (lines.length - 1) * leading
    if (height > available || lines.some(line => measure(line) > width)) return undefined
    const h = Math.max(Math.min(item.h, available), height)
    return item.h === h && size === fontSize ? item : { ...item, size: fontSize, h }
  }

  const originalSize = fit(size)
  if (originalSize) return originalSize

  let lower = Math.min(8, size)
  let upper = size
  let best = fit(lower)
  if (!best) {
    if (textHeight < pageHeight) throw new Error('The replacement would overlap the text below. Shorten it or use Text to place the extra content in an empty area.')
    throw new Error('The replacement does not fit before the page edge. Shorten it or use Replace to select a wider area.')
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const mid = (lower + upper) / 2
    const candidate = fit(mid)
    if (candidate) { lower = mid; best = candidate }
    else upper = mid
  }
  return best
}
