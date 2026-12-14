import { isPermanent, isShape, isText, type Item } from './model'
import { paintShape } from './shapes'

const imageCache = new Map<string, Promise<HTMLImageElement>>()
export function loadImage(src: string) {
  let pending = imageCache.get(src)
  if (!pending) {
    pending = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('The image could not be opened.'))
      image.src = src
    })
    imageCache.set(src, pending)
  }
  return pending
}
export const clearImages = () => imageCache.clear()

export function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(w)); canvas.height = Math.max(1, Math.ceil(h))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available in this browser.')
  return { canvas, ctx }
}

export function textFamily(font = 'Arial') {
  const names: Record<string, string> = { Arial: 'Studio Sans', Helvetica: 'Studio Sans', 'Times New Roman': 'Studio Serif', 'Courier New': 'Studio Mono', Inter: 'Inter Variable', Roboto: 'Roboto Variable', Calibri: 'Roboto Variable', 'Noto Sans': 'Noto Sans Variable', 'Noto Serif': 'Noto Serif Variable' }
  const name = names[font] ?? font
  const fallback = ['Times New Roman', 'Noto Serif'].includes(font) ? 'serif' : font === 'Courier New' ? 'monospace' : 'sans-serif'
  return `"${name}", "Noto Sans Devanagari", ${fallback}`
}
export function textStyle(item: Item) {
  return `${item.italic ? 'italic ' : ''}${item.bold ? '700 ' : '400 '}${item.size ?? 16}px ${textFamily(item.font)}`
}

export async function loadItemFonts(items: Item[]) {
  const sets = new Map<string, Set<string>>()
  for (const item of items.filter(isText)) {
    const style = textStyle(item)
    const characters = sets.get(style) ?? new Set<string>()
    for (const ch of item.text ?? '') characters.add(ch)
    sets.set(style, characters)
  }
  await Promise.all([...sets].map(([style, characters]) => document.fonts.load(style, [...characters].join(''))))
}

export function linesFor(text: string, maxWidth: number, measure: (line: string) => number) {
  return text.split('\n').flatMap(paragraph => {
    const lines: string[] = []
    let line = ''
    const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    for (const word of paragraph.match(/\S+\s*|\s+/g) ?? []) {
      if (line && measure(line + word.trimEnd()) > maxWidth) { lines.push(line.trimEnd()); line = '' }
      if (measure(word.trimEnd()) <= maxWidth) { line += word; continue }
      for (const { segment } of graphemes.segment(word)) {
        if (line && measure(line + segment.trimEnd()) > maxWidth) { lines.push(line.trimEnd()); line = '' }
        line += segment
      }
    }
    lines.push(line.trimEnd())
    return lines
  })
}

export function sortedItems(items: Item[]) {
  return [...items.filter(isPermanent), ...items.filter(i => !isPermanent(i))]
}

export function paintItem(ctx: CanvasRenderingContext2D, item: Item, image?: CanvasImageSource, preview = false) {
  const { x, y, w, h, color, kind } = item
  const permanent = isPermanent(item)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(item.angle * Math.PI / 180)
  ctx.globalAlpha = permanent ? 1 : item.opacity
  ctx.fillStyle = color; ctx.strokeStyle = color
  if (permanent) {
    ctx.fillStyle = kind === 'redact' ? color : item.background || '#ffffff'
    // Round outwards in local units so the marked content is never left at an antialiased edge.
    ctx.fillRect(-1, -1, w + 2, h + 2)
    ctx.fillStyle = color
  }
  if (isText(item)) {
    if (item.background && !permanent) { ctx.fillStyle = item.background; ctx.fillRect(0, 0, w, h); ctx.fillStyle = color }
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip()
    const size = item.size ?? 16
    ctx.font = textStyle(item)
    ctx.letterSpacing = `${item.letterSpacing ?? 0}px`
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = item.align ?? 'left'
    const tx = item.align === 'center' ? w / 2 : item.align === 'right' ? w - 2 : 2
    const leading = size * (item.lineHeight ?? 1.25)
    const measure = (line: string) => ctx.measureText(line).width
    for (const [index, line] of linesFor(item.text ?? '', Math.max(1, w - 4), measure).entries()) {
      const baseline = (item.baseline ?? size) + index * leading
      if (baseline - size > h) break
      ctx.fillText(line, tx, baseline)
      if (item.underline) {
        const width = measure(line)
        ctx.fillRect(tx - (item.align === 'center' ? width / 2 : item.align === 'right' ? width : 0), baseline + size * .13, width, Math.max(1, size / 14))
      }
    }
  } else if (image) ctx.drawImage(image, 0, 0, w, h)
  else if (kind === 'whiteout' || kind === 'highlight') ctx.fillRect(0, 0, w, h)
  else if (kind === 'comment') {
    if (preview) {
      ctx.beginPath()
      ctx.roundRect(1, 1, Math.max(0, w - 2), Math.max(0, h - 2), Math.min(6, w / 4, h / 4))
      ctx.fillStyle = '#fef3c7'; ctx.fill(); ctx.lineWidth = 1.5; ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(w * .23, h * .39); ctx.lineTo(w * .77, h * .39)
      ctx.moveTo(w * .23, h * .61); ctx.lineTo(w * .63, h * .61)
      ctx.stroke()
    }
  } else if (isShape(kind)) paintShape(ctx, item, kind)
  else if (kind === 'draw') {
    const points = item.points ?? [{ x: .1, y: .1 }, { x: .9, y: .9 }]
    ctx.lineWidth = 2
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath()
    points.forEach((p, index) => index ? ctx.lineTo(p.x * w, p.y * h) : ctx.moveTo(p.x * w, p.y * h))
    ctx.stroke()
  }
  if (preview && kind === 'redact' && w >= 78 && h >= 17) {
    ctx.font = 'bold 8px sans-serif'; ctx.globalAlpha = .85
    ctx.fillStyle = color.toLowerCase() === '#ffffff' ? '#111827' : '#ffffff'
    ctx.fillText('REDACTION', 5, Math.min(h - 4, 12))
  }
  ctx.restore()
}

export async function paintItems(ctx: CanvasRenderingContext2D, items: Item[], preview = false) {
  const images = await Promise.all(items.map(i => i.src ? loadImage(i.src) : undefined))
  items.forEach((item, index) => paintItem(ctx, item, images[index], preview))
}

export async function processImage(src: string, { white = false, crop = false, max = 4096 } = {}) {
  const image = await loadImage(src)
  const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight))
  const { canvas, ctx } = makeCanvas(image.naturalWidth * scale, image.naturalHeight * scale)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  if (!white && !crop) return { src: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height }
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  let left = canvas.width, right = -1, top = canvas.height, bottom = -1
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    const offset = (y * canvas.width + x) * 4
    const nearWhite = Math.min(pixels.data[offset], pixels.data[offset + 1], pixels.data[offset + 2])
    if (white && nearWhite > 222) pixels.data[offset + 3] *= Math.max(0, (252 - nearWhite) / 30)
    if (pixels.data[offset + 3] > 12 && nearWhite < 250) {
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
  }
  if (white) ctx.putImageData(pixels, 0, 0)
  if (!crop) return { src: canvas.toDataURL('image/png'), w: canvas.width, h: canvas.height }
  if (right < left) throw new Error('The image has no visible ink to crop.')
  const tight = makeCanvas(right - left + 1, bottom - top + 1)
  tight.ctx.drawImage(canvas, -left, -top)
  return { src: tight.canvas.toDataURL('image/png'), w: tight.canvas.width, h: tight.canvas.height }
}

export async function readImage(file: File) {
  if (file.size > 35_000_000) throw new Error('Choose an image smaller than 35 MB.')
  const sig = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const tag = (start: number, end: number) => String.fromCharCode(...sig.slice(start, end))
  if (!(sig[0] === 0x89 && tag(1, 4) === 'PNG') && !(sig[0] === 0xff && sig[1] === 0xd8) && !(tag(0, 4) === 'RIFF' && tag(8, 12) === 'WEBP')) throw new Error('Choose a PNG, JPEG or WEBP image.')
  const url = URL.createObjectURL(file)
  try { return await processImage(url) } finally { imageCache.delete(url); URL.revokeObjectURL(url) }
}
