import { expect, test, type Locator } from '@playwright/test'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { readFile } from 'node:fs/promises'

async function pdf(count: number) {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  for (let index = 1; index <= count; index++) {
    const sheet = doc.addPage([350 + index * 10, 560])
    sheet.drawText(`Original page ${index}`, { font, x: 30, y: 480 })
  }
  return { name: 'Agenda.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('reorders pages with the mouse, keyboard, and positions across preview groups', async ({ page }, info) => {
  await page.goto('./edit-pdf/?tool=reorder')
  await expect(page).toHaveURL(/\/reorder-pdf-pages\/$/)
  await expect(page.getByRole('heading', { name: 'Reorder Pages', exact: true })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'PDF editing tools' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeEnabled()
  const guide = page.locator('details.tool-guide')
  const summary = guide.getByText('Reordering pages guide', { exact: true })
  await summary.press('Enter')
  await expect(guide.getByRole('listitem')).toHaveCount(3)
  const file = page.getByLabel('Choose a PDF to reorder')
  await file.setInputFiles(await pdf(15))
  const list = page.getByRole('list', { name: 'Current page order' })
  const handle = (original: number) => list.getByRole('button', { name: new RegExp(`^Move original page ${original},`) })
  const exportButton = page.getByRole('button', { name: 'Download PDF', exact: true })
  await expect(guide).toHaveAttribute('open', '')
  await summary.click()
  await expect(exportButton).toBeDisabled()
  await handle(1).scrollIntoViewIfNeeded()
  const start = await center(handle(1))
  const end = await center(list.getByRole('listitem').nth(2))
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 12 })
  await expect(list.getByRole('listitem').nth(2)).toHaveClass(/is-target/)
  await page.mouse.up()
  await expect(handle(1)).toHaveAccessibleName('Move original page 1, currently position 3')
  await handle(1).press('ArrowLeft')
  await expect(handle(1)).toHaveAccessibleName('Move original page 1, currently position 2')
  await expect(handle(1)).toBeFocused()
  await page.getByLabel('Current position', { exact: true }).fill('15')
  await page.getByLabel('New position', { exact: true }).fill('1')
  await page.getByRole('button', { name: 'Move page', exact: true }).click()
  await expect(handle(15)).toHaveAccessibleName('Move original page 15, currently position 1')
  await page.getByRole('button', { name: 'Preview position 1, original page 15' }).click()
  const reader = page.getByRole('dialog', { name: 'Page preview' })
  await expect(reader.getByRole('img', { name: 'Rendered page 1', exact: true })).toHaveAttribute('data-ready', 'true')
  await reader.getByRole('button', { name: 'Close preview', exact: true }).click()
  await page.screenshot({ path: info.outputPath('reorder-desktop.png') })
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  expect(download.suggestedFilename()).toBe('Agenda-reordered.pdf')
  const output = await PDFDocument.load(await readFile((await download.path())!))
  expect(output.getPages().map(sheet => sheet.getWidth())).toEqual([500, 370, 360, ...Array.from({ length: 12 }, (_, index) => 380 + index * 10)])
  await page.getByRole('button', { name: 'Reset order', exact: true }).click()
  await expect(handle(1)).toHaveAccessibleName('Move original page 1, currently position 1')
  await expect(exportButton).toBeDisabled()
})

test('drags pages using touch without uploading the PDF', async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 820 }, isMobile: true, hasTouch: true, acceptDownloads: true })
  try {
    const page = await context.newPage()
    const outbound: string[] = []
    page.on('request', request => {
      if (/^https?:/.test(request.url()) && (new URL(request.url()).origin !== new URL(baseURL!).origin || request.method() !== 'GET')) outbound.push(request.url())
    })
    await page.goto('./reorder-pdf-pages/')
    await page.getByLabel('Choose a PDF to reorder').setInputFiles(await pdf(3))
    const list = page.getByRole('list', { name: 'Current page order' })
    const grip = list.getByRole('button', { name: 'Move original page 1, currently position 1', exact: true })
    await grip.scrollIntoViewIfNeeded()
    await expect(grip).toHaveCSS('touch-action', 'none')
    await expect(grip).toHaveCSS('width', '44px')
    const start = await center(grip)
    const target = list.getByRole('listitem').nth(1)
    const end = await center(target)
    const touch = await context.newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
    for (let step = 1; step <= 8; step++) {
      const x = start.x + (end.x - start.x) * step / 8
      const y = start.y + (end.y - start.y) * step / 8
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
    }
    await expect(target).toHaveClass(/is-target/)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(list.getByRole('listitem').nth(1)).toContainText('Original page 1')
    await expect(page.getByLabel('New position', { exact: true })).not.toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    const exportButton = page.getByRole('button', { name: 'Download PDF', exact: true })
    await expect(exportButton).toBeInViewport()
    await page.screenshot({ path: info.outputPath('reorder-mobile.png'), fullPage: true })
    const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
    const output = await PDFDocument.load(await readFile((await download.path())!))
    expect(output.getPages().map(sheet => sheet.getWidth())).toEqual([370, 360, 380])
    expect(outbound).toEqual([])
  } finally {
    await context.close()
  }
})
