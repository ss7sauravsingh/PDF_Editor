import type { PDFDocument } from 'pdf-lib'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { normalizeRotation } from './coordinates'
import { isPermanent, uid, type Page, type Sheet } from './model'
import type { ExportOptions } from './pdfExport'

export type { ExportOptions } from './pdfExport'

const resource = (dir: string) => new URL(`../pdf-resources/${dir}/`, document.baseURI).href

export type Source = { id: string; name: string; bytes: Uint8Array; doc: PDFDocumentProxy; signed: boolean; hasForm: boolean }
export type Sources = Record<string, Source>
export type TextHit = { text: string; x: number; y: number; w: number; h: number; size: number; font: string; angle: number; baseline: number }
export const pdfByteLimit = 300_000_000
const pageText = new WeakMap<PDFPageProxy, Promise<TextHit[]>>()

export async function openPdf(bytes: Uint8Array, name: string, id: string = uid()) {
  if (bytes.length > pdfByteLimit) throw new Error('This PDF exceeds the 300 MB browser limit.')
  if (!new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-')) throw new Error('This file does not have a valid PDF header.')
  const [{ getDocument }, { PDFDict, PDFDocument, PDFName }] = await Promise.all([
    import('./pdfRenderer'),
    import('pdf-lib'),
  ])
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
  if (page.layoutSource) return sources[page.layoutSource]?.doc.getPage(1)
  return page.source ? sources[page.source]?.doc.getPage(page.index + 1) : undefined
}

export function textHits(proxy?: PDFPageProxy): Promise<TextHit[]> {
  if (!proxy) return Promise.resolve([])
  let pending = pageText.get(proxy)
  if (!pending) {
    pending = extractTextHits(proxy).catch(error => { pageText.delete(proxy); throw error })
    pageText.set(proxy, pending)
  }
  return pending
}

async function extractTextHits(proxy: PDFPageProxy): Promise<TextHit[]> {
  const [{ Util }, { items, styles }] = await Promise.all([import('./pdfRenderer'), proxy.getTextContent()])
  const viewport = proxy.getViewport({ scale: 1, rotation: 0 })
  return items.flatMap(item => {
    if (!('str' in item) || !item.str.trim()) return []
    const tx = Util.transform(viewport.transform, item.transform)
    const size = Math.hypot(tx[2], tx[3])
    const style = styles[item.fontName]
    const baseline = (style?.ascent || .83) * size
    const radians = Math.atan2(tx[1], tx[0]) + (style?.vertical ? Math.PI / 2 : 0)
    const advance = (style?.vertical ? item.height : item.width) * proxy.userUnit
    return [{
      text: item.str, x: tx[4] + Math.sin(radians) * baseline, y: tx[5] - Math.cos(radians) * baseline,
      w: Math.max(4, advance), h: Math.max(size, baseline - (style?.descent ?? -.2) * size, 4),
      size, font: style?.fontFamily ?? 'sans-serif', angle: radians * 180 / Math.PI, baseline,
    }]
  })
}

export function renderPage(proxy: PDFPageProxy, canvas: HTMLCanvasElement, scale: number, rotation: number) {
  const viewport = proxy.getViewport({ scale, rotation })
  canvas.width = Math.max(1, Math.ceil(viewport.width)); canvas.height = Math.max(1, Math.ceil(viewport.height))
  return proxy.render({ canvas, viewport, background: '#ffffff' })
}

export async function exportPdf(sources: Sources, options: ExportOptions, preparedSources?: Map<string, PDFDocument>) {
  options.signal?.throwIfAborted()
  const { exportPdf } = await import('./pdfExport')
  return exportPdf(sources, options, preparedSources)
}

export const sheetHasRedaction = (sheet: Sheet) => sheet.pages.some(p => p.items.some(isPermanent))
