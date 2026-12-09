import { ArrowRight } from 'lucide-react'

type SitePage = 'home' | 'about' | 'tool'
const homePath = (page: SitePage) => page === 'home' ? './' : '../'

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

export function SiteFooter({ page }: { page: SitePage }) {
  const home = homePath(page)
  return (
    <footer className="site-container site-footer">
      <div className="footer-brand">
        <a href={home} className="wordmark">PDF Ninjaa</a>
        <small>Designed by <a className="footer-credit" href={`${home}about/`}>Saurav Singh</a></small>
      </div>
      <nav className="footer-nav" aria-label="Footer navigation">
        <a className="footer-tools" href={`${home}privacy/`}>Privacy choices</a>
        <a className="footer-tools" href={page === 'home' ? '#pdf-tools' : `${home}#pdf-tools`}>All PDF tools</a>
      </nav>
    </footer>
  )
}
