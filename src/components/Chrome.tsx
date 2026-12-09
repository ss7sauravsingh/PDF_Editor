import { ArrowDownToLine, CalendarDays, CircleHelp, Eraser, FileCheck2, FilePlus2, FileText, Files, FolderOpen, Hand, Highlighter, ImagePlus, Images, LockKeyhole, Minus, MousePointer2, Pencil, Redo2, Replace, Scissors, Settings, Square, Type, Undo2, Upload, X, type LucideIcon } from 'lucide-react'
import type { Tool } from '../core/model'
import { editorLaunches, type EditorLaunch } from '../editorLaunch'

export const toolGroups: { tool: Tool; label: string; short: string; icon: LucideIcon; key?: string }[][] = [
  [{ tool: 'select', label: 'Select', short: 'Select', icon: MousePointer2, key: 'V' }, { tool: 'hand', label: 'Hand / Pan', short: 'Hand', icon: Hand }],
  [{ tool: 'text', label: 'Add Text', short: 'Text', icon: Type, key: 'T' }, { tool: 'replace', label: 'Replace Text', short: 'Replace', icon: Replace }, { tool: 'date', label: 'Add Date', short: 'Date', icon: CalendarDays }],
  [{ tool: 'image', label: 'Add Image', short: 'Image', icon: ImagePlus }],
  [{ tool: 'whiteout', label: 'Whiteout', short: 'Whiteout', icon: Eraser, key: 'W' }, { tool: 'highlight', label: 'Highlight', short: 'Highlight', icon: Highlighter, key: 'H' }],
  [{ tool: 'draw', label: 'Draw', short: 'Draw', icon: Pencil }, { tool: 'rectangle', label: 'Rectangle', short: 'Rectangle', icon: Square }, { tool: 'line', label: 'Line', short: 'Line', icon: Minus }, { tool: 'check', label: 'Checkmark', short: 'Check', icon: FileCheck2 }, { tool: 'cross', label: 'Cross Mark', short: 'Cross', icon: X }],
]

export function IconButton({ icon: Icon, label, click, disabled, className = '' }: { icon: LucideIcon; label: string; click: () => void; disabled?: boolean; className?: string }) {
  return <button type="button" className={`icon ${className}`} aria-label={label} title={label} onClick={click} disabled={disabled}><Icon size={17} strokeWidth={1.85} /></button>
}

export function Header({ name, dirty, canUndo, canRedo, open, undo, redo, settings, download, close }: { name: string; dirty: boolean; canUndo: boolean; canRedo: boolean; open: () => void; undo: () => void; redo: () => void; settings: () => void; download: () => void; close: () => void }) {
  return <header className="topbar">
    <a className="brand" href="../" aria-label="PDF Ninjaa home"><img className="brand-icon" src="../favicon.svg?v=2" alt="" width={34} height={34} /><span>PDF<span className="brand-gap"> Editor</span></span></a>
    <span className="top-divider" />
    <button type="button" className="header-open" onClick={open}><FolderOpen size={16} /> Open PDF</button>
    <div className="doc-title" title={name || 'No document open'}>{name && <><FileText size={15} /><span>{name}</span>{dirty && <i title="Unsaved changes" aria-label="Unsaved changes" />}</>}</div>
    <div className="header-actions"><IconButton icon={Undo2} label="Undo" click={undo} disabled={!canUndo} /><IconButton icon={Redo2} label="Redo" click={redo} disabled={!canRedo} /><span className="top-divider" /><IconButton icon={Settings} label="Settings" click={settings} />{name && <IconButton icon={X} label="Close document" click={close} />}<button className="primary header-download" onClick={download} disabled={!name}><ArrowDownToLine size={16} /> <span>Download PDF</span></button></div>
  </header>
}

export function Toolbar({ active, hasDocument, choose }: { active: Tool; hasDocument: boolean; choose: (tool: Tool) => void }) {
  return <nav className="toolbar" aria-label="PDF editing tools"><div className="toolbar-scroll">{toolGroups.map((group, n) => <div className="tool-group" key={n}>{group.map(({ tool, short, label, icon: Icon, key }) => <button key={tool} className={`tool-button ${active === tool ? 'active' : ''}`} title={key ? `${label} (${key})` : label} aria-label={label} aria-pressed={active === tool} disabled={!hasDocument && tool !== 'image' && tool !== 'select'} onClick={() => choose(tool)}><Icon size={19} strokeWidth={1.75} /><span>{short}</span></button>)}</div>)}</div></nav>
}

export function Welcome({ open, project, merge, extract, photos, launch }: { open: () => void; project: () => void; merge: () => void; extract: () => void; photos: () => void; launch?: EditorLaunch }) {
  const entry = launch && editorLaunches[launch]
  const chooseFiles = launch === 'merge' ? merge : launch === 'extract' ? extract : launch === 'photos' ? photos : open
  return <div className="welcome">
    <span className="welcome-eyebrow"><LockKeyhole size={13} /> PRIVATE BY DESIGN</span>
    <h1>{entry ? entry.title : 'PDF Editor'}</h1>
    <p className="welcome-intro">{entry ? entry.description : 'Edit and sign PDFs on your device.'}</p>
    <section className="upload-zone" aria-label={entry ? 'Choose files' : 'Drop a PDF to open'}>
      <div className="upload-art" aria-hidden="true"><span className="art-dots" /><span className="art-file"><FileText size={34} strokeWidth={1.5} /></span><span className="art-upload"><Upload size={16} strokeWidth={2.2} /></span></div>
      {!entry && <h2>Drop a PDF here</h2>}
      <button className="primary welcome-open" onClick={chooseFiles}><FolderOpen size={17} /> {entry ? entry.button : 'Open PDF'}</button>
      {!entry && <button className="text-button project-open" onClick={project}><FilePlus2 size={15} /> Open saved project</button>}
    </section>
    {entry ? <a className="text-button welcome-tools" href="../">View all PDF tools</a> : <nav className="welcome-tools" aria-label="PDF utilities">
      <button className="secondary" onClick={merge}><Files size={17} /> Merge PDFs</button>
      <button className="secondary" onClick={extract}><Scissors size={17} /> Split or extract pages</button>
      <button className="secondary" onClick={photos}><Images size={17} /> Images to PDF</button>
    </nav>}
  </div>
}

export function EmptyProperties({ help }: { help: () => void }) {
  return <><div className="empty-props"><span className="empty-props-icon"><MousePointer2 size={21} strokeWidth={1.7} /></span><strong>No selection</strong><p>Select an element on the page to see and edit its properties.</p></div><button className="sidebar-help" onClick={help}><CircleHelp size={17} /> Keyboard shortcuts <span>?</span></button></>
}
