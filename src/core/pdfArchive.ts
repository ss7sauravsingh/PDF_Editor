import { Zip, ZipPassThrough } from 'fflate'
import type { PDFDocument } from 'pdf-lib'
import { exportPdf, type ExportOptions, type Sources } from './pdf'

export async function exportPdfArchive(sources: Sources, groups: ExportOptions['pages'][], options: ExportOptions) {
  const chunks: BlobPart[] = []
  const zip = new Zip((error, data) => {
    if (error) throw error
    chunks.push(new Blob([new Uint8Array(data)]))
  })
  const total = options.pages.length
  // A split can copy hundreds of parts from the same PDF. Parse it only once.
  const preparedSources = Object.keys(sources).length === 1 ? new Map<string, PDFDocument>() : undefined
  let exported = 0, bytesWritten = 0
  try {
    for (const [index, pages] of groups.entries()) {
      options.signal?.throwIfAborted()
      const bytes = await exportPdf(sources, {
        ...options,
        pages,
        progress: done => options.progress?.(exported + done, total),
      }, preparedSources)
      options.signal?.throwIfAborted()
      bytesWritten += bytes.length
      if (bytesWritten > 300_000_000) throw new Error('The ZIP would exceed 300 MB. Split fewer pages at a time.')
      const file = new ZipPassThrough(`part-${String(index + 1).padStart(String(groups.length).length, '0')}.pdf`)
      zip.add(file)
      file.push(bytes, true)
      exported += pages.length
    }
    zip.end()
    return new Blob(chunks, { type: 'application/zip' })
  } finally {
    zip.terminate()
  }
}
