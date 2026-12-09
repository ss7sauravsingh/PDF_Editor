import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown, ArrowRight, ArrowUpDown, Check, FileCode2, FileImage, FilePenLine,
  Files, FileText, FileType2, Heart, ImagePlus, LockKeyhole, LockKeyholeOpen,
  Minimize2, Presentation, Scissors, ShieldCheck, Sheet, Trash2,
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
}

const tools: Tool[] = [
  { title: 'Edit PDF', description: 'Add text, signatures, images, and annotations.', category: 'Edit & Sign', icon: FilePenLine, launch: 'editor' },
  { title: 'Merge PDF', description: 'Combine multiple PDFs into one file.', category: 'Organize', icon: Files, launch: 'merge' },
  { title: 'Split & Extract Pages', description: 'Save selected pages or split them into separate PDFs.', category: 'Organize', icon: Scissors, launch: 'extract' },
  { title: 'Remove Pages', description: 'Delete unwanted pages and save a shorter PDF.', category: 'Organize', icon: Trash2, launch: 'remove' },
  { title: 'Reorder Pages', description: 'Arrange pages in the order you need.', category: 'Organize', icon: ArrowUpDown, launch: 'reorder' },
  { title: 'JPG to PDF', description: 'Turn JPG, PNG, or WebP images into one PDF.', category: 'Convert to PDF', icon: ImagePlus, launch: 'photos' },
  { ...utilities['compress-pdf'], category: 'Optimize', icon: Minimize2, utility: 'compress-pdf' },
  { title: 'Word to PDF', description: 'Save a Word document as a PDF.', category: 'Convert to PDF', icon: FileType2 },
  { title: 'Excel to PDF', description: 'Save a spreadsheet as a PDF.', category: 'Convert to PDF', icon: Sheet },
  { title: 'PowerPoint to PDF', description: 'Save a slide deck as a PDF.', category: 'Convert to PDF', icon: Presentation },
  { title: 'HTML to PDF', description: 'Save a local HTML document as a PDF.', category: 'Convert to PDF', icon: FileCode2 },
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
    <h3>{tool.title}</h3>
    <p>{tool.description}</p>
  </>
  return (
    <li>
      {href
        ? <a className="tool-card tool-card-link" href={href} aria-label={tool.title}>{contents}</a>
        : <article className="tool-card tool-card-planned">{contents}</article>}
    </li>
  )
}

function Home() {
  const [category, setCategory] = useState<Category>('All tools')
  const visibleTools = category === 'All tools' ? tools : tools.filter(tool => tool.category === category)

  return (
    <>
      <SiteHeader page="home" />
      <main id="main" className="site-container">
        <section className="privacy-hero" aria-labelledby="privacy-heading">
          <p className="hero-label"><ShieldCheck size={17} aria-hidden="true" /> Private by design</p>
          <h1 id="privacy-heading">Your PDFs stay <span>on your device.</span></h1>
          <p className="hero-description">Edit, sign, merge, and split PDFs right in your browser. Your files are never uploaded.</p>
          <div className="hero-actions">
            <a href={editorUrl('editor')} className="hero-button">Open PDF editor <ArrowRight size={16} aria-hidden="true" /></a>
            <a href="#pdf-tools" className="hero-browse">Browse tools <ArrowDown size={16} aria-hidden="true" /></a>
          </div>
          <ul className="hero-benefits" aria-label="Benefits">
            <li><Check size={15} aria-hidden="true" /> Free with no daily limits</li>
            <li><Check size={15} aria-hidden="true" /> PDF tools in one place</li>
          </ul>
        </section>

        <section className="tools-section" id="pdf-tools" aria-labelledby="tools-heading">
          <h2 id="tools-heading">PDF tools</h2>
          <div className="category-list" role="group" aria-label="Filter PDF tools">
            {categories.map(option => (
              <button type="button" key={option} aria-pressed={category === option} onClick={() => setCategory(option)}>{option}</button>
            ))}
          </div>
          <ul className="tools-grid">
            {visibleTools.map(tool => <ToolCard key={tool.title} tool={tool} />)}
          </ul>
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
