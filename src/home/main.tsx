import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown, ArrowRight, ArrowUpDown, Check, FileCode2, FileImage, FilePenLine,
  Files, FileText, FileType2, Heart, ImagePlus, LockKeyhole, LockKeyholeOpen,
  Minimize2, PanelTop, Presentation, Scissors, ShieldCheck, Sheet, Trash2,
  type LucideIcon,
} from 'lucide-react'
import '@fontsource-variable/inter'
import { editorUrl, type EditorLaunch } from '../editorLaunch'
import './styles.css'

const categories = ['All tools', 'Edit & Sign', 'Organize', 'Optimize', 'Convert to PDF', 'Convert from PDF', 'Security'] as const
type Category = typeof categories[number]
type Tool = {
  title: string
  description: string
  category: Exclude<Category, 'All tools'>
  icon: LucideIcon
  launch?: EditorLaunch | 'editor'
}

const tools: Tool[] = [
  { title: 'Edit PDF', description: 'Add text, signatures, images, and annotations.', category: 'Edit & Sign', icon: FilePenLine, launch: 'editor' },
  { title: 'Merge PDF', description: 'Combine multiple PDFs into one file.', category: 'Organize', icon: Files, launch: 'merge' },
  { title: 'Split & Extract Pages', description: 'Save selected pages or split them into separate PDFs.', category: 'Organize', icon: Scissors, launch: 'extract' },
  { title: 'Remove Pages', description: 'Delete unwanted pages and save a shorter PDF.', category: 'Organize', icon: Trash2, launch: 'remove' },
  { title: 'Reorder Pages', description: 'Arrange pages in the order you need.', category: 'Organize', icon: ArrowUpDown, launch: 'reorder' },
  { title: 'JPG to PDF', description: 'Turn JPG, PNG, or WebP images into one PDF.', category: 'Convert to PDF', icon: ImagePlus, launch: 'photos' },
  { title: 'Compress PDF', description: 'Reduce PDF file size for easier sharing.', category: 'Optimize', icon: Minimize2 },
  { title: 'Word to PDF', description: 'Save a Word document as a PDF.', category: 'Convert to PDF', icon: FileType2 },
  { title: 'Excel to PDF', description: 'Save a spreadsheet as a PDF.', category: 'Convert to PDF', icon: Sheet },
  { title: 'PowerPoint to PDF', description: 'Save a slide deck as a PDF.', category: 'Convert to PDF', icon: Presentation },
  { title: 'HTML to PDF', description: 'Save a local HTML document as a PDF.', category: 'Convert to PDF', icon: FileCode2 },
  { title: 'PDF to JPG', description: 'Save PDF pages as individual JPG images.', category: 'Convert from PDF', icon: FileImage },
  { title: 'PDF to Text', description: 'Extract text from a searchable PDF.', category: 'Convert from PDF', icon: FileText },
  { title: 'Protect PDF', description: 'Add a password to open your PDF.', category: 'Security', icon: LockKeyhole },
  { title: 'Unlock PDF', description: 'Use the current password to save an unlocked copy.', category: 'Security', icon: LockKeyholeOpen },
]

function PrivacyIllustration() {
  return (
    <div className="privacy-art" aria-hidden="true">
      <div className="art-orbit" />
      <div className="art-browser">
        <div className="art-browser-bar"><i /><i /><i /></div>
        <div className="art-sheet-back" />
        <div className="art-sheet">
          <FileText size={76} strokeWidth={1.3} />
          <span>PDF</span>
        </div>
        <div className="art-lock"><LockKeyhole size={30} strokeWidth={2.2} /></div>
      </div>
    </div>
  )
}

function ToolCard({ tool }: { tool: Tool }) {
  const Icon = tool.icon
  const contents = <>
    <div className="tool-card-top">
      <span className="tool-card-icon" aria-hidden="true"><Icon size={22} strokeWidth={1.8} /></span>
      {tool.launch ? <ArrowRight className="tool-arrow" size={18} aria-hidden="true" /> : <span className="tool-status">Coming soon</span>}
    </div>
    <h3>{tool.title}</h3>
    <p>{tool.description}</p>
  </>
  return (
    <li>
      {tool.launch
        ? <a className="tool-card tool-card-link" href={editorUrl(tool.launch)} aria-label={tool.title}>{contents}</a>
        : <article className="tool-card tool-card-planned">{contents}</article>}
    </li>
  )
}

function Home() {
  const [category, setCategory] = useState<Category>('All tools')
  const visibleTools = category === 'All tools' ? tools : tools.filter(tool => tool.category === category)

  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="site-header">
        <div className="site-container header-inner">
          <a href="./" className="wordmark"><img className="brand-mark" src="./favicon.svg?v=2" alt="" width={36} height={36} /><span>PDF <span className="wordmark-accent">Ninjaa</span></span></a>
          <nav aria-label="Main navigation">
            <a href="#pdf-tools">All tools</a>
            <a href={editorUrl('editor')} className="header-editor">Open editor <ArrowRight size={16} aria-hidden="true" /></a>
          </nav>
        </div>
      </header>
      <main id="main" className="site-container">
        <section className="privacy-hero" aria-labelledby="privacy-heading">
          <div className="hero-copy">
            <p className="hero-label"><ShieldCheck size={17} aria-hidden="true" /> Browser-based PDF tools</p>
            <h1 id="privacy-heading">Your PDFs stay <span>on your device.</span></h1>
            <p className="hero-description">Edit, sign, merge, split, and convert PDFs right in your browser. Your files are never uploaded.</p>
            <a href="#pdf-tools" className="hero-button">Explore PDF tools <ArrowDown size={18} aria-hidden="true" /></a>
            <ul className="hero-benefits" aria-label="Benefits">
              <li><Check size={16} aria-hidden="true" /> Free with no daily limits</li>
              <li><Check size={16} aria-hidden="true" /> PDF tools in one place</li>
            </ul>
          </div>
          <PrivacyIllustration />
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
            <p>Optional donations will help cover the domain cost.</p>
          </div>
          <div className="support-action">
            <button type="button" disabled aria-describedby="donate-status">Donate</button>
            <small id="donate-status">Link coming soon</small>
          </div>
        </section>
      </main>
      <footer className="site-container site-footer">
        <div className="footer-brand">
          <a href="./" className="wordmark">PDF Ninjaa</a>
          <small>Designed by <strong>Saurav Singh</strong></small>
        </div>
        <span><PanelTop size={15} aria-hidden="true" /> Files processed in your browser</span>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<Home />)
