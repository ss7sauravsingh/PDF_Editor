import { ArrowRight, MessageSquare } from 'lucide-react'
import type { ReactNode } from 'react'

type SitePage = 'home' | 'about' | 'tool' | 'privacy' | 'report'
const homePath = (page: SitePage) => page === 'home' ? './' : '../'

export function SiteHeader({ page }: { page: SitePage }) {
  const home = homePath(page)
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="site-header">
        <div className="site-container header-inner">
          <a href={home} className="wordmark" aria-label="PDF Ninjaa home">
            <img className="brand-mark" src={`${home}favicon.svg?v=4`} alt="" width={34} height={34} />
            PDF Ninjaa
          </a>
          <nav aria-label="Main navigation">
            <a className="header-tools" href={page === 'home' ? '#pdf-tools' : `${home}#pdf-tools`} aria-label="All tools">Tools</a>
            <a href={`${home}about/`} aria-current={page === 'about' ? 'page' : undefined}>About</a>
            <a href={`${home}edit-pdf/`} className="header-editor" aria-label="Open editor" data-analytics-tool={page === 'home' ? 'Edit PDF' : undefined}><span className="header-editor-label">Open editor</span><span className="header-editor-short">Editor</span><ArrowRight size={16} aria-hidden="true" /></a>
          </nav>
        </div>
      </header>
    </>
  )
}

export function SiteFooter({ page, compact = false, action }: { page: SitePage; compact?: boolean; action?: ReactNode }) {
  const home = homePath(page)
  return (
    <footer className={`site-footer${compact ? ' site-footer-compact' : ''}`}>
      <div className="footer-inner">
        <div className="footer-brand">
          {!compact && <a href={home} className="footer-wordmark">
            <img src={`${home}favicon.svg?v=4`} alt="" width={30} height={30} loading="lazy" />
            PDF Ninjaa
          </a>}
          <small>Designed by <a href={`${home}about/#about-saurav`}>Saurav Singh</a></small>
          {page === 'home' && (
            <a
              className="footer-product-hunt"
              href="https://www.producthunt.com/products/pdf-ninjaa?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-pdf-ninjaa"
              target="_blank"
              rel="noopener noreferrer"
            >
              <img
                alt="PDF Ninjaa - Free Online PDF Tools Without Uploads | Product Hunt"
                width={250}
                height={54}
                loading="lazy"
                referrerPolicy="no-referrer"
                src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1361435&theme=dark&t=1797266709672"
              />
            </a>
          )}
        </div>
        <nav className="footer-nav" aria-label="Footer navigation">
          <ul className="footer-links">
            <li><a href={page === 'home' ? '#pdf-tools' : `${home}#pdf-tools`}>{compact ? 'All tools' : 'All PDF tools'}</a></li>
            {!compact && <li className="footer-about"><a href={`${home}about/`} aria-label="About PDF Ninjaa" aria-current={page === 'about' ? 'page' : undefined}>
              <span className="footer-about-full">About PDF Ninjaa</span><span className="footer-about-short">About</span>
            </a></li>}
            <li className="footer-privacy"><a href={page === 'privacy' ? '#analytics' : `${home}privacy/#analytics`}>Privacy choices</a></li>
            <li className="footer-report-item"><a href={`${home}report-problem/`} className="footer-report" aria-current={page === 'report' ? 'page' : undefined}>
              {!compact && <MessageSquare className="footer-report-icon" size={16} aria-hidden="true" />} Report a problem
            </a></li>
            {action && <li>{action}</li>}
          </ul>
        </nav>
      </div>
    </footer>
  )
}
