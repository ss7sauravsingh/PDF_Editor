import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'

const script = readFileSync(new URL('../scripts/report-mailer.gs', import.meta.url), 'utf8')

function setup(sendEmail = vi.fn()) {
  const cache = new Map<string, string>()
  const context = {
    HtmlService: {
      createHtmlOutput(content: string) {
        return { content, setTitle() { return this }, addMetaTag() { return this } }
      },
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: vi.fn() }) },
    CacheService: { getScriptCache: () => ({ get: cache.get.bind(cache), put: cache.set.bind(cache) }) },
    MailApp: { sendEmail },
  }
  runInNewContext(script, context)
  const endpoint = context as typeof context & {
    doPost: (event: { parameter: Record<string, string> }) => { content: string }
  }
  return { sendEmail, cache, submit: (parameter: Record<string, string>) => endpoint.doPost({ parameter }).content }
}

it('emails the fixed inbox and caches only delivery counters', () => {
  const { sendEmail, cache, submit } = setup()
  const message = 'The page preview did not open.'
  expect(submit({ message, email: 'reply@example.com', to: 'other@example.com' })).toContain('Report sent')
  expect(sendEmail).toHaveBeenCalledExactlyOnceWith({
    to: 'ss7sauravsingh@gmail.com', subject: 'PDF Ninjaa problem report', body: message,
    name: 'PDF Ninjaa', replyTo: 'reply@example.com',
  })
  expect([...cache.values()]).toEqual(['1', '1'])
})

it('rejects invalid reports and responds accurately to mail failure', () => {
  const sendEmail = vi.fn(() => { throw new Error('Mail service unavailable') })
  const { submit } = setup(sendEmail)
  expect(submit({ message: 'Too short' })).toContain('Check your report')
  expect(submit({ message: 'The preview would not open.', email: 'oops\n@example.com' })).toContain('Check your report')
  expect(submit({ message: 'The preview would not open.', companyWebsite: 'spam' })).toContain('Report unavailable')
  expect(sendEmail).not.toHaveBeenCalled()
  expect(submit({ message: 'The preview would not open.' })).toContain('Report could not be sent')
  expect(sendEmail).toHaveBeenCalledOnce()
})
