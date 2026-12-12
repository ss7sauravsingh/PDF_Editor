import type { PDFDocument } from 'pdf-lib'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { normalizeRotation } from './coordinates'
import { isPermanent, uid, type Page, type Sheet } from './model'
import type { ExportOptions } from './pdfExport'

export type { ExportOptions } from './pdfExport'

const resource = (dir: string) => new URL(`../pdf-resources/${dir}/`, document.baseURI).href

export type Source = { id: string; name: string; bytes: Uint8Array; doc: PDFDocumentProxy; signed: boolean; hasForm: boolean }
export type Sources = Record<string, Source>
export type TextHit = { text: string; x: number; y: number; w: number; h: number; size: number; font: string }
export const pdfByteLimit = 300_000_000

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
  return page.source ? sources[page.source]?.doc.getPage(page.index + 1) : undefined
}

export async function textHits(proxy?: PDFPageProxy): Promise<TextHit[]> {
  if (!proxy) return []
  const [{ Util }, { items, styles }] = await Promise.all([import('./pdfRenderer'), proxy.getTextContent()])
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

export async function exportPdf(sources: Sources, options: ExportOptions, preparedSources?: Map<string, PDFDocument>) {
  options.signal?.throwIfAborted()
  const { exportPdf } = await import('./pdfExport')
  return exportPdf(sources, options, preparedSources)
}

export const sheetHasRedaction = (sheet: Sheet) => sheet.pages.some(p => p.items.some(isPermanent))
