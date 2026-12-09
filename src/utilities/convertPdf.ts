import { Zip, ZipPassThrough } from 'fflate'
import type { PDFPageProxy } from 'pdfjs-dist'
import { parsePages } from '../core/model'
import { openPdf, renderPage } from '../core/pdf'
import { makeCanvas } from '../core/paint'

export type ConvertOptions = {
  pages: string
  resolution: number
  signal: AbortSignal
  progress: (done: number, total: number) => void
}

async function jpeg(page: PDFPageProxy, resolution: number, signal: AbortSignal) {
  const scale = resolution / 72
  const { width, height } = page.getViewport({ scale })
  if (Math.ceil(width) * Math.ceil(height) > 24_000_000 || Math.max(width, height) > 8192) {
    throw new Error('A page is too large at this resolution. Choose a lower JPG resolution.')
  }
  const { canvas } = makeCanvas(width, height)
  const task = renderPage(page, canvas, scale, page.rotate)
  const abort = () => task.cancel()
  signal.addEventListener('abort', abort, { once: true })
  try {
    await task.promise
    signal.throwIfAborted()
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('This page could not be converted to JPG.'))
    }, 'image/jpeg', .88))
  } finally {
    signal.removeEventListener('abort', abort)
    canvas.width = canvas.height = 0
  }
}

export async function convertPdf(bytes: Uint8Array, fileName: string, mode: 'pdf-to-jpg' | 'pdf-to-text', options: ConvertOptions) {
  const { source, pages } = await openPdf(bytes, fileName)
  const { signal, progress } = options
  const parts: BlobPart[] = []
  let zip: Zip | undefined
  try {
    const indexes = options.pages.trim() ? parsePages(options.pages.trim(), pages.length) : pages.map(page => page.index)
    if (mode === 'pdf-to-jpg' && indexes.length > 1) {
      zip = new Zip((error, data) => {
        if (error) throw error
        parts.push(new Uint8Array(data))
      })
    }
    const text: string[] = []
    let image: Blob | undefined, imageName = '', totalBytes = 0
    const base = fileName.replace(/\.pdf$/i, '') || 'document'
    const digits = String(pages.length).length
    for (const [position, index] of indexes.entries()) {
      signal.throwIfAborted()
      const page = await source.doc.getPage(index + 1)
      signal.throwIfAborted()
      if (mode === 'pdf-to-text') {
        const { items } = await page.getTextContent()
        text.push(items.flatMap(item => 'str' in item ? [item.str + (item.hasEOL ? '\n' : ' ')] : []).join('').trim().replace(/[ \t]+\n/g, '\n'))
      } else {
        image = await jpeg(page, options.resolution, signal)
        imageName = `page-${String(index + 1).padStart(digits, '0')}.jpg`
        if (zip) {
          totalBytes += image.size
          if (totalBytes > 300_000_000) throw new Error('The ZIP would exceed 300 MB. Convert fewer pages at a time.')
          const entry = new ZipPassThrough(imageName)
          zip.add(entry)
          entry.push(new Uint8Array(await image.arrayBuffer()), true)
        }
      }
      progress(position + 1, indexes.length)
    }
    signal.throwIfAborted()
    if (mode === 'pdf-to-text') {
      if (!text.some(Boolean)) throw new Error('No selectable text was found. Scanned pages need OCR before text can be extracted.')
      return { name: `${base}.txt`, blob: new Blob([text.join('\n\n\f\n\n')], { type: 'text/plain;charset=utf-8' }) }
    }
    if (zip) {
      zip.end()
      return { name: `${base}-jpg.zip`, blob: new Blob(parts, { type: 'application/zip' }) }
    }
    return { name: `${base}-${imageName}`, blob: image! }
  } finally {
    zip?.terminate()
    await source.doc.loadingTask.destroy().catch(() => {})
  }
}
