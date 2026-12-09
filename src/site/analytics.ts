import './analytics.css'

const consentKey = 'pdfninjaa-analytics-consent'
const measurementId = 'G-5K0LKQKSVX'
const optOutKey = `ga-disable-${measurementId}` as const
const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!
const home = new URL(canonical.href).pathname === '/'
type Choice = 'allowed' | 'declined'
const google = window as Window & { dataLayer?: IArguments[]; [optOutKey]?: boolean }
const pageDetails = { page_location: canonical.href, page_title: 'PDF Ninjaa', page_referrer: '' }

function readStorage(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}

let choice = readStorage(consentKey)
let initialized = false

function gtag(..._parameters: unknown[]) {
  google.dataLayer?.push(arguments)
}

function startMeasurement() {
  if (google[optOutKey] === false) return
  if (document.referrer) {
    const referringPage = new URL(document.referrer)
    if (referringPage.search || referringPage.hash ||
      (referringPage.origin !== location.origin && referringPage.pathname !== '/')) return
  }
  // The homepage does not use query parameters. Remove them before the tag can read the URL.
  if (location.search) history.replaceState(history.state, '', location.pathname + location.hash)
  google[optOutKey] = false
  if (!initialized) {
    initialized = true
    google.dataLayer = []
    gtag('consent', 'default', {
      analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
    })
    gtag('consent', 'update', { analytics_storage: 'granted' })
    gtag('js', new Date())
    gtag('set', pageDetails)
    gtag('config', measurementId, {
      send_page_view: false, ignore_referrer: true, cookie_domain: 'none', cookie_expires: 90 * 24 * 60 * 60,
      allow_google_signals: false, allow_ad_personalization_signals: false,
    })

    const script = document.createElement('script')
    script.async = true
    script.referrerPolicy = 'no-referrer'
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`
    document.head.append(script)
  } else gtag('consent', 'update', { analytics_storage: 'granted' })
  gtag('event', 'page_view', pageDetails)
}

function applyChoice() {
  document.querySelector<HTMLElement>('[data-analytics-banner]')?.remove()
  const status = document.querySelector<HTMLElement>('[data-analytics-status]')
  if (status) status.textContent = choice === 'allowed' ? 'Analytics is on in this browser.' : 'Analytics is off in this browser.'
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-analytics-choice]')) {
    button.disabled = button.dataset.analyticsChoice === choice
  }
  if (home) {
    if (choice === 'allowed') startMeasurement()
    else google[optOutKey] = true
  }
  if (choice === 'declined') {
    for (const name of ['_ga', `_ga_${measurementId.slice(2)}`]) {
      document.cookie = `${name}=; path=/; Max-Age=0; SameSite=Lax`
    }
  }
}

document.addEventListener('click', event => {
  const target = event.target as HTMLElement | null
  const button = target?.closest<HTMLButtonElement>('button[data-analytics-choice]')
  const next = button?.dataset.analyticsChoice as Choice | undefined
  if (next !== 'allowed' && next !== 'declined') {
    const tool = target?.closest<HTMLAnchorElement>('a[data-analytics-tool]')?.dataset.analyticsTool
    if (tool && home && choice === 'allowed') gtag('event', 'tool_open', { ...pageDetails, tool_name: tool })
    return
  }
  choice = next
  try { localStorage.setItem(consentKey, choice) } catch { /* The current page can still honor the choice. */ }
  applyChoice()
})

window.addEventListener('storage', event => {
  if (event.key !== consentKey && event.key !== null) return
  choice = readStorage(consentKey)
  applyChoice()
})

applyChoice()
if (home && !choice) {
  const banner = document.createElement('section')
  banner.className = 'analytics-banner'
  banner.dataset.analyticsBanner = ''
  banner.setAttribute('aria-labelledby', 'analytics-heading')
  banner.innerHTML = `<h2 id="analytics-heading">Optional analytics</h2>
    <p>Help improve PDF Ninjaa by sharing homepage visits and tool choices with Google Analytics. Your files stay on your device. <a href="./privacy/">Privacy details</a></p>
    <div class="privacy-actions">
      <button type="button" data-analytics-choice="declined">Decline analytics</button>
      <button type="button" data-analytics-choice="allowed">Allow analytics</button>
    </div>`
  document.body.append(banner)
}
