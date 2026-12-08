import { PDFDocument } from 'pdf-lib'
import { makeCanvas } from './paint'

export async function photosToPdf(files: File[], progress: (done: number) => void) {
  const doc = await PDFDocument.create()
  for (const [index, file] of files.entries()) {
    if (!/\.(?:jpe?g|png|webp)$/i.test(file.name) && !/^image\/(?:jpeg|png|webp)$/i.test(file.type)) {
      throw new Error(`${file.name}: Choose a JPG, PNG, or WebP image.`)
    }
    if (file.size > 30_000_000) throw new Error(`${file.name}: Each image must be 30 MB or smaller.`)
    const url = URL.createObjectURL(file)
    const image = new Image()
    try {
      image.src = url
      await image.decode()
      const { naturalWidth: width, naturalHeight: height } = image
      const scale = Math.min(1, 3000 / Math.max(width, height))
      const { canvas, ctx } = makeCanvas(width * scale, height * scale)
      try {
        const jpeg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)
        if (jpeg) {
          ctx.fillStyle = '#fff'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
        }
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        const embedded = jpeg
          ? await doc.embedJpg(canvas.toDataURL('image/jpeg', .92))
          : await doc.embedPng(canvas.toDataURL('image/png'))
        const landscape = width > height
        const page = doc.addPage(landscape ? [841.89, 595.28] : [595.28, 841.89])
        const size = embedded.scaleToFit(page.getWidth(), page.getHeight())
        page.drawImage(embedded, { ...size, x: (page.getWidth() - size.width) / 2, y: (page.getHeight() - size.height) / 2 })
        await doc.flush()
      } finally {
        canvas.width = canvas.height = 0
      }
    } catch (error) {
      throw new Error(`${file.name}: The image could not be converted.`, { cause: error })
    } finally {
      URL.revokeObjectURL(url)
    }
    progress(index + 1)
  }
  return doc.save()
}
