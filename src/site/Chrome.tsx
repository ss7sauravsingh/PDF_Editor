import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'

type SitePage = 'home' | 'about' | 'tool' | 'privacy' | 'report'
const homePath = (page: SitePage) => page === 'home' ? './' : '../'
const footerTools = [
  { slug: 'edit-pdf', label: 'PDF editor', tool: 'Edit PDF' },
  { slug: 'merge-pdf', label: 'Merge PDFs', tool: 'Merge PDF' },
  { slug: 'split-pdf', label: 'Split PDF pages', tool: 'Split & Extract Pages' },
  { slug: 'compress-pdf', label: 'Compress a PDF', tool: 'Compress PDF' },
]

export function SiteHeader({ page }: { page: SitePage }) {
  const home = homePath(page)
  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="site-header">
        <div className="site-container header-inner">
          <a href={home} className="wordmark" aria-label="PDF Ninjaa home">
            <img className="brand-mark" src={`${home}favicon.svg?v=3`} alt="" width={34} height={34} />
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
            <img src={`${home}favicon.svg?v=3`} alt="" width={26} height={26} loading="lazy" />
            PDF Ninjaa
          </a>}
          <small>Designed by <a href={`${home}about/#about-saurav`}>Saurav Singh</a></small>
        </div>
        <nav className="footer-nav" aria-label="Footer navigation">
          {!compact && <ul className="footer-links footer-tool-links" aria-label="PDF tools">
            {footerTools.map(({ slug, label, tool }) => <li key={slug}>
              <a href={`${home}${slug}/`} data-analytics-tool={page === 'home' ? tool : undefined}>{label}</a>
            </li>)}
          </ul>}
          <ul className="footer-links">
            <li><a href={page === 'home' ? '#pdf-tools' : `${home}#pdf-tools`}>{compact ? 'All tools' : 'All PDF tools'}</a></li>
            {!compact && <li><a href={`${home}about/`} aria-current={page === 'about' ? 'page' : undefined}>About PDF Ninjaa</a></li>}
            <li><a href={page === 'privacy' ? '#analytics' : `${home}privacy/#analytics`}>Privacy choices</a></li>
            <li><a href={`${home}report-problem/`} aria-current={page === 'report' ? 'page' : undefined}>Report a problem</a></li>
            {action && <li>{action}</li>}
          </ul>
        </nav>
      </div>
    </footer>
  )
}
