const inbox = 'ss7sauravsingh@gmail.com'
const website = 'https://pdfninjaa.com/'

function doGet() {
  return reportResult_('Report a problem', 'Open the PDF Ninjaa report form to send your message.', true)
}

function doPost(event) {
  const fields = event && event.parameter || {}
  const message = typeof fields.message === 'string' ? fields.message.trim() : ''
  const email = typeof fields.email === 'string' ? fields.email.trim() : ''
  if (fields.companyWebsite) return reportResult_('Report unavailable', 'Open the report form to try again.', true)
  if (message.length < 10 || message.length > 2500 || email.length > 254 ||
    (email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))) {
    return reportResult_('Check your report', 'Enter a message between 10 and 2,500 characters and check the reply email if you added one.', true)
  }

  try {
    if (!reserveDelivery_()) return reportResult_('Please try again shortly', 'The report form has reached its temporary sending limit.', true)
    MailApp.sendEmail({
      to: inbox,
      subject: 'PDF Ninjaa problem report',
      body: message,
      name: 'PDF Ninjaa',
      ...(email ? { replyTo: email } : {}),
    })
    return reportResult_('Report sent', 'Thanks for helping improve PDF Ninjaa.', false)
  } catch (error) {
    return reportResult_('Report could not be sent', 'Try the report form again or use the email link on that page.', true)
  }
}

function reserveDelivery_() {
  // Only short-lived numeric delivery counters are cached. Reports go straight to email.
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(1500)) return false
  try {
    const cache = CacheService.getScriptCache()
    const now = Date.now()
    const minute = `reports-minute-${Math.floor(now / 60000)}`
    const hour = `reports-hour-${Math.floor(now / 3600000)}`
    const recent = Number(cache.get(minute) || 0)
    const hourly = Number(cache.get(hour) || 0)
    if (recent >= 4 || hourly >= 30) return false
    cache.put(minute, String(recent + 1), 60)
    cache.put(hour, String(hourly + 1), 3600)
    return true
  } finally {
    lock.releaseLock()
  }
}

function reportResult_(title, message, retry) {
  const link = retry ? `${website}report-problem/` : website
  const label = retry ? 'Open the report form' : 'Back to PDF Ninjaa'
  return HtmlService.createHtmlOutput(`<!doctype html><html lang="en"><head><base target="_top"><meta name="robots" content="noindex"></head><body style="margin:0;background:#fffefa;color:#1b2421;font:16px system-ui,sans-serif"><main style="max-width:38rem;margin:4rem auto;padding:0 1rem"><h1>${title}</h1><p>${message}</p><p><a style="color:#17654f" href="${link}">${label}</a></p></main></body></html>`)
    .setTitle(`${title} | PDF Ninjaa`)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
}
