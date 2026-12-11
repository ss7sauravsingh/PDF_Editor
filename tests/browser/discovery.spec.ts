import { expect, test } from '@playwright/test'

test('the sitemap lists the canonical public pages and the directory links work without JavaScript', async ({ browser, baseURL, request }) => {
  const sitemap = await request.get('./sitemap.xml')
  expect(sitemap.ok()).toBeTruthy()
  const urls = [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url)
  expect(urls.length).toBeGreaterThan(10)
  expect(new Set(urls).size).toBe(urls.length)
  expect(urls).toContain('https://pdfninjaa.com/remove-pdf-pages/')
  expect(urls).toContain('https://pdfninjaa.com/reorder-pdf-pages/')
  expect(urls).not.toContain('https://pdfninjaa.com/sign-pdf/')
  expect(await (await request.get('./robots.txt')).text()).toContain('Sitemap: https://pdfninjaa.com/sitemap.xml')
  const redirect = await request.get('./sign-pdf/')
  expect(redirect.ok()).toBeTruthy()
  expect(await redirect.text()).toContain('<link rel="canonical" href="https://pdfninjaa.com/edit-pdf/"')
  for (const url of urls) {
    const path = new URL(url).pathname
    expect(url).toBe(`https://pdfninjaa.com${path}`)
    expect(path.endsWith('/')).toBeTruthy()
    const response = await request.get(`.${path}`)
    expect(response.ok()).toBeTruthy()
    const html = await response.text()
    expect(html).toContain(`<link rel="canonical" href="${url}"`)
    expect(html).toContain(`<meta property="og:url" content="${url}"`)
    expect(html).toContain('<h1>')
  }

  const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await page.goto('./')
    await expect(page.locator('meta[name="google-site-verification"]')).toHaveAttribute('content', /.+/)
    const footer = page.getByRole('navigation', { name: 'Footer navigation' })
    await expect(footer.getByRole('link', { name: 'Report a problem', exact: true })).toHaveAttribute('href', './report-problem/')
    await expect(page.getByRole('link', { name: 'Merge PDF', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Compress PDF', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Remove Pages', exact: true }).click()
    await page.getByText('Removing pages guide', { exact: true }).click()
    await expect(page.getByRole('heading', { name: 'How to remove pages from a PDF', exact: true })).toBeVisible()
    await page.goto('./')
    await page.getByRole('link', { name: 'Reorder Pages', exact: true }).click()
    await page.getByText('Reordering pages guide', { exact: true }).click()
    await expect(page.getByRole('heading', { name: 'How to reorder pages in a PDF', exact: true })).toBeVisible()
    await page.goto('./')
    await page.getByRole('link', { name: 'Free Online PDF Editor', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Free Online PDF Editor', exact: true })).toBeVisible()
    await page.getByText('Editing and signing guide', { exact: true }).click()
    await expect(page.getByRole('heading', { name: 'How to sign a PDF online', exact: true })).toBeVisible()
    await page.goto('./merge-pdf/')
    const mergeGuide = page.locator('details.tool-guide')
    await expect(mergeGuide).not.toHaveAttribute('open', '')
    await mergeGuide.getByText('PDF merging guide', { exact: true }).click()
    await expect(mergeGuide.getByRole('heading', { name: 'How to merge PDF files online', exact: true })).toBeVisible()
    await expect(mergeGuide.getByRole('heading', { name: 'Are my files uploaded when I merge them?', exact: true })).toBeVisible()
    await mergeGuide.getByRole('link', { name: 'Compress PDF', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'How to reduce PDF file size online', exact: true })).toBeVisible()
    await page.goto('./split-pdf/')
    const splitGuide = page.locator('details.tool-guide')
    await expect(splitGuide).not.toHaveAttribute('open', '')
    await splitGuide.getByText('PDF splitting guide', { exact: true }).click()
    await expect(splitGuide.getByRole('heading', { name: 'How to split a PDF or extract pages', exact: true })).toBeVisible()
    await expect(splitGuide.getByRole('heading', { name: 'Is my PDF uploaded?', exact: true })).toBeVisible()
    await page.goto('./sign-pdf/', { waitUntil: 'commit' })
    await expect(page).toHaveURL(/\/edit-pdf\/$/)
    await expect(page.getByRole('heading', { name: 'Free Online PDF Editor', exact: true })).toBeVisible()
    await expect(footer.getByRole('link', { name: 'Privacy choices', exact: true })).toBeVisible()
  } finally {
    await context.close()
  }
})

test('homepage analytics is opt-in and never loads in the PDF editor', async ({ page, context }) => {
  const requests: string[] = []
  await context.route('https://www.googletagmanager.com/**', route => {
    requests.push(route.request().url())
    return route.fulfill({ contentType: 'application/javascript', body: '' })
  })

  await page.goto('./')
  const consent = page.getByRole('region', { name: 'Optional analytics' })
  await expect(consent).toBeVisible()
  await expect(page.locator('script[src*="googletagmanager.com"]')).toHaveCount(0)
  await consent.getByRole('button', { name: 'Decline analytics' }).click()
  await page.reload()
  await expect(consent).toHaveCount(0)
  expect(requests).toHaveLength(0)

  await page.getByRole('link', { name: 'Privacy choices' }).click()
  await expect(page.getByRole('status')).toHaveText('Analytics is off in this browser.')
  await page.getByRole('button', { name: 'Allow analytics' }).click()
  await expect(page.getByRole('status')).toHaveText('Analytics is on in this browser.')
  expect(requests).toHaveLength(0)

  const homepage = await context.newPage()
  await homepage.goto('./?example=private-filename.pdf#password-example')
  await expect.poll(() => requests.length).toBe(1)
  expect(new URL(homepage.url()).search).toBe('')
  expect(requests[0]).toContain('G-5K0LKQKSVX')
  const editorLink = homepage.getByRole('link', { name: 'Edit PDF', exact: true })
  await editorLink.evaluate(link => {
    link.addEventListener('click', event => event.preventDefault())
  })
  await editorLink.click()
  const commands = await homepage.evaluate(() => {
    const globals = window as Window & { dataLayer?: IArguments[] }
    return globals.dataLayer?.map(command => Array.from(command))
  })
  expect(commands).toEqual(expect.arrayContaining([
    ['set', expect.objectContaining({ page_location: 'https://pdfninjaa.com/', page_referrer: '' })],
    ['event', 'tool_open', expect.objectContaining({ tool_name: 'Edit PDF' })],
  ]))
  expect(commands?.filter(([command]) => command === 'config')).toHaveLength(1)
  expect(commands?.some(([command, name]) => command === 'event' && name === 'page_view')).toBe(false)

  const editor = await context.newPage()
  await editor.goto('./edit-pdf/?example=private-filename.pdf#password-example')
  await expect(editor.locator('script[src*="googletagmanager.com"]')).toHaveCount(0)
  expect(requests).toHaveLength(1)

  await context.addCookies([{ name: '_ga', value: 'test', domain: new URL(homepage.url()).hostname, path: '/' }])
  await page.getByRole('button', { name: 'Decline analytics' }).click()
  await expect.poll(() => homepage.evaluate(() => Reflect.get(window, 'ga-disable-G-5K0LKQKSVX'))).toBe(true)
  expect((await context.cookies()).some(cookie => cookie.name === '_ga')).toBeFalsy()
  await homepage.reload()
  await expect(homepage.locator('script[src*="googletagmanager.com"]')).toHaveCount(0)
})
