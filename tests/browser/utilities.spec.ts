import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { PDFDocument, degrees } from 'pdf-lib'

async function fixture(withPadding = false, useObjectStreams = true) {
  const pdf = await PDFDocument.create()
  const first = pdf.addPage([440, 560])
  first.drawText('Private sample page one', { x: 45, y: 500, size: 22 })
  if (withPadding) first.node.addContentStream(pdf.context.register(pdf.context.stream(new Uint8Array(150_000).fill(32))))
  const second = pdf.addPage([440, 560])
  second.drawText('Second page selected', { x: 45, y: 500, size: 22 })
  second.setRotation(degrees(90))
  return Buffer.from(await pdf.save({ useObjectStreams }))
}

async function choose(page: Page, buffer: Buffer, name = 'Sample.pdf') {
  await page.getByLabel('Choose a PDF file', { exact: true }).setInputFiles({ name, mimeType: 'application/pdf', buffer })
}

async function download(page: Page, name: string) {
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name, exact: true }).click()
  return pending
}

test('compresses locally while retaining page structure and searchable text', async ({ page }, info) => {
  await page.goto('./compress-pdf/')
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeEnabled()
  const guide = page.locator('details.tool-guide')
  const summary = guide.getByText('PDF compression guide', { exact: true })
  await expect(guide).not.toHaveAttribute('open', '')
  await summary.press('Enter')
  await expect(guide.getByRole('listitem')).toHaveCount(3)
  await expect(guide.getByRole('heading', { name: 'Will the text still be searchable?' })).toBeVisible()
  const original = await fixture(true)
  await choose(page, original)
  await expect(guide).toHaveAttribute('open', '')
  await summary.click()
  await expect(page.getByRole('radio', { name: /Balanced/ })).toBeChecked()
  await page.getByRole('radio', { name: /Preserve quality/ }).check()
  const saved = await download(page, 'Compress PDF')
  expect(saved.suggestedFilename()).toBe('Sample-compressed.pdf')
  const path = info.outputPath('compressed.pdf')
  await saved.saveAs(path)
  const compressed = await readFile(path)
  expect(compressed.length).toBeLessThan(original.length / 2)
  expect((await PDFDocument.load(compressed)).getPage(1).getRotation().angle).toBe(90)
  const result = page.getByRole('region', { name: 'PDF compressed', exact: true })
  await expect(result.getByText('Original size', { exact: true })).toBeVisible()
  await expect(result.getByText('Compressed size', { exact: true })).toBeVisible()
  await expect(result.getByText(/% smaller/)).toBeVisible()
  await expect(page.getByRole('radio', { name: /Smaller file/ })).toBeEnabled()

  await page.setViewportSize({ width: 320, height: 820 })
  await choose(page, compressed, 'Optimized.pdf')
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click()
  const unchanged = page.getByRole('region', { name: 'No size reduction', exact: true })
  await expect(unchanged.getByText('Original size', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const originalDownload = await download(page, 'Download original')
  expect(originalDownload.suggestedFilename()).toBe('Optimized.pdf')
  expect(await readFile((await originalDownload.path())!)).toEqual(compressed)

  await page.goto('./pdf-to-text/')
  await choose(page, compressed)
  await page.getByLabel('Pages').fill('2')
  const text = await download(page, 'Extract text')
  expect(text.suggestedFilename()).toBe('Sample.txt')
  expect((await readFile((await text.path())!, 'utf8')).trim()).toBe('Second page selected')
})

test('compresses a readable PDF with a recoverable cross-reference warning', async ({ page }) => {
  await page.goto('./compress-pdf/')
  const clean = (await fixture(true, false)).toString('latin1')
  const damaged = Buffer.from(clean.replace(/(startxref\s+)\d+(\s+%%EOF)/, (_, start, end) => `${start}0${end}`), 'latin1')
  expect(damaged.equals(Buffer.from(clean, 'latin1'))).toBe(false)
  await choose(page, damaged, 'Scanned copy.pdf')
  await page.getByRole('radio', { name: /Smaller file/ }).check()
  const saved = await download(page, 'Compress PDF')
  expect(saved.suggestedFilename()).toBe('Scanned copy-compressed.pdf')
  const bytes = await readFile((await saved.path())!)
  expect(bytes.length).toBeLessThan(damaged.length)
  const pdf = await PDFDocument.load(bytes)
  expect(pdf.getPages().map(sheet => sheet.getRotation().angle)).toEqual([0, 90])
  await expect(page.getByRole('region', { name: 'PDF compressed', exact: true })).toBeVisible()
})

test('converts selected pages to JPG or an ordered ZIP on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 })
  await page.goto('./pdf-to-jpg/')
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeEnabled()
  const guide = page.locator('details.tool-guide')
  const summary = guide.getByText('PDF to JPG guide', { exact: true })
  await summary.press('Enter')
  await expect(guide.getByRole('listitem')).toHaveCount(3)
  await choose(page, await fixture())
  await expect(guide).toHaveAttribute('open', '')
  await summary.click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await expect(page.getByLabel('Resolution')).toHaveValue('144')
  await page.getByLabel('Pages', { exact: true }).fill('3')
  await page.getByRole('button', { name: 'Convert to JPG', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Use page numbers between 1 and 2.')
  await page.getByLabel('Pages', { exact: true }).fill('2')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByLabel('Resolution').selectOption('96')
  const jpg = await download(page, 'Convert to JPG')
  expect(jpg.suggestedFilename()).toBe('Sample-page-2.jpg')
  const image = await readFile((await jpg.path())!)
  expect(Array.from(image.subarray(0, 2))).toEqual([255, 216])
  await expect(page.getByRole('heading', { name: 'Your JPG is ready' })).toBeFocused()
  const again = await download(page, 'Download again')
  expect(await readFile((await again.path())!)).toEqual(image)
  await page.getByRole('button', { name: 'Change settings' }).click()
  await expect(page.getByLabel('Pages', { exact: true })).toHaveValue('2')
  await expect(page.getByLabel('Resolution')).toHaveValue('96')
  await page.getByLabel('Pages', { exact: true }).fill('')
  const archive = await download(page, 'Convert to JPG')
  expect(archive.suggestedFilename()).toBe('Sample-jpg.zip')
  const images = unzipSync(await readFile((await archive.path())!))
  expect(Object.keys(images)).toEqual(['page-1.jpg', 'page-2.jpg'])
  await expect(page.getByRole('heading', { name: 'Your JPGs are ready' })).toBeFocused()
})

test('extracts selected text on mobile and explains how to handle image-only pages', async ({ page }) => {
  const pdf = await PDFDocument.create()
  const image = await pdf.embedPng('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFGkAAAAASUVORK5CYII=')
  pdf.addPage().drawImage(image, { x: 40, y: 50, width: 120, height: 120 })
  pdf.addPage().drawText('Selectable café text')
  pdf.addPage().drawText('Text on the next page')
  await page.setViewportSize({ width: 320, height: 820 })
  await page.goto('./pdf-to-text/')
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeEnabled()
  const guide = page.locator('details.tool-guide')
  await guide.getByText('PDF to Text guide', { exact: true }).press('Enter')
  await expect(guide.getByRole('listitem')).toHaveCount(3)
  await choose(page, Buffer.from(await pdf.save()), 'Mixed pages.pdf')
  await expect(guide).toHaveAttribute('open', '')
  await expect(page.getByRole('heading', { name: 'Text extraction settings' })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const pages = page.getByLabel('Pages', { exact: true })
  await pages.fill('1')
  await page.getByRole('button', { name: 'Extract text', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('No selectable text was found')
  await pages.fill('2')
  await expect(page.getByRole('alert')).toHaveCount(0)
  const text = await download(page, 'Extract text')
  expect(text.suggestedFilename()).toBe('Mixed pages.txt')
  const bytes = await readFile((await text.path())!)
  expect(bytes.toString('utf8')).toBe('Selectable café text')
  await expect(page.getByRole('heading', { name: 'Your text file is ready' })).toBeFocused()
  const again = await download(page, 'Download again')
  expect(await readFile((await again.path())!)).toEqual(bytes)
  await page.getByRole('button', { name: 'Change pages', exact: true }).click()
  await expect(pages).toHaveValue('2')
  await pages.fill('2–3')
  const range = await download(page, 'Extract text')
  expect(await readFile((await range.path())!, 'utf8')).toBe('Selectable café text\n\n\f\n\nText on the next page')
})

test('protects and unlocks PDFs locally using the current password', async ({ page }, info) => {
  const network: string[] = []
  page.context().on('request', request => {
    if (/^https?:/.test(request.url()) && (!request.url().startsWith('http://127.0.0.1:4193/') || request.method() !== 'GET' || request.postData())) network.push(request.url())
  })
  const password = 'Tea & coffee = 24!'
  await page.setViewportSize({ width: 320, height: 820 })
  await page.goto('./protect-pdf/')
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeEnabled()
  const guide = page.locator('details.tool-guide')
  await guide.getByText('PDF protection guide', { exact: true }).press('Enter')
  await expect(guide.getByRole('listitem')).toHaveCount(3)
  await choose(page, await fixture())
  await expect(guide).toHaveAttribute('open', '')
  await expect(page.getByRole('heading', { name: 'Set an opening password', exact: true })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const newPassword = page.getByLabel('New password', { exact: true })
  const confirmation = page.getByLabel('Confirm password', { exact: true })
  const protect = page.getByRole('button', { name: 'Protect PDF', exact: true })
  await newPassword.fill('é'.repeat(64))
  await expect(newPassword).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText(/The limit is 127 bytes/)).toBeVisible()
  await newPassword.fill(password)
  await confirmation.fill('different')
  await expect(confirmation).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Passwords must match.')).toBeVisible()
  await expect(protect).toBeDisabled()
  await confirmation.fill(password)
  const show = page.getByRole('checkbox', { name: 'Show passwords' })
  await show.check()
  await expect(newPassword).toHaveAttribute('type', 'text')
  await expect(confirmation).toHaveAttribute('type', 'text')
  await show.uncheck()
  await expect(newPassword).toHaveAttribute('type', 'password')
  const secured = await download(page, 'Protect PDF')
  expect(secured.suggestedFilename()).toBe('Sample-protected.pdf')
  const securedPath = info.outputPath('protected.pdf')
  await secured.saveAs(securedPath)
  const encrypted = await readFile(securedPath)
  await expect(PDFDocument.load(encrypted)).rejects.toThrow(/encrypted/i)
  await expect(page.getByRole('heading', { name: 'Your protected PDF is ready', exact: true })).toBeFocused()
  const again = await download(page, 'Download again')
  expect(await readFile((await again.path())!)).toEqual(encrypted)
  await page.getByRole('button', { name: 'Set another password', exact: true }).click()
  await expect(newPassword).toHaveValue('')
  await expect(confirmation).toHaveValue('')
  await expect(show).not.toBeChecked()

  await page.goto('./unlock-pdf/')
  await choose(page, encrypted, 'Sample-protected.pdf')
  await page.getByLabel('Current PDF password').fill('incorrect')
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('That password did not open this PDF.')
  await page.getByLabel('Current PDF password').fill(password)
  const unlocked = await download(page, 'Unlock PDF')
  await unlocked.saveAs(info.outputPath('unlocked.pdf'))
  const reopened = await PDFDocument.load(await readFile((await unlocked.path())!))
  expect(reopened.getPages().map(sheet => sheet.getRotation().angle)).toEqual([0,90])
  expect(network).toEqual([])
})

test('converts local Word, Excel, PowerPoint and HTML files with their text intact', async ({ page }) => {
  test.setTimeout(150_000)
  const requests: string[] = []
  page.context().on('request', request => {
    if (/^https?:/.test(request.url()) && (!request.url().startsWith('http://127.0.0.1:4193/') || request.method() !== 'GET' || request.postData())) requests.push(request.url())
  })
  const samples = [
    ['word-to-pdf', 'docx', 'Word conversion proof'],
    ['excel-to-pdf', 'xlsx', 'Excel conversion proof'],
    ['powerpoint-to-pdf', 'pptx', 'PowerPoint conversion proof'],
    ['html-to-pdf', 'html', 'HTML conversion proof'],
  ] as const
  const converterCopy = {
    'word-to-pdf': { pick: 'Choose Word file', guide: 'Word to PDF guide', invalid: 'Choose a DOC, DOCX, ODT, or RTF document.' },
    'excel-to-pdf': { pick: 'Choose spreadsheet', guide: 'Excel to PDF guide', invalid: 'Choose an XLS, XLSX, or ODS spreadsheet.' },
    'powerpoint-to-pdf': { pick: 'Choose presentation', guide: 'PowerPoint to PDF guide', invalid: 'Choose a PPT, PPTX, or ODP presentation.' },
    'html-to-pdf': { pick: 'Choose HTML file', guide: 'HTML to PDF guide', invalid: 'Choose an HTML or HTM file.' },
  }
  for (const [route, extension, content] of samples) {
    const copy = converterCopy[route]
    await page.setViewportSize({ width: 320, height: 820 })
    await page.goto(`./${route}/`)
    const input = page.getByLabel('Choose a document file')
    const guide = page.locator('details.tool-guide')
    await expect(page.getByRole('button', { name: copy.pick })).toBeEnabled()
    await guide.getByText(copy.guide, { exact: true }).press('Enter')
    await expect(guide.getByRole('listitem')).toHaveCount(3)
    await input.setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('Unsupported extension') })
    await expect(page.getByRole('alert')).toHaveText(copy.invalid)
    await input.setInputFiles(`tests/fixtures/office/sample.${extension}`)
    await expect(guide).toHaveAttribute('open', '')
    await guide.getByText(copy.guide, { exact: true }).click()
    await expect(page.getByRole('region', { name: 'Source file' })).toContainText(extension.toUpperCase())
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    const pending = page.waitForEvent('download', { timeout: 55_000 })
    await page.getByRole('button', { name: 'Convert to PDF', exact: true }).click()
    const file = await pending
    const pdf = await readFile((await file.path())!)
    expect(file.suggestedFilename()).toBe('sample.pdf')
    expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(0)
    const result = page.getByRole('region', { name: 'Your PDF is ready' })
    await expect(result.getByText(/sample\.pdf/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Change file' })).toBeEnabled()
    const again = await download(page, 'Download again')
    expect(await readFile((await again.path())!)).toEqual(pdf)
    await page.goto('./pdf-to-text/')
    await choose(page, pdf)
    const text = await download(page, 'Extract text')
    expect(await readFile((await text.path())!, 'utf8')).toContain(content)
  }
  expect(requests).toEqual([])
})

test('explains the Office converters’ browser requirements before file selection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 })
  await page.addInitScript(() => Object.defineProperty(WebAssembly, 'promising', { value: undefined }))
  for (const [route, button, guide] of [
    ['word-to-pdf', 'Choose Word file', 'Word to PDF guide'],
    ['excel-to-pdf', 'Choose spreadsheet', 'Excel to PDF guide'],
    ['powerpoint-to-pdf', 'Choose presentation', 'PowerPoint to PDF guide'],
    ['html-to-pdf', 'Choose HTML file', 'HTML to PDF guide'],
  ]) {
    await page.goto(`./${route}/`)
    await expect(page.getByRole('heading', { name: 'Use a compatible browser' })).toBeVisible()
    await expect(page.getByRole('button', { name: button, exact: true })).toHaveCount(0)
    await page.getByText(guide, { exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Why is the file picker unavailable?', exact: true })).toBeVisible()
  }
})
