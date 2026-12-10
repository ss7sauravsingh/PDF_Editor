import { Fragment, useRef } from 'react'
import { ArrowDownToLine, CalendarDays, CircleHelp, Ellipsis, Eraser, FilePenLine, FilePlus2, FileText, FolderOpen, Hand, Highlighter, ImagePlus, MessageSquarePlus, MousePointer2, Pencil, Redo2, Replace, Search, Settings, Type, Undo2, Upload, X, type LucideIcon } from 'lucide-react'
import type { ShapeKind, ShapeStyle, Tool } from '../core/model'
import { editorLaunches, type EditorLaunch } from '../editorLaunch'
import { ToolGuide } from '../site/ToolGuide'
import { toolGuides } from '../site/toolGuides'
import { ShapePicker } from './Shapes'

type ToolButton = { tool: Tool; label: string; short: string; icon: LucideIcon; key?: string }
const toolGroups: ToolButton[][] = [
  [{ tool: 'select', label: 'Select', short: 'Select', icon: MousePointer2, key: 'V' }, { tool: 'hand', label: 'Hand / Pan', short: 'Hand', icon: Hand }],
  [{ tool: 'text', label: 'Add Text', short: 'Text', icon: Type, key: 'T' }, { tool: 'replace', label: 'Replace Text', short: 'Replace', icon: Replace }, { tool: 'date', label: 'Add Date', short: 'Date', icon: CalendarDays }],
  [{ tool: 'image', label: 'Add Image', short: 'Image', icon: ImagePlus }],
  [{ tool: 'whiteout', label: 'Whiteout', short: 'Whiteout', icon: Eraser, key: 'W' }, { tool: 'highlight', label: 'Highlight', short: 'Highlight', icon: Highlighter, key: 'H' }],
  [{ tool: 'draw', label: 'Draw', short: 'Draw', icon: Pencil }],
]
const editorTools = toolGroups.flat()
const compactTools = editorTools.filter(({ tool }) => tool === 'select' || tool === 'text' || tool === 'image')
const overflowTools = editorTools.filter(info => !compactTools.includes(info))

export function IconButton({ icon: Icon, label, click, disabled, className = '' }: { icon: LucideIcon; label: string; click: () => void; disabled?: boolean; className?: string }) {
  return <button type="button" className={`icon ${className}`} aria-label={label} title={label} onClick={click} disabled={disabled}><Icon size={17} strokeWidth={1.85} /></button>
}

export function Header({ name, dirty, canUndo, canRedo, open, undo, redo, settings, download, close, utilityStart }: { name: string; dirty: boolean; canUndo: boolean; canRedo: boolean; open: () => void; undo: () => void; redo: () => void; settings: () => void; download: () => void; close: () => void; utilityStart: boolean }) {
  return <header className="topbar">
    <a className="brand" href="../" aria-label="PDF Ninjaa home"><img className="brand-icon" src="../favicon.svg?v=3" alt="" width={32} height={32} /><span>PDF<span className="brand-gap"> Ninjaa</span></span></a>
    {!utilityStart && <>
    <span className="top-divider" />
    <button type="button" className="header-open" onClick={open}><FolderOpen size={16} /> Open PDF</button>
    <div className="doc-title" title={name || 'No document open'}>{name && <><FileText size={15} /><span>{name}</span>{dirty && <i title="Unsaved changes" aria-label="Unsaved changes" />}</>}</div>
    <div className="header-actions"><IconButton icon={Undo2} label="Undo" click={undo} disabled={!canUndo} /><IconButton icon={Redo2} label="Redo" click={redo} disabled={!canRedo} /><span className="top-divider" /><IconButton icon={Settings} label="Settings" click={settings} />{name && <IconButton icon={X} label="Close document" click={close} />}<button className="primary header-download" aria-label="Download PDF" onClick={download} disabled={!name}><ArrowDownToLine size={16} /> <span>Download<span className="download-pdf-word"> PDF</span></span></button></div>
    </>}
  </header>
}

export function Toolbar({ active, compact, hasDocument, hasForm, choose, find, fill, useShape }: { active: Tool; compact: boolean; hasDocument: boolean; hasForm: boolean; choose: (tool: Tool) => void; find: () => void; fill: () => void; useShape: (kind: ShapeKind, style: ShapeStyle) => void }) {
  const more = useRef<HTMLDivElement>(null)
  const regularButton = ({ tool, short, label, icon: Icon, key }: ToolButton) => <button type="button" key={tool} className={`tool-button ${active === tool ? 'active' : ''}`} title={key ? `${label} (${key})` : label} aria-label={label} aria-pressed={active === tool} disabled={!hasDocument && tool !== 'image' && tool !== 'select'} onClick={() => choose(tool)}><Icon size={19} strokeWidth={1.75} /><span>{short}</span></button>
  const search = <button type="button" className="tool-button" title="Find text (⌘/Ctrl F)" aria-label="Find text" disabled={!hasDocument} onClick={find}><Search size={19} strokeWidth={1.75} /><span>Find</span></button>
  const shapes = <ShapePicker active={active} disabled={!hasDocument} useShape={useShape} />
  const comment = <button type="button" className={`tool-button ${active === 'comment' ? 'active' : ''}`} aria-label="Add comment" aria-pressed={active === 'comment'} disabled={!hasDocument} onClick={() => choose('comment')}><MessageSquarePlus size={19} strokeWidth={1.75} /><span>Comment</span></button>
  if (compact) return <nav className="toolbar toolbar-compact" aria-label="PDF editing tools">
    {compactTools.map(regularButton)}
    {shapes}{comment}{search}
    <button type="button" className={`tool-button ${overflowTools.some(info => active === info.tool) ? 'active' : ''}`} popoverTarget="more-editing-tools" aria-haspopup="dialog" aria-label="More tools" disabled={!hasDocument}><Ellipsis size={20} /><span>More</span></button>
    <div id="more-editing-tools" className="compact-tool-menu" ref={more} popover="auto" role="dialog" aria-label="More editing tools">
      {hasForm && <button type="button" onClick={() => { more.current?.hidePopover(); fill() }}><FilePenLine size={18} /> Fill form</button>}
      {overflowTools.map(({ tool, label, icon: Icon }) => <button type="button" key={tool} aria-pressed={active === tool} onClick={() => { more.current?.hidePopover(); choose(tool) }}><Icon size={18} strokeWidth={1.75} /> {label}</button>)}
    </div>
  </nav>
  return <nav className="toolbar" aria-label="PDF editing tools"><div className="toolbar-scroll">
    {toolGroups.map((group, n) => <Fragment key={n}>
      <div className="tool-group">{group.map(regularButton)}</div>
      {n === 0 && <div className="tool-group">
        {search}
        {hasForm && <button type="button" className="tool-button" title="Fill PDF form" onClick={fill}><FilePenLine size={19} strokeWidth={1.75} /><span>Fill form</span></button>}
        {shapes}{comment}
      </div>}
    </Fragment>)}
  </div></nav>
}

export function Welcome({ open, project, launch }: { open: () => void; project: () => void; launch?: EditorLaunch }) {
  const entry = launch && editorLaunches[launch]
  const guide = toolGuides['edit-pdf']
  const signing = launch === 'sign'
  return <div className="welcome">
    <h1>{entry ? entry.title : guide.title}</h1>
    <p className="welcome-intro">{entry ? entry.description : guide.intro}</p>
    <section className="upload-zone" aria-label={entry && !signing ? 'Choose files' : 'Drop a PDF to open'}>
      <div className="upload-art" aria-hidden="true"><Upload size={24} strokeWidth={1.65} /></div>
      {(!entry || signing) && <h2>Drop a PDF here</h2>}
      <button className="primary welcome-open" onClick={open}><FolderOpen size={17} /> {entry ? entry.button : 'Open PDF'}</button>
      {!entry && <button className="text-button project-open" onClick={project}><FilePlus2 size={15} /> Open saved project</button>}
    </section>
    {signing && <ToolGuide tool="sign-pdf" />}
    {entry && <a className="text-button welcome-directory" href="../#pdf-tools">View all PDF tools</a>}
    {!entry && <ToolGuide tool="edit-pdf" />}
  </div>
}

export function EmptyProperties({ help }: { help: () => void }) {
  return <><div className="empty-props"><span className="empty-props-icon"><MousePointer2 size={21} strokeWidth={1.7} /></span><strong>No selection</strong><p>Select an element on the page to see and edit its properties.</p></div><button className="sidebar-help" onClick={help}><CircleHelp size={17} /> Keyboard shortcuts <span>?</span></button></>
}
