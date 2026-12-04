import { expect, test, type Page } from '@playwright/test'
import { PDFDict, PDFDocument, PDFName, StandardFonts, degrees } from 'pdf-lib'
import { readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'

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
  await expect(page.locator('.page-frame canvas.pdf-canvas')).toHaveAttribute('data-ready', 'true')
}

async function clickPage(page: Page, x = .25, y = .22) {
  const rect = (await page.locator('.page-frame').boundingBox())!
  await page.mouse.click(rect.x + rect.width * x, rect.y + rect.height * y)
}

test('edits a 20-page PDF and reopens a local project without sending document data', async ({ page }, info) => {
  const outbound: string[] = []
  page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4193/') || request.method() !== 'GET') outbound.push(request.url()) })
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'MoU Studio' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('welcome.png') })
  await upload(page, 20)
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
  await expect(page.locator('.page-frame canvas.pdf-canvas')).toHaveAttribute('data-ready', 'true')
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
  await page.goto('./')
  await upload(page, 3)
  const artwork = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 150; canvas.height = 70
    const ctx = canvas.getContext('2d')!; ctx.strokeStyle = '#2053b0'; ctx.lineWidth = 5; ctx.strokeRect(12, 15, 120, 42)
    ctx.fillStyle = '#2053b0'; ctx.font = '20px sans-serif'; ctx.fillText('REVIEWED', 20, 43)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.getByRole('button', { name: 'Add Stamp' }).click()
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'reviewed.png', mimeType: 'image/png', buffer: Buffer.from(artwork, 'base64') })
  await page.getByRole('button', { name: 'Auto-crop margins' }).click()
  await page.getByRole('button', { name: 'Remove white', exact: true }).click()
  await page.getByRole('button', { name: 'Save stamp' }).click()
  await page.getByRole('button', { name: 'Place', exact: true }).click()
  await clickPage(page)
  await page.getByRole('button', { name: 'Apply to pages', exact: true }).click()
  await page.getByLabel('Placement').selectOption('br')
  await page.getByRole('button', { name: 'Apply copies' }).click()
  await expect(page.getByText('Applied copies to 3 pages.')).toBeVisible()
  await page.getByRole('button', { name: 'Add Signature' }).click()
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'authorized.png', mimeType: 'image/png', buffer: Buffer.from(artwork, 'base64') })
  await page.getByRole('button', { name: 'Save signature' }).click()
  await page.getByRole('button', { name: 'Place', exact: true }).click()
  await clickPage(page, .55, .3)
  await page.getByRole('button', { name: 'Replace Text' }).click()
  await page.getByRole('button', { name: 'Replace Contract review', exact: true }).click()
  await page.getByRole('textbox', { name: 'Replacement text' }).fill('Final contract')
  await page.getByRole('button', { name: 'Save text' }).click()
  await page.getByRole('button', { name: 'Permanent Redaction' }).click()
  const rect = (await page.locator('.page-frame').boundingBox())!
  await page.mouse.move(rect.x + rect.width * .08, rect.y + rect.height * .622)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * .55, rect.y + rect.height * .668, { steps: 12 })
  await page.mouse.up()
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
