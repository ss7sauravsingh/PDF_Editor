import { expect, test, type Page } from '@playwright/test'
import { PDFDict, PDFDocument, PDFName, StandardFonts, degrees } from 'pdf-lib'
import { readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { unzipSync } from 'fflate'

async function fixture(count: number) {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (let n = 0; n < count; n++) {
    const page = doc.addPage(n === 1 ? [680, 440] : [600, 800])
    if (n === 1) { page.setCropBox(30, 20, 600, 400); page.setRotation(degrees(90)) }
    page.drawText('Contract review', { x: 65, y: 325, font, size: 20 })
    page.drawText(`CONFIDENTIAL-REFERENCE-${n + 1}`, { x: 65, y: 275, font, size: 14 })
  }
  if (count > 2) await doc.attach(new Uint8Array([83, 69, 67, 82, 69, 84]), 'internal-note.txt')
  return Buffer.from(await doc.save())
}

async function upload(page: Page, count: number) {
  await page.getByLabel('Open PDF file', { exact: true }).setInputFiles({ name: 'Generated Agreement.pdf', mimeType: 'application/pdf', buffer: await fixture(count) })
  await expect(page.getByRole('button', { name: `Page ${count}`, exact: true })).toBeVisible()
  await expect(currentPage(page).locator('canvas.pdf-canvas')).toHaveAttribute('data-ready', 'true')
}

const currentPage = (page: Page) => page.locator('.page-wrap[aria-current="page"]')

async function clickPage(page: Page, x = .25, y = .22) {
  const rect = (await currentPage(page).locator('.page-frame').boundingBox())!
  await page.mouse.click(rect.x + rect.width * x, rect.y + rect.height * y)
}

test('merges PDFs and downloads ordered page groups in one archive', async ({ page }) => {
  await page.goto('./merge-pdf/')
  const first = { name: 'First.pdf', mimeType: 'application/pdf', buffer: await fixture(2) }
  const second = { name: 'Second.pdf', mimeType: 'application/pdf', buffer: await fixture(1) }
  const choose = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose PDFs', exact: true }).click()
  const picker = await choose
  expect(picker.isMultiple()).toBeTruthy()
  await picker.setFiles([first, { ...second, buffer: Buffer.from('invalid PDF') }])
  await expect(page.getByRole('alert')).toContainText('Second.pdf')
  await expect(page.locator('.page-wrap')).toHaveCount(0)
  await page.getByLabel('Choose PDFs to merge').setInputFiles([first, second])
  await expect(page.locator('.page-wrap')).toHaveCount(3)
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Pages', { exact: true }).selectOption('split')
  await dialog.getByLabel('Page groups').fill('1–2, 2')
  await expect(dialog.getByRole('alert')).toHaveText('Use each page in only one group.')
  await expect(dialog.getByRole('button', { name: 'Download ZIP' })).toBeDisabled()
  await dialog.getByLabel('Page groups').fill('2–3, 1')
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download ZIP' }).click()
  const archive = await download
  expect(archive.suggestedFilename()).toMatch(/\.zip$/)
  const parts = unzipSync(await readFile((await archive.path())!))
  expect(Object.keys(parts)).toEqual(['part-1.pdf', 'part-2.pdf'])
  const firstPart = await PDFDocument.load(parts['part-1.pdf'])
  const secondPart = await PDFDocument.load(parts['part-2.pdf'])
  expect(firstPart.getPages().map(sheet => sheet.getRotation().angle)).toEqual([90, 0])
  expect(secondPart.getPageCount()).toBe(1)
  expect(secondPart.getPage(0).getRotation().angle).toBe(0)
  await expect(page.locator('.page-wrap')).toHaveCount(3)
})

test('extracts selected pages from the standalone split tool', async ({ page }) => {
  await page.goto('./split-pdf/')
  const choose = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click()
  await (await choose).setFiles({ name: 'Original.pdf', mimeType: 'application/pdf', buffer: await fixture(3) })
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Pages', { exact: true })).toHaveValue('some')
  await dialog.getByLabel('Page numbers').fill('2')
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download PDF' }).click()
  const pdf = await PDFDocument.load(await readFile((await (await download).path())!))
  expect(pdf.getPageCount()).toBe(1)
  expect(pdf.getPage(0).getRotation().angle).toBe(90)
})

test('converts JPG and PNG images on a phone-sized screen without uploading the images', async ({ page }) => {
  const outbound: string[] = []
  page.on('request', request => {
    const url = request.url()
    if (url.startsWith('blob:')) return
    if (!url.startsWith('http://127.0.0.1:4193/') || request.method() !== 'GET') outbound.push(url)
  })
  await page.setViewportSize({ width: 390, height: 760 })
  await page.goto('./jpg-to-pdf/')
  const choose = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Choose images', exact: true }).click()
  const images = await page.evaluate(() => {
    return [[120, 75, 'image/jpeg'], [75, 120, 'image/png']].map(([width, height, mime]) => {
      const canvas = document.createElement('canvas')
      canvas.width = Number(width)
      canvas.height = Number(height)
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#2958cf'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      return canvas.toDataURL(String(mime)).split(',')[1]
    })
  })
  await (await choose).setFiles([
    { name: 'Landscape.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(images[0], 'base64') },
    { name: 'Portrait.png', mimeType: 'image/png', buffer: Buffer.from(images[1], 'base64') },
  ])
  await expect(page.locator('.page-wrap')).toHaveCount(2)
  await expect(currentPage(page).locator('canvas.pdf-canvas')).toHaveAttribute('data-ready', 'true')
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('dialog').getByRole('button', { name: 'Download PDF' }).click()
  const pdf = await PDFDocument.load(await readFile((await (await download).path())!))
  expect(pdf.getPages().map(sheet => sheet.getWidth() > sheet.getHeight())).toEqual([true, false])
  expect(outbound).toEqual([])
})

test('keeps the document and page controls usable on a narrow screen', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 760 })
  await page.goto('./edit-pdf/')
  const workspace = page.getByRole('main', { name: 'PDF workspace' })
  await expect(page.getByRole('heading', { name: 'PDF Editor' })).toBeVisible()
  await expect.poll(async () => Math.round((await workspace.boundingBox())!.width)).toBe(390)
  await page.screenshot({ path: info.outputPath('compact-welcome.png') })
  await expect(page.getByRole('button', { name: 'Add Text' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Add Image' })).toBeEnabled()
  await page.getByLabel('Open PDF file', { exact: true }).setInputFiles({ name: 'Narrow editor.pdf', mimeType: 'application/pdf', buffer: await fixture(3) })
  await expect(currentPage(page).locator('canvas.pdf-canvas')).toHaveAttribute('data-ready', 'true')
  await expect(page.getByRole('button', { name: 'Add Text' })).toBeEnabled()
  await expect(page.getByLabel('Zoom', { exact: true }).locator('option:checked')).toHaveText(/^\d+%$/)
  await page.getByRole('button', { name: 'Expand pages' }).click()
  await expect(page.getByRole('button', { name: 'Add blank page' })).toBeVisible()
  await page.getByRole('button', { name: 'Page 2', exact: true }).click()
  await expect(page.getByLabel('Go to page')).toHaveValue('2')
  await expect(page.getByRole('button', { name: 'Expand pages' })).toBeVisible()
})

test('edits a 20-page PDF and reopens a local project without sending document data', async ({ page }, info) => {
  const outbound: string[] = []
  page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4193/') || request.method() !== 'GET') outbound.push(request.url()) })
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.goto('./edit-pdf/')
  await expect(page).toHaveTitle('PDF Editor')
  await expect(page.getByRole('heading', { name: 'PDF Editor' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('welcome.png') })
  await upload(page, 20)
  await expect(page.locator('.page-wrap')).toHaveCount(20)
  const firstPage = currentPage(page).locator('.page-frame')
  const firstHeight = (await firstPage.boundingBox())!.height
  await firstPage.hover()
  await page.mouse.wheel(0, firstHeight)
  const pageNumber = page.getByLabel('Go to page')
  await expect(pageNumber).toHaveValue('2')
  await page.getByRole('button', { name: 'Single page view', exact: true }).click()
  await expect(page.locator('.page-wrap')).toHaveCount(1)
  await expect(pageNumber).toHaveValue('2')
  await page.getByRole('button', { name: 'Continuous scrolling', exact: true }).click()
  await expect(currentPage(page).locator('.page-frame')).toBeInViewport()
  await page.getByRole('button', { name: 'Previous page', exact: true }).click()
  await expect(pageNumber).toHaveValue('1')
  await page.getByRole('button', { name: 'Add Text', exact: true }).click()
  await clickPage(page)
  await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Authorized Person')
  await page.getByRole('button', { name: 'Save text' }).click()
  await expect(page.getByRole('button', { name: 'Edit text' })).toBeVisible()
  await page.getByLabel('Rotation (°)').fill('15')
  await page.getByLabel('Rotation (°)').press('Enter')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await page.getByRole('button', { name: 'Rotate current page' }).click()
  await page.getByRole('button', { name: 'Page 1 options' }).click()
  await page.getByRole('menuitem', { name: 'Move page down' }).click()
  await page.getByRole('button', { name: 'Save editable project' }).click()
  const projectDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save project', exact: true }).click()
  const saved = await projectDownload
  const data = JSON.parse(await readFile((await saved.path())!, 'utf8'))
  expect(data.sheet.pages[1].items[0]).toMatchObject({ angle: 15, text: 'Authorized Person' })
  expect(data.sheet.pages[1].rotation).toBe(90)
  await page.getByRole('button', { name: 'Close document' }).click()
  await page.getByLabel('Open project file', { exact: true }).setInputFiles({ name: 'Generated Agreement.mouproject', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) })
  await expect(page.getByRole('button', { name: 'Page 20', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Page 2', exact: true }).click()
  await expect(page.locator('[title="Authorized Person"]')).toBeVisible()
  await expect(currentPage(page).locator('canvas.pdf-canvas')).toHaveAttribute('data-ready', 'true')
  await page.screenshot({ path: info.outputPath('editor.png') })
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  const output = page.waitForEvent('download')
  await page.getByRole('dialog').getByRole('button', { name: 'Download PDF' }).click()
  const exported = await output
  const doc = await PDFDocument.load(await readFile((await exported.path())!))
  expect(doc.getPageCount()).toBe(20)
  expect(doc.getPage(0).getCropBox()).toMatchObject({ x: 30, y: 20, width: 600, height: 400 })
  expect(doc.getPage(1).getRotation().angle).toBe(90)
  const standard = info.outputPath('standard.pdf')
  await exported.saveAs(standard)
  const fontDescriptors = doc.context.enumerateIndirectObjects().map(([, obj]) => obj).filter((obj): obj is PDFDict => obj instanceof PDFDict && obj.has(PDFName.of('FontFile2')))
  expect(fontDescriptors.length).toBeGreaterThan(0)
  if (process.env.PDF_TEXT_PYTHON) {
    expect(execFileSync(process.env.PDF_TEXT_PYTHON, ['-c', 'from pypdf import PdfReader; import sys; print(PdfReader(sys.argv[1]).pages[1].extract_text())', standard], { encoding: 'utf8' })).toContain('Authorized Person')
  }
  expect(outbound).toEqual([])
  expect(pageErrors).toEqual([])
})

test('applies a transparent stamp and sanitizes redacted content into fresh page images', async ({ page }, info) => {
  await page.goto('./edit-pdf/')
  await upload(page, 3)
  const artwork = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 150; canvas.height = 70
    const ctx = canvas.getContext('2d')!; ctx.strokeStyle = '#2053b0'; ctx.lineWidth = 5; ctx.strokeRect(12, 15, 120, 42)
    ctx.fillStyle = '#2053b0'; ctx.font = '20px sans-serif'; ctx.fillText('REVIEWED', 20, 43)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  const toolbar = page.getByRole('navigation', { name: 'PDF editing tools' })
  await expect(toolbar.getByRole('button', { name: 'Add Stamp' })).toHaveCount(0)
  await expect(toolbar.getByRole('button', { name: 'Add Signature' })).toHaveCount(0)
  await toolbar.getByRole('button', { name: 'Add Image' }).click()
  await expect(page.getByLabel('Image type').getByRole('option')).toHaveText(['Image', 'Signature'])
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'reviewed.png', mimeType: 'image/png', buffer: Buffer.from(artwork, 'base64') })
  await page.getByRole('button', { name: 'Auto-crop margins' }).click()
  await page.getByRole('button', { name: 'Remove white', exact: true }).click()
  await page.getByRole('button', { name: 'Save image' }).click()
  await page.getByRole('button', { name: 'Place', exact: true }).click()
  await clickPage(page)
  await page.getByRole('button', { name: 'Apply to pages', exact: true }).click()
  await page.getByLabel('Placement').selectOption('br')
  await page.getByRole('button', { name: 'Apply copies' }).click()
  await expect(page.getByText('Applied copies to 3 pages.')).toBeVisible()
  await toolbar.getByRole('button', { name: 'Add Image' }).click()
  await page.getByLabel('Image type').selectOption('signature')
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'authorized.png', mimeType: 'image/png', buffer: Buffer.from(artwork, 'base64') })
  await page.getByRole('button', { name: 'Save signature' }).click()
  await page.getByRole('button', { name: 'Place', exact: true }).click()
  await clickPage(page, .55, .3)
  const signatureOnPage = (index: number) => page.locator('.page-wrap').nth(index).locator('.object-target[title="signature"]')
  for (let index = 1; index < 3; index++) await expect(signatureOnPage(index)).toHaveCount(0)
  const copySignature = page.getByRole('button', { name: 'Copy signature to all pages', exact: true })
  await copySignature.click()
  await copySignature.click()
  for (let index = 0; index < 3; index++) await expect(signatureOnPage(index)).toHaveCount(1)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(signatureOnPage(0)).toHaveCount(1)
  for (let index = 1; index < 3; index++) await expect(signatureOnPage(index)).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  for (let index = 0; index < 3; index++) await expect(signatureOnPage(index)).toHaveCount(1)
  await toolbar.getByRole('button', { name: 'Add Image' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type=file]').setInputFiles({ name: 'artwork.png', mimeType: 'image/png', buffer: Buffer.from(artwork, 'base64') })
  await dialog.getByRole('button', { name: 'Save image' }).click()
  await dialog.getByRole('button', { name: 'Close dialog' }).click()

  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const clearImages = dialog.getByRole('button', { name: 'Clear images', exact: true })
  await clearImages.click()
  await expect(clearImages).toBeDisabled()
  await dialog.getByRole('button', { name: 'Close dialog' }).click()
  await expect(currentPage(page).locator('.object-target[title="signature"]')).toHaveCount(1)
  await expect(currentPage(page).locator('.object-target[title="image"]')).toHaveCount(2)
  await toolbar.getByRole('button', { name: 'Add Image' }).click()
  for (const kind of ['image', 'signature']) {
    await dialog.getByLabel('Image type').selectOption(kind)
    await expect(dialog.getByText(new RegExp(`No ${kind}s yet`))).toBeVisible()
  }
  await dialog.getByRole('button', { name: 'Close dialog' }).click()

  await page.getByRole('button', { name: 'Replace Text' }).click()
  await currentPage(page).getByRole('button', { name: 'Replace Contract review', exact: true }).click()
  await page.getByRole('textbox', { name: 'Replacement text' }).fill('Final contract')
  await page.getByRole('button', { name: 'Save text' }).click()
  await expect(toolbar.getByRole('button', { name: 'Permanent Redaction' })).toHaveCount(0)
  await toolbar.getByRole('button', { name: 'Replace Text' }).click()
  await page.getByRole('button', { name: 'Replace CONFIDENTIAL-REFERENCE-1', exact: true }).click()
  await page.getByLabel('Replacement mode').selectOption('permanent')
  await page.getByRole('textbox', { name: 'Replacement text' }).fill('')
  await page.getByLabel('Cover color').fill('#111827')
  await page.getByRole('button', { name: 'Save text' }).click()
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click()
  await expect(page.getByLabel('PDF format')).toHaveValue('sanitized')
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Download PDF' })).toBeDisabled()
  await page.getByLabel('I confirm sanitized export').check()
  await page.getByLabel('Resolution').selectOption('150')
  const pending = page.waitForEvent('download')
  await page.getByRole('dialog').getByRole('button', { name: 'Download PDF' }).click()
  const result = await pending
  const output = info.outputPath('sanitized.pdf')
  await result.saveAs(output)
  const bytes = await readFile(output)
  const pdf = await PDFDocument.load(bytes)
  expect(pdf.getPageCount()).toBe(3)
  expect(pdf.getPage(1).getSize()).toEqual({ width: 400, height: 600 })
  expect(pdf.catalog.has(PDFName.of('Names'))).toBe(false)
  expect(pdf.catalog.has(PDFName.of('AcroForm'))).toBe(false)
  expect(pdf.context.enumerateIndirectObjects().filter(([, obj]) => obj instanceof PDFDict && obj.has(PDFName.of('Font')))).toHaveLength(0)
  expect(bytes.includes(Buffer.from('CONFIDENTIAL-REFERENCE'))).toBe(false)
  if (process.env.VERIFY_POPPLER) {
    if (process.env.PDF_TEXT_PYTHON) {
      expect(execFileSync(process.env.PDF_TEXT_PYTHON, ['-c', 'from pypdf import PdfReader; import sys; print("".join(p.extract_text() for p in PdfReader(sys.argv[1]).pages))', output], { encoding: 'utf8' }).trim()).toBe('')
    } else expect(execFileSync('pdftotext', [output, '-'], { encoding: 'utf8' }).trim()).toBe('')
    const prefix = info.outputPath('sanitized-render')
    execFileSync('pdftoppm', ['-f', '1', '-l', '1', '-r', '72', '-png', output, prefix])
    const png = await readFile(`${prefix}-1.png`)
    const pixel = await page.evaluate(async (imageData) => {
      const image = new Image(); image.src = `data:image/png;base64,${imageData}`; await image.decode()
      const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
      const ctx = canvas.getContext('2d')!; ctx.drawImage(image, 0, 0)
      return Array.from(ctx.getImageData(85, 515, 1, 1).data)
    }, png.toString('base64'))
    expect(pixel).toEqual([17, 24, 39, 255])
  }
})
