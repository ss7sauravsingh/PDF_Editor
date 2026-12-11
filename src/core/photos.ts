import { makeCanvas } from './paint'
import { photoBatchLimit, photoFileLimit } from './photoFiles'

async function withPhoto<T>(file: File, failure: string, useImage: (image: HTMLImageElement) => T | Promise<T>) {
  if (!/\.(?:jpe?g|png|webp)$/i.test(file.name) && !/^image\/(?:jpeg|png|webp)$/i.test(file.type)) {
    throw new Error(`${file.name}: Choose a JPG, PNG, or WebP image.`)
  }
  if (file.size > photoFileLimit) throw new Error(`${file.name}: Each image must be 30 MB or smaller.`)
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
    return await useImage(image)
  } catch (error) {
    throw new Error(`${file.name}: ${failure}`, { cause: error })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function previewPhoto(file: File) {
  return withPhoto(file, 'The image could not be opened.', image => {
    const { naturalWidth: width, naturalHeight: height } = image
    const scale = Math.min(1, 240 / Math.max(width, height))
    const { canvas, ctx } = makeCanvas(width * scale, height * scale)
    try {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/webp', .8)
    } finally {
      canvas.width = canvas.height = 0
    }
  })
}

export async function photosToPdf(files: File[], progress: (done: number) => void) {
  if (files.reduce((size, file) => size + file.size, 0) > photoBatchLimit) {
    throw new Error('Choose up to 150 MB of images at a time.')
  }
  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  for (const [index, file] of files.entries()) {
    await withPhoto(file, 'The image could not be converted.', async image => {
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
    })
    progress(index + 1)
  }
  return doc.save()
}
