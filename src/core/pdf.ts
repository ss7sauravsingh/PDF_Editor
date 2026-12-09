import { getDocument, GlobalWorkerOptions, Util, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { degrees, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { normalizeRotation, pageSize, rotatedPoint } from './coordinates'
import { embeddedFont } from './embeddedFonts'
import { isPermanent, isText, uid, type Item, type Page, type Sheet } from './model'
import { linesFor, loadImage, loadItemFonts, makeCanvas, paintItem, paintItems, sortedItems, textStyle } from './paint'

GlobalWorkerOptions.workerSrc = worker
const resource = (dir: string) => new URL(`../pdf-resources/${dir}/`, document.baseURI).href

export type Source = { id: string; name: string; bytes: Uint8Array; doc: PDFDocumentProxy; signed: boolean; hasForm: boolean }
export type Sources = Record<string, Source>
export type TextHit = { text: string; x: number; y: number; w: number; h: number; size: number; font: string }
export const pdfByteLimit = 300_000_000

export async function openPdf(bytes: Uint8Array, name: string, id: string = uid()) {
  if (bytes.length > pdfByteLimit) throw new Error('This PDF exceeds the 300 MB browser limit.')
  if (!new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-')) throw new Error('This file does not have a valid PDF header.')
  const task = getDocument({ data: bytes.slice(), cMapUrl: resource('cmaps'), cMapPacked: true, standardFontDataUrl: resource('standard_fonts'), wasmUrl: resource('wasm'), iccUrl: resource('iccs'), enableXfa: false, stopAtErrors: true })
  task.onPassword = () => { void task.destroy().catch(() => {}) }
  try {
    const [doc, structure] = await Promise.all([task.promise, PDFDocument.load(bytes, { updateMetadata: false })])
    if (!doc.numPages) throw new Error('The PDF does not contain any pages.')
    const signed = structure.context.enumerateIndirectObjects().some(([, obj]) => obj instanceof PDFDict && (obj.get(PDFName.of('Type'))?.toString() === '/Sig' || obj.has(PDFName.of('ByteRange'))))
    const source: Source = { id, name, bytes, doc, signed, hasForm: structure.catalog.has(PDFName.of('AcroForm')) }
    const pages: Page[] = []
    for (let i = 0; i < doc.numPages; i++) {
      const page = await doc.getPage(i + 1)
      const { width: w, height: h } = page.getViewport({ scale: 1, rotation: 0 })
      pages.push({ id: uid(), source: id, index: i, w, h, rotation: normalizeRotation(page.rotate), items: [] })
    }
    return { source, pages }
  } catch (error) {
    await task.destroy().catch(() => {})
    if (/password|encrypt|protected/i.test(String(error))) throw new Error('This PDF is encrypted or password-protected. Open an authorized unprotected copy.')
    throw new Error('This file could not be opened as a supported PDF.', { cause: error })
  }
}

export async function openPdfFiles(files: File[], existingBytes = 0) {
  if (files.reduce((total, file) => total + file.size, existingBytes) > pdfByteLimit) {
    throw new Error('The combined PDFs exceed the 300 MB browser limit.')
  }
  const sources: Sources = Object.create(null)
  const pages: Page[] = []
  try {
    for (const file of files) {
      try {
        const opened = await openPdf(new Uint8Array(await file.arrayBuffer()), file.name)
        sources[opened.source.id] = opened.source
        pages.push(...opened.pages)
      } catch (error) {
        throw new Error(`${file.name}: ${error instanceof Error ? error.message : 'The PDF could not be opened.'}`, { cause: error })
      }
    }
    return { sources, pages }
  } catch (error) {
    await Promise.all(Object.values(sources).map(source => source.doc.loadingTask.destroy().catch(() => {})))
    throw error
  }
}

export function getProxy(page: Page, sources: Sources) {
  return page.source ? sources[page.source]?.doc.getPage(page.index + 1) : undefined
}

export async function textHits(proxy?: PDFPageProxy): Promise<TextHit[]> {
  if (!proxy) return []
  const { items, styles } = await proxy.getTextContent()
  const viewport = proxy.getViewport({ scale: 1, rotation: 0 })
  return items.flatMap(item => {
    if (!('str' in item) || !item.str.trim()) return []
    const tx = Util.transform(viewport.transform, item.transform)
    const size = Math.hypot(tx[2], tx[3])
    const ascent = (styles[item.fontName]?.ascent ?? .83) * size
    return [{ text: item.str, x: tx[4], y: tx[5] - ascent, w: Math.max(4, item.width * proxy.userUnit), h: Math.max(size, 4), size, font: styles[item.fontName]?.fontFamily ?? 'sans-serif' }]
  })
}

export function renderPage(proxy: PDFPageProxy, canvas: HTMLCanvasElement, scale: number, rotation: number) {
  const viewport = proxy.getViewport({ scale, rotation })
  canvas.width = Math.max(1, Math.ceil(viewport.width)); canvas.height = Math.max(1, Math.ceil(viewport.height))
  return proxy.render({ canvas, viewport, background: '#ffffff' })
}

function rgbColor(hex: string) {
  const color = Number.parseInt(hex.slice(1), 16)
  return rgb((color >> 16 & 255) / 255, (color >> 8 & 255) / 255, (color & 255) / 255)
}
type MapPoint = (x: number, y: number) => { x: number; y: number }
function addComment(doc: PDFDocument, page: PDFPage, item: Item, map: MapPoint) {
  const first = map(item.x, item.y), last = map(item.x + item.w, item.y + item.h)
  const color = rgbColor(item.color)
  const annotation = doc.context.obj({
    Type: 'Annot',
    Subtype: 'Text',
    Rect: [Math.min(first.x, last.x), Math.min(first.y, last.y), Math.max(first.x, last.x), Math.max(first.y, last.y)],
    Contents: PDFHexString.fromText(item.text ?? ''),
    NM: PDFHexString.fromText(item.id),
    Name: 'Comment',
    C: [color.red, color.green, color.blue],
    P: page.ref,
    Open: false,
  })
  page.node.addAnnot(doc.context.register(annotation))
}

function vectorText(page: PDFPage, item: Item, font: PDFFont, unit: number, map: MapPoint) {
  const size = item.size ?? 16, leading = size * (item.lineHeight ?? 1.25)
  const width = (line: string) => font.widthOfTextAtSize(line, size)
  let lines: string[]
  try {
    const ctx = makeCanvas(1, 1).ctx
    ctx.font = textStyle(item)
    lines = linesFor(item.text ?? '', Math.max(1, item.w - 4), text => ctx.measureText(text).width)
    const available = new Set(font.getCharacterSet())
    if (lines.some(line => [...line].some(character => !available.has(character.codePointAt(0)!)))) return false
  } catch { return false }
  if (lines.some((line, index) => size * 1.28 + index * leading > item.h || width(line) > item.w - 4)) return false
  const at = (x: number, y: number) => {
    const v = rotatedPoint({ x, y }, item.angle)
    return map(item.x + v.x, item.y + v.y)
  }
  if (item.background) page.drawRectangle({ ...at(0, item.h), width: item.w / unit, height: item.h / unit, rotate: degrees(-item.angle), color: rgbColor(item.background), opacity: item.opacity })
  lines.forEach((line, index) => {
    if (!line) return
    const lineWidth = width(line), y = size + index * leading
    const x = item.align === 'center' ? (item.w - lineWidth) / 2 : item.align === 'right' ? item.w - 2 - lineWidth : 2
    page.drawText(line, { ...at(x, y), rotate: degrees(-item.angle), size: size / unit, color: rgbColor(item.color), font, opacity: item.opacity })
    if (item.underline) page.drawLine({ start: at(x, y + size * .13), end: at(x + lineWidth, y + size * .13), color: rgbColor(item.color), thickness: Math.max(1, size / 14) / unit, opacity: item.opacity })
  })
  return true
}

function stripAutomaticActions(doc: PDFDocument) {
  const key = PDFName.of
  doc.catalog.delete(key('OpenAction'))
  doc.catalog.delete(key('AA'))
  const names = doc.catalog.lookupMaybe(key('Names'), PDFDict)
  names?.delete(key('JavaScript'))
  for (const page of doc.getPages()) {
    page.node.delete(key('AA'))
    const annotations = page.node.lookupMaybe(key('Annots'), PDFArray)
    if (!annotations) continue
    for (let index = annotations.size() - 1; index >= 0; index--) {
      const annotation = annotations.lookupMaybe(index, PDFDict)
      // Flattening can delete a widget object while leaving its reference in the page.
      if (!annotation) { annotations.remove(index); continue }
      annotation.delete(key('AA'))
      const action = annotation.lookupMaybe(key('A'), PDFDict)
      if (!action) continue
      const type = action.get(key('S'))?.toString()
      if (type !== '/URI' && type !== '/GoTo') annotation.delete(key('A'))
      else action.delete(key('Next'))
    }
    if (!annotations.size()) page.node.delete(key('Annots'))
  }
}

export type ExportOptions = { pages: Page[]; sanitized: boolean; includeReview: boolean; dpi: number; quality: number; signal?: AbortSignal; progress?: (done: number, total: number) => void }

async function copyExportPages(out: PDFDocument, sources: Sources, pages: Page[], signal?: AbortSignal, preparedSources?: Map<string, PDFDocument>) {
  const groups = new Map<string, number[]>()
  for (const [index, page] of pages.entries()) {
    if (!page.source) continue
    const group = groups.get(page.source) ?? []
    group.push(index)
    groups.set(page.source, group)
  }
  const copies: Array<PDFPage | undefined> = []
  for (const [id, group] of groups) {
    signal?.throwIfAborted()
    let source = preparedSources?.get(id)
    if (!source) {
      source = await PDFDocument.load(sources[id].bytes, { updateMetadata: false })
      // Reassembled PDFs have no shared AcroForm tree. Preserve field appearances.
      if (source.catalog.has(PDFName.of('AcroForm'))) {
        const form = source.getForm()
        form.getFields().filter(f => f.constructor.name === 'PDFSignature').forEach(f => form.removeField(f))
        form.flatten({ updateFieldAppearances: false })
      }
      preparedSources?.set(id, source)
    }
    const copied = await out.copyPages(source, group.map(index => pages[index].index))
    group.forEach((index, offset) => { copies[index] = copied[offset] })
  }
  return copies
}

export async function exportPdf(sources: Sources, options: ExportOptions, preparedSources?: Map<string, PDFDocument>) {
  const { pages, sanitized, includeReview, dpi, quality, signal, progress } = options
  if (!pages.length) throw new Error('Select at least one page to export.')
  if (!sanitized && pages.some(p => p.items.some(isPermanent))) throw new Error('Pages with permanent redactions require sanitized export.')
  await loadItemFonts(pages.flatMap(page => page.items))
  const first = sources[pages[0].source ?? '']
  const inPlace = !sanitized && first && pages.length === first.doc.numPages && pages.every((p, i) => p.source === first.id && p.index === i)
  const out = inPlace ? await PDFDocument.load(first.bytes, { updateMetadata: false }) : await PDFDocument.create({ updateMetadata: false })
  // Do not advertise carried-over signature fields as valid after editing.
  if (inPlace && first.signed) out.getForm().getFields().filter(f => f.constructor.name === 'PDFSignature').forEach(f => out.getForm().removeField(f))
  const copies = !sanitized && !inPlace ? await copyExportPages(out, sources, pages, signal, preparedSources) : []
  const fonts = new Map<string, PDFFont>()
  let fontkitRegistered = false
  for (const [index, p] of pages.entries()) {
    signal?.throwIfAborted()
    const items = sortedItems(p.items.filter(i => includeReview || !i.review))
    const proxy = await getProxy(p, sources)
    if (sanitized) {
      const scale = dpi / 72
      const size = pageSize(p.w, p.h, p.rotation)
      if (Math.ceil(size.w * scale) * Math.ceil(size.h * scale) > 32_000_000 || Math.max(size.w, size.h) * scale > 16_384) throw new Error(`Page ${index + 1} exceeds the safe canvas limit. Reduce the export DPI.`)
      const { canvas, ctx } = makeCanvas(size.w * scale, size.h * scale)
      try {
        if (proxy) {
          const task = renderPage(proxy, canvas, scale, p.rotation)
          const abort = () => task.cancel()
          signal?.addEventListener('abort', abort, { once: true })
          try { await task.promise } finally { signal?.removeEventListener('abort', abort) }
        } else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height) }
        ctx.scale(scale, scale)
        if (p.rotation === 90) ctx.translate(p.h, 0)
        if (p.rotation === 180) ctx.translate(p.w, p.h)
        if (p.rotation === 270) ctx.translate(0, p.w)
        ctx.rotate(p.rotation * Math.PI / 180)
        await paintItems(ctx, items)
        signal?.throwIfAborted()
        const image = quality === 1 ? await out.embedPng(canvas.toDataURL('image/png')) : await out.embedJpg(canvas.toDataURL('image/jpeg', quality))
        out.addPage([size.w, size.h]).drawImage(image, { x: 0, y: 0, width: size.w, height: size.h })
      } finally { canvas.width = canvas.height = 0 }
    } else {
      const target = inPlace ? out.getPage(index) : out.addPage(copies[index] ?? [p.w, p.h])
      target.setRotation(degrees(p.rotation))
      const viewport = proxy?.getViewport({ scale: 1, rotation: 0 })
      const map: MapPoint = (x, y) => { const point = viewport?.convertToPdfPoint(x, y); return point ? { x: point[0], y: point[1] } : { x, y: p.h - y } }
      const unit = proxy?.userUnit ?? 1
      for (const item of items) {
        if (item.opacity === 0) continue
        if (item.kind === 'comment') { addComment(out, target, item, map); continue }
        const fontUrl = isText(item) ? embeddedFont(item) : undefined
        if (fontUrl) {
          if (!fontkitRegistered) { out.registerFontkit((await import('@pdf-lib/fontkit')).default); fontkitRegistered = true }
          if (!fonts.has(fontUrl)) {
            const response = await fetch(fontUrl, { signal })
            if (!response.ok) throw new Error('An embedded font could not be loaded. Refresh the application and try again.')
            fonts.set(fontUrl, await out.embedFont(await response.arrayBuffer(), { subset: true }))
          }
          if (vectorText(target, item, fonts.get(fontUrl)!, unit, map)) continue
        }
        const bottom = rotatedPoint({ x: 0, y: item.h }, item.angle)
        let src = item.src
        if (!src) {
          const factor = Math.min(3, 4096 / Math.max(item.w, item.h))
          const { canvas, ctx } = makeCanvas(item.w * factor, item.h * factor)
          try {
            ctx.scale(canvas.width / item.w, canvas.height / item.h)
            paintItem(ctx, { ...item, x: 0, y: 0, angle: 0, opacity: 1 })
            src = canvas.toDataURL('image/png')
          } finally { canvas.width = canvas.height = 0 }
        } else await loadImage(src)
        const png = await out.embedPng(src)
        target.drawImage(png, { ...map(item.x + bottom.x, item.y + bottom.y), width: item.w / unit, height: item.h / unit, rotate: degrees(-item.angle), opacity: item.opacity })
      }
    }
    progress?.(index + 1, pages.length)
    await new Promise<void>(resolve => setTimeout(resolve, 0))
  }
  signal?.throwIfAborted()
  if (!sanitized) stripAutomaticActions(out)
  return out.save({ updateFieldAppearances: false })
}

export const sheetHasRedaction = (sheet: Sheet) => sheet.pages.some(p => p.items.some(isPermanent))
