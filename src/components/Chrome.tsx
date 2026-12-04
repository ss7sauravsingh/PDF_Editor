import { ArrowDownToLine, ArrowUpRight, CalendarDays, ChevronRight, CircleHelp, Crosshair, Eraser, FileCheck2, FilePlus2, FileText, FolderOpen, Hand, Highlighter, ImagePlus, LockKeyhole, Minus, MousePointer2, Pencil, PenLine, Redo2, Replace, ScanLine, Settings, ShieldCheck, Signature, Square, Stamp, Type, Undo2, Upload, X, type LucideIcon } from 'lucide-react'
import type { Tool } from '../core/model'

export const toolGroups: { tool: Tool; label: string; short: string; icon: LucideIcon; key?: string }[][] = [
  [{ tool: 'select', label: 'Select', short: 'Select', icon: MousePointer2, key: 'V' }, { tool: 'hand', label: 'Hand / Pan', short: 'Hand', icon: Hand }],
  [{ tool: 'text', label: 'Add Text', short: 'Text', icon: Type, key: 'T' }, { tool: 'replace', label: 'Replace Text', short: 'Replace', icon: Replace }, { tool: 'date', label: 'Add Date', short: 'Date', icon: CalendarDays }],
  [{ tool: 'signature', label: 'Add Signature', short: 'Signature', icon: Signature, key: 'S' }, { tool: 'stamp', label: 'Add Stamp', short: 'Stamp', icon: Stamp }, { tool: 'image', label: 'Add Image', short: 'Image', icon: ImagePlus }],
  [{ tool: 'whiteout', label: 'Whiteout', short: 'Whiteout', icon: Eraser, key: 'W' }, { tool: 'redact', label: 'Permanent Redaction', short: 'Redact', icon: ScanLine }, { tool: 'highlight', label: 'Highlight', short: 'Highlight', icon: Highlighter, key: 'H' }],
  [{ tool: 'draw', label: 'Draw', short: 'Draw', icon: Pencil }, { tool: 'rectangle', label: 'Rectangle', short: 'Rectangle', icon: Square }, { tool: 'line', label: 'Line', short: 'Line', icon: Minus }, { tool: 'check', label: 'Checkmark', short: 'Check', icon: FileCheck2 }, { tool: 'cross', label: 'Cross Mark', short: 'Cross', icon: X }],
]

export function IconButton({ icon: Icon, label, click, disabled, className = '' }: { icon: LucideIcon; label: string; click: () => void; disabled?: boolean; className?: string }) {
  return <button type="button" className={`icon ${className}`} aria-label={label} title={label} onClick={click} disabled={disabled}><Icon size={17} strokeWidth={1.85} /></button>
}

export function Header({ name, dirty, canUndo, canRedo, open, undo, redo, settings, download, close }: { name: string; dirty: boolean; canUndo: boolean; canRedo: boolean; open: () => void; undo: () => void; redo: () => void; settings: () => void; download: () => void; close: () => void }) {
  return <header className="topbar">
    <div className="brand"><span className="brand-icon"><FileText size={22} strokeWidth={1.9} /></span><span>MoU<span className="brand-gap">Studio</span></span></div>
    <span className="top-divider" />
    <button type="button" className="header-open" onClick={open}><FolderOpen size={16} /> Open PDF</button>
    <div className="doc-title" title={name || 'No document open'}>{name && <><FileText size={15} /><span>{name}</span>{dirty && <i title="Unsaved changes" aria-label="Unsaved changes" />}</>}</div>
    <div className="header-actions"><IconButton icon={Undo2} label="Undo" click={undo} disabled={!canUndo} /><IconButton icon={Redo2} label="Redo" click={redo} disabled={!canRedo} /><span className="top-divider" /><IconButton icon={Settings} label="Settings" click={settings} />{name && <IconButton icon={X} label="Close document" click={close} />}<button className="primary header-download" onClick={download} disabled={!name}><ArrowDownToLine size={16} /> <span>Download PDF</span></button></div>
  </header>
}

export function Toolbar({ active, choose, select }: { active: Tool; choose: (tool: Tool) => void; select: (panel: 'quick' | 'audit') => void }) {
  return <nav className="toolbar" aria-label="PDF editing tools"><div className="toolbar-scroll">{toolGroups.map((group, n) => <div className="tool-group" key={n}>{group.map(({ tool, short, label, icon: Icon, key }) => <button key={tool} className={`tool-button ${active === tool ? 'active' : ''}`} title={key ? `${label} (${key})` : label} aria-label={label} aria-pressed={active === tool} onClick={() => choose(tool)}><Icon size={19} strokeWidth={1.75} /><span>{short}</span></button>)}</div>)}</div><div className="toolbar-extras"><button className="tool-side" onClick={() => select('quick')}><Crosshair size={16} /> Quick Fill</button><button className="tool-side" onClick={() => select('audit')}><ShieldCheck size={17} /> Audit</button></div></nav>
}

export function Welcome({ open, project, sample, library }: { open: () => void; project: () => void; sample: () => void; library: (name: 'signature' | 'stamp' | 'preset') => void }) {
  return <div className="welcome">
    <span className="welcome-eyebrow"><LockKeyhole size={13} /> PRIVATE BY DESIGN</span>
    <h1>MoU Studio</h1>
    <p className="welcome-intro">Private. Fast. Professional PDF editing.</p>
    <section className="upload-zone" aria-label="Drop a PDF to open">
      <div className="upload-art" aria-hidden="true"><span className="art-dots" /><span className="art-file"><FileText size={34} strokeWidth={1.5} /></span><span className="art-upload"><Upload size={16} strokeWidth={2.2} /></span></div>
      <h2>Drop a PDF here</h2><p>or choose a file from your device to get started</p>
      <button className="primary welcome-open" onClick={open}><FolderOpen size={17} /> Open PDF</button>
      <button className="text-button project-open" onClick={project}><FilePlus2 size={15} /> Open saved project</button>
    </section>
    <div className="library-grid">
      <button onClick={() => library('signature')}><span className="library-icon blue"><Signature size={20} /></span><span><strong>Signatures</strong><small>Manage authorized signatures</small></span><ChevronRight size={15} className="library-arrow" /></button>
      <button onClick={() => library('stamp')}><span className="library-icon green"><Stamp size={19} /></span><span><strong>Stamps</strong><small>Manage company stamps</small></span><ChevronRight size={15} className="library-arrow" /></button>
      <button onClick={() => library('preset')}><span className="library-icon purple"><PenLine size={19} /></span><span><strong>Signing Presets</strong><small>Reuse signing blocks</small></span><ChevronRight size={15} className="library-arrow" /></button>
    </div>
    <div className="welcome-foot"><span><ShieldCheck size={15} /> Your documents are processed locally on your device and are never uploaded to a server.</span><button className="text-button" onClick={sample}>Try a sample PDF <ArrowUpRight size={14} /></button></div>
  </div>
}

export function EmptyProperties({ help }: { help: () => void }) {
  return <><div className="empty-props"><span className="empty-props-icon"><MousePointer2 size={21} strokeWidth={1.7} /></span><strong>No selection</strong><p>Select an element on the page to see and edit its properties.</p></div><button className="sidebar-help" onClick={help}><CircleHelp size={17} /> Keyboard shortcuts <span>?</span></button></>
}
