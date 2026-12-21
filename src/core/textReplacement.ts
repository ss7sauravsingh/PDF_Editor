import { rotatedPoint } from './coordinates'
import { isPermanent, isText, type Item, type Page } from './model'
import type { TextHit } from './pdf'
import { linesFor, loadItemFonts, makeCanvas, textStyle } from './paint'

type TextBox = Pick<TextHit, 'x' | 'y' | 'w' | 'h' | 'angle' | 'baseline'>
type Shift = { cutoff: number; distance: number }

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

export async function fitSourceReplacement(item: Item, page: Page, hits: TextHit[]): Promise<{ replacement: Item; shift?: Shift }> {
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
    return { replacement: item.h <= available ? item : { ...item, h: available } }
  }
  await loadItemFonts([item])
  const { ctx } = makeCanvas(1, 1)
  ctx.letterSpacing = `${item.letterSpacing ?? 0}px`
  ctx.font = textStyle(item)
  const measure = (line: string) => ctx.measureText(line).width
  const lines = linesFor(item.text, width, measure)
  const leading = size * (item.lineHeight ?? 1.25)
  const descender = Math.max(size * .28, ctx.measureText(lines[lines.length - 1]).actualBoundingBoxDescent)
  const height = baseline + descender + (lines.length - 1) * leading
  if (lines.some(line => measure(line) > width)) throw new Error('A character is wider than the selected text area. Use Replace to select a wider area.')
  if (height > pageHeight) throw new Error('There is not enough room on this page to keep the original font size.')
  const h = Math.max(Math.min(item.h, available), height)
  const replacement = item.h === h ? item : { ...item, h }
  if (height <= available) return { replacement }

  if (Math.abs(item.angle % 360) > .01 || available <= baseline) throw new Error('This page’s layout cannot move the text below automatically.')
  const shift = { cutoff: item.y + available, distance: height - available }
  if (hits.some(hit => hit.y + hit.baseline >= shift.cutoff && hit.y + hit.h + shift.distance > page.h)) {
    throw new Error('Moving the text below would push it off the page. Shorten the replacement to keep the original font size.')
  }
  return { replacement, shift }
}

export function moveItemsBelow(page: Page, replacement: Item, shift: Shift) {
  return page.items.map(item => {
    if (item.id === replacement.id) return replacement
    const right = rotatedPoint({ x: item.w, y: 0 }, item.angle)
    const down = rotatedPoint({ x: 0, y: item.h }, item.angle)
    const top = item.y + Math.min(0, right.y) + Math.min(0, down.y)
    const bottom = item.y + Math.max(0, right.y) + Math.max(0, down.y)
    if (bottom <= shift.cutoff) return item
    if (top < shift.cutoff || item.locked) throw new Error('An existing edit crosses the area that needs to move.')
    if (bottom + shift.distance > page.h) throw new Error('Moving the content below would push it off the page.')
    return { ...item, y: item.y + shift.distance }
  })
}
