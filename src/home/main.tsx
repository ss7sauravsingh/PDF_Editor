import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown, ArrowRight, ArrowUpDown, Check, FileCode2, FileImage, FilePenLine,
  Files, FileText, FileType2, Heart, ImagePlus, LockKeyhole, LockKeyholeOpen,
  Minimize2, Presentation, Scissors, Search, ShieldCheck, Sheet, Signature, Trash2, X,
  type LucideIcon,
} from 'lucide-react'
import '@fontsource-variable/inter'
import { editorUrl, type EditorLaunch } from '../editorLaunch'
import { utilities, type Utility } from '../utilities/catalog'
import { SiteFooter, SiteHeader } from '../site/Chrome'
import '../theme.css'
import '../site/styles.css'
import './styles.css'

const categories = ['All tools', 'Edit & Sign', 'Organize', 'Optimize', 'Convert to PDF', 'Convert from PDF', 'Security'] as const
type Category = typeof categories[number]
type Tool = {
  title: string
  description: string
  category: Exclude<Category, 'All tools'>
  icon: LucideIcon
  launch?: EditorLaunch | 'editor'
  utility?: Utility
  keywords?: string
}

const tools: Tool[] = [
  { title: 'Edit PDF', description: 'Add text, signatures, images, and annotations.', category: 'Edit & Sign', icon: FilePenLine, launch: 'editor', keywords: 'editor annotate signing' },
  { title: 'Sign PDF', description: 'Draw or add a signature and save a signed PDF.', category: 'Edit & Sign', icon: Signature, launch: 'sign', keywords: 'electronic signature esign signing' },
  { title: 'Merge PDF', description: 'Combine multiple PDFs into one file.', category: 'Organize', icon: Files, launch: 'merge' },
  { title: 'Split & Extract Pages', description: 'Save selected pages or split them into separate PDFs.', category: 'Organize', icon: Scissors, launch: 'extract' },
  { title: 'Remove Pages', description: 'Delete unwanted pages and save a shorter PDF.', category: 'Organize', icon: Trash2, launch: 'remove' },
  { title: 'Reorder Pages', description: 'Arrange pages in the order you need.', category: 'Organize', icon: ArrowUpDown, launch: 'reorder' },
  { title: 'JPG to PDF', description: 'Turn JPG, PNG, or WebP images into one PDF.', category: 'Convert to PDF', icon: ImagePlus, launch: 'photos' },
  { ...utilities['compress-pdf'], category: 'Optimize', icon: Minimize2, utility: 'compress-pdf' },
  { ...utilities['word-to-pdf'], category: 'Convert to PDF', icon: FileType2, utility: 'word-to-pdf' },
  { ...utilities['excel-to-pdf'], category: 'Convert to PDF', icon: Sheet, utility: 'excel-to-pdf' },
  { ...utilities['powerpoint-to-pdf'], category: 'Convert to PDF', icon: Presentation, utility: 'powerpoint-to-pdf' },
  { ...utilities['html-to-pdf'], category: 'Convert to PDF', icon: FileCode2, utility: 'html-to-pdf' },
  { ...utilities['pdf-to-jpg'], category: 'Convert from PDF', icon: FileImage, utility: 'pdf-to-jpg' },
  { ...utilities['pdf-to-text'], category: 'Convert from PDF', icon: FileText, utility: 'pdf-to-text' },
  { ...utilities['protect-pdf'], category: 'Security', icon: LockKeyhole, utility: 'protect-pdf' },
  { ...utilities['unlock-pdf'], category: 'Security', icon: LockKeyholeOpen, utility: 'unlock-pdf' },
]

function ToolCard({ tool }: { tool: Tool }) {
  const Icon = tool.icon
  const href = tool.utility ? `./${tool.utility}/` : tool.launch ? editorUrl(tool.launch) : undefined
  const contents = <>
    <div className="tool-card-top">
      <span className="tool-card-icon" aria-hidden="true"><Icon size={22} strokeWidth={1.8} /></span>
      {href ? <ArrowRight className="tool-arrow" size={18} aria-hidden="true" /> : <span className="tool-status">Coming soon</span>}
    </div>
    <div className="tool-card-copy">
      <h3>{tool.title}</h3>
      <p>{tool.description}</p>
    </div>
  </>
  return (
    <li>
      {href
        ? <a className="tool-card tool-card-link" href={href} aria-label={tool.title} data-analytics-tool={tool.title}>{contents}</a>
        : <article className="tool-card tool-card-planned">{contents}</article>}
    </li>
  )
}

function Home() {
  const [category, setCategory] = useState<Category>('All tools')
  const [search, setSearch] = useState('')
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const visibleTools = tools.filter(tool => {
    const formats = tool.utility ? utilities[tool.utility].accept : ''
    const label = `${tool.title} ${tool.description} ${tool.category} ${tool.keywords ?? ''} ${formats}`.toLowerCase()
    return (category === 'All tools' || tool.category === category) && words.every(word => label.includes(word))
  })

  return (
    <>
      <SiteHeader page="home" />
      <main id="main" className="site-container">
        <section className="privacy-hero" aria-labelledby="privacy-heading">
          <div className="hero-copy">
            <p className="hero-label"><ShieldCheck size={17} aria-hidden="true" /> Private by design</p>
            <h1 id="privacy-heading">Your PDFs stay <span>on your device.</span></h1>
            <p className="hero-description">Free online PDF tools to edit, sign, merge, split, and compress files. Everything runs in your browser without uploading your PDFs.</p>
            <div className="hero-actions">
              <a href={editorUrl('editor')} className="hero-button" data-analytics-tool="Edit PDF">Open PDF editor <ArrowRight size={16} aria-hidden="true" /></a>
              <a href="#pdf-tools" className="hero-browse">Browse tools <ArrowDown size={16} aria-hidden="true" /></a>
            </div>
            <ul className="hero-benefits" aria-label="Benefits">
              <li><Check size={16} aria-hidden="true" /> Free with no daily limits</li>
              <li><Check size={16} aria-hidden="true" /> PDF tools in one place</li>
            </ul>
          </div>
          <picture className="hero-preview">
            <source media="(min-width: 850px)" srcSet="./editor-preview.webp" />
            <img src="./favicon.svg?v=3" width={960} height={680} alt="PDF Ninjaa editor displaying a sample agreement" />
          </picture>
        </section>

        <section className="tools-section" id="pdf-tools" aria-labelledby="tools-heading">
          <div className="tools-heading">
            <h2 id="tools-heading">PDF tools</h2>
            <div className="tool-search" role="search">
              <Search size={19} aria-hidden="true" />
              <input type="search" aria-label="Search PDF tools" placeholder="Search PDF tools" value={search} onChange={event => setSearch(event.target.value)} />
              {search && <button type="button" aria-label="Clear tool search" onClick={() => setSearch('')}><X size={17} aria-hidden="true" /></button>}
            </div>
          </div>
          <div className="category-list" role="group" aria-label="Filter PDF tools">
            {categories.map(option => (
              <button type="button" key={option} aria-pressed={category === option} onClick={() => setCategory(option)}>{option}</button>
            ))}
          </div>
          {(words.length > 0 || category !== 'All tools') && <p className="tool-count" role="status">{visibleTools.length} {visibleTools.length === 1 ? 'tool' : 'tools'} found</p>}
          {visibleTools.length ? <ul className="tools-grid">
            {visibleTools.map(tool => <ToolCard key={tool.title} tool={tool} />)}
          </ul> : <div className="tools-empty">
            <p>Try a different search or browse all tools.</p>
            <button type="button" onClick={() => { setSearch(''); setCategory('All tools') }}>Show all tools</button>
          </div>}
        </section>

        <section className="support-panel" aria-labelledby="support-heading">
          <span className="support-icon" aria-hidden="true"><Heart size={24} strokeWidth={1.8} /></span>
          <div className="support-copy">
            <h2 id="support-heading">Help keep PDF Ninjaa free</h2>
            <p>Donations are optional.</p>
          </div>
          <div className="support-action">
            <button type="button" disabled aria-describedby="donate-status">Donate</button>
            <small id="donate-status">Link coming soon</small>
          </div>
        </section>
      </main>
      <SiteFooter page="home" />
    </>
  )
}

createRoot(document.getElementById('root')!).render(<Home />)
