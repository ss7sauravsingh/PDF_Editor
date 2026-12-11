import { useEffect, useRef, useState, type DragEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { Check, CheckCircle2, ChevronLeft, ChevronRight, Download, FileText, Maximize2, Plus, Scissors, Trash2, Upload, X } from 'lucide-react'
import '@fontsource-variable/inter'
import { parsePages, uid, type Page } from '../core/model'
import type { Source } from '../core/pdf'
import { SiteFooter, SiteHeader } from '../site/Chrome'
import { PdfPreview, PdfToolIntro } from '../site/PdfTool'
import { ToolGuide } from '../site/ToolGuide'
import { toolGuides } from '../site/toolGuides'
import { PageReader } from './PageReader'
import '../theme.css'
import '../site/styles.css'
import '../site/pdf-tool.css'
import './styles.css'

type Mode = 'extract' | 'ranges' | 'fixed'
type Range = { id: string; from: string; to: string }
type Opened = { source: Source; pages: Page[] }
type Result = { name: string; blob: Blob }
const previewCount = 12
const modes: { id: Mode; title: string }[] = [
  { id: 'extract', title: 'Extract pages' },
  { id: 'ranges', title: 'Custom ranges' },
  { id: 'fixed', title: 'Every N pages' },
]
const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`
const makeRange = (from = '', to = ''): Range => ({ id: uid(), from, to })
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error)

function makeGroups(mode: Mode, count: number, selection: string, ranges: Range[], interval: string) {
  if (mode === 'extract') return selection.trim() ? [parsePages(selection, count)] : []
  if (mode === 'fixed') {
    const size = Number(interval)
    if (!Number.isInteger(size) || size < 1 || size > count) throw new Error(`Enter a number between 1 and ${count}.`)
    return Array.from({ length: Math.ceil(count / size) }, (_, index) => {
      const start = index * size, length = Math.min(size, count - start)
      return Array.from({ length }, (_, offset) => start + offset)
    })
  }
  if (ranges.some(({ from, to }) => !from || !to)) return []
  const groups = ranges.map(({ from, to }) => parsePages(`${from}-${to}`, count))
  const pages = groups.flat()
  if (new Set(pages).size !== pages.length) throw new Error('Use each page in only one range.')
  return groups
}

function formatSelection(indexes: Set<number>) {
  const numbers = [...indexes].sort((left, right) => left - right).map(index => index + 1)
  const spans: string[] = []
  for (let index = 0; index < numbers.length; index++) {
    const first = numbers[index]
    while (numbers[index + 1] === numbers[index] + 1) index++
    spans.push(first === numbers[index] ? String(first) : `${first}–${numbers[index]}`)
  }
  return spans.join(', ')
}

function PdfPages({ tool }: { tool: 'split-pdf' | 'remove-pdf-pages' }) {
  const removing = tool === 'remove-pdf-pages'
  const guide = toolGuides[tool]
  const [opened, setOpened] = useState<Opened>()
  const [mode, setMode] = useState<Mode>('extract')
  const [selection, setSelection] = useState('')
  const [ranges, setRanges] = useState<Range[]>([])
  const [interval, setInterval] = useState('1')
  const [preview, setPreview] = useState(0)
  const [readerPage, setReaderPage] = useState<number>()
  const [dragging, setDragging] = useState(false)
  const [progress, setProgress] = useState('')
  const [fileError, setFileError] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<Result>()
  const [approved, setApproved] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const operation = useRef(false)
  const abortExport = useRef<AbortController | undefined>(undefined)
  const pageCount = opened?.pages.length ?? 0
  let groups: number[][] = [], validation = ''
  if (pageCount) {
    try { groups = makeGroups(mode, pageCount, selection, ranges, interval) }
    catch (error) { validation = errorText(error) }
  }
  const selected = new Set(groups.flat())
  if (removing && opened) {
    if (pageCount === 1) validation = 'This PDF has only one page. Keep at least one page in the PDF.'
    if (selected.size) {
      const kept = opened.pages.flatMap((_, index) => selected.has(index) ? [] : [index])
      groups = kept.length ? [kept] : []
      if (!kept.length) validation = 'Keep at least one page in the PDF.'
    }
  }
  const outputPages = groups.reduce((count, group) => count + group.length, 0)
  const outputPageLabel = `${countLabel(outputPages, 'page')}${removing ? ' kept' : ''}`
  const archive = groups.length > 1
  const canExport = groups.length > 0 && (!opened?.source.signed || approved)
  const flattened = opened?.source.hasForm && outputPages > 0 && (archive || outputPages !== pageCount)
  const firstPreview = preview * previewCount
  const visible = opened?.pages.slice(firstPreview, firstPreview + previewCount) ?? []
  const busy = Boolean(progress)
  const selectionDisabled = busy || (removing && pageCount < 2)

  useEffect(() => {
    return () => {
      abortExport.current?.abort()
      if (opened) void opened.source.doc.loadingTask.destroy().catch(() => {})
    }
  }, [opened])

  function invalidate() {
    setResult(undefined)
    setMessage('')
    setError('')
  }

  async function open(file: File) {
    if (operation.current) return
    operation.current = true
    setProgress('Reading PDF…')
    setFileError('')
    setMessage('')
    try {
      const { openPdf, pdfByteLimit } = await import('../core/pdf')
      if (file.size > pdfByteLimit) throw new Error('This PDF exceeds the 300 MB browser limit.')
      const next = await openPdf(new Uint8Array(await file.arrayBuffer()), file.name)
      setOpened(next)
      setMode('extract')
      setSelection('')
      setRanges([makeRange('1')])
      setInterval('1')
      setPreview(0)
      setReaderPage(undefined)
      setApproved(false)
      setResult(undefined)
      setError('')
      setMessage(`Opened ${file.name}. ${countLabel(next.pages.length, 'page')}.`)
    } catch (error) {
      setFileError(`${file.name} — ${errorText(error)}`)
    } finally {
      operation.current = false
      setProgress('')
    }
  }

  function drop(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (operation.current) return
    const files = event.dataTransfer.files
    if (files.length > 1) { setFileError('Choose one PDF at a time.'); return }
    if (files[0]) void open(files[0])
  }

  function togglePage(index: number) {
    if (selected.has(index)) selected.delete(index)
    else selected.add(index)
    invalidate()
    setSelection(formatSelection(selected))
  }

  function editRange(id: string, field: 'from' | 'to', value: string) {
    invalidate()
    setRanges(current => current.map(range => range.id === id ? { ...range, [field]: value } : range))
  }

  async function save() {
    if (operation.current || !opened || !groups.length || (opened.source.signed && !approved)) return
    const controller = new AbortController()
    abortExport.current = controller
    operation.current = true
    setProgress('Preparing download…')
    invalidate()
    try {
      const sources = { [opened.source.id]: opened.source }
      const parts = groups.map(group => group.map(index => opened.pages[index]))
      const options = {
        pages: parts.flat(), sanitized: false, includeReview: false, dpi: 150, quality: 1,
        signal: controller.signal,
        progress: (done: number, total: number) => setProgress(`Preparing page ${done} of ${total}…`),
      }
      const { download } = await import('../core/files')
      let blob: Blob
      if (archive) {
        const { exportPdfArchive } = await import('../core/pdfArchive')
        blob = await exportPdfArchive(sources, parts, options)
      } else {
        const { exportPdf } = await import('../core/pdf')
        const bytes = await exportPdf(sources, options)
        blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })
      }
      controller.signal.throwIfAborted()
      const basename = opened.source.name.replace(/\.pdf$/i, '') || 'document'
      const suffix = removing ? 'pages-removed' : mode === 'extract' ? 'extracted' : 'split'
      const name = `${basename}-${suffix}.${archive ? 'zip' : 'pdf'}`
      setResult({ name, blob })
      download(name, blob, blob.type)
      setMessage('Download ready.')
    } catch (error) {
      if (controller.signal.aborted) setMessage('Export canceled.')
      else setError(errorText(error))
    } finally {
      abortExport.current = undefined
      operation.current = false
      setProgress('')
    }
  }

  return <>
    <SiteHeader page="tool" />
    <main id="main" className="site-container pdf-tool-main" onDragEnter={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      dragDepth.current++
      setDragging(true)
    }} onDragLeave={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (!dragDepth.current) setDragging(false)
    }} onDragOver={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
    }} onDrop={drop}>
      <PdfToolIntro title={guide.title} description={guide.intro} />
      <input ref={picker} type="file" accept=".pdf,application/pdf" aria-label={removing ? 'Choose a PDF to remove pages from' : 'Choose a PDF to split'} hidden onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void open(file)
      }} />
      <span className="pdf-tool-status" role="status">{progress || message}</span>
      {fileError && <p className="split-error" role="alert">{fileError}</p>}
      {!opened ?
        <section className={`pdf-tool-drop pdf-tool-drop-compact${dragging ? ' is-over' : ''}`} aria-labelledby="split-drop-heading">
          <span className="pdf-tool-drop-icon">{removing ? <Trash2 size={30} strokeWidth={1.65} aria-hidden="true" /> : <Scissors size={30} strokeWidth={1.65} aria-hidden="true" />}</span>
          <h2 id="split-drop-heading">Drop a PDF here</h2>
          <button type="button" className="pdf-tool-primary" disabled={busy} onClick={() => picker.current?.click()}><Upload size={18} aria-hidden="true" /> Choose PDF</button>
          <span>{progress || 'One PDF · Up to 300 MB'}</span>
        </section> : <>
        <div className={`split-document${dragging ? ' is-over' : ''}`}>
          <FileText size={22} aria-hidden="true" />
          <div><strong title={opened.source.name}>{opened.source.name}</strong><p>{countLabel(pageCount, 'page')}</p></div>
          <button type="button" className="pdf-tool-secondary" disabled={busy} onClick={() => picker.current?.click()}>{progress === 'Reading PDF…' ? progress : 'Change PDF'}</button>
        </div>
        <div className="split-layout">
          <section className="split-settings" aria-labelledby="split-mode-heading">
            {removing ? <h2 id="split-mode-heading">Mark pages for removal</h2> : <fieldset className="split-modes" disabled={busy}>
              <legend id="split-mode-heading">Split method</legend>
              {modes.map(option => <label key={option.id}>
                <input type="radio" name="split-mode" value={option.id} checked={mode === option.id} onChange={() => { invalidate(); setMode(option.id) }} />
                {option.title}
              </label>)}
            </fieldset>}
            {mode === 'extract' && <div className="split-field">
              <label htmlFor="split-selection">{removing ? 'Pages to remove' : 'Page numbers'}</label>
              <input id="split-selection" value={selection} placeholder="1, 3, 5–8" maxLength={12000} disabled={selectionDisabled} aria-describedby="split-selection-help" onChange={event => { invalidate(); setSelection(event.target.value) }} />
              <span id="split-selection-help">{removing ? 'Enter page numbers or mark pages in the gallery.' : 'Enter numbers or select pages in the gallery.'}</span>
            </div>}
            {mode === 'ranges' && <>
              <p className="split-help">Set a start and end page for each file.</p>
              <div className="split-ranges">
                {ranges.map(({ id, from, to }, index) => <div className="split-range" key={id}>
                  <label className="split-field">From<input type="number" inputMode="numeric" min={1} max={pageCount} aria-label={`Range ${index + 1} from`} value={from} disabled={busy} onChange={event => editRange(id, 'from', event.target.value)} /></label>
                  <label className="split-field">To<input type="number" inputMode="numeric" min={1} max={pageCount} aria-label={`Range ${index + 1} to`} value={to} disabled={busy} onChange={event => editRange(id, 'to', event.target.value)} /></label>
                  <button type="button" className="split-icon" aria-label={`Remove range ${index + 1}`} title="Remove range" disabled={busy || ranges.length === 1} onClick={() => { invalidate(); setRanges(current => current.filter(range => range.id !== id)) }}><X size={17} /></button>
                </div>)}
              </div>
              <button type="button" className="split-text" disabled={busy || ranges.length >= pageCount} onClick={() => {
                invalidate()
                setRanges(current => [...current, makeRange()])
              }}><Plus size={16} aria-hidden="true" /> Add range</button>
            </>}
            {mode === 'fixed' && <label className="split-field">Pages per file
              <input type="number" inputMode="numeric" min={1} max={pageCount} value={interval} disabled={busy} onChange={event => { invalidate(); setInterval(event.target.value) }} />
              <span>The final file can have fewer pages.</span>
            </label>}
            {validation && <p className="split-error" role="alert">{validation}</p>}
          </section>
          <section className="split-gallery" aria-labelledby="split-pages-heading">
            <div className="split-gallery-head">
              <div><h2 id="split-pages-heading">Page previews</h2><p aria-live="polite">{mode === 'extract' ? `${selected.size} of ${countLabel(pageCount, 'page')} ${removing ? 'marked' : 'selected'}` : countLabel(pageCount, 'page')}</p></div>
              {mode === 'extract' && <div className="split-actions">
                {!removing && <button type="button" className="split-text" disabled={busy || selected.size === pageCount} onClick={() => { invalidate(); setSelection(pageCount === 1 ? '1' : `1–${pageCount}`) }}>Select all</button>}
                <button type="button" className="split-text" aria-label="Clear selected pages" disabled={busy || !selection} onClick={() => { invalidate(); setSelection('') }}>Clear</button>
              </div>}
            </div>
            <p className="split-preview-help">{removing ? 'Open a thumbnail to zoom. Use the Page buttons to mark pages.' : mode === 'extract' ? 'Open a thumbnail to zoom. Use the Page buttons to select.' : 'Open a thumbnail to zoom.'}</p>
            {pageCount > previewCount && <nav className="split-pagination" aria-label="Page previews">
              <button type="button" className="split-icon" aria-label="Previous previews" disabled={!preview || busy} onClick={() => setPreview(value => value - 1)}><ChevronLeft size={18} /></button>
              <span aria-live="polite">Pages {firstPreview + 1}–{firstPreview + visible.length} of {pageCount}</span>
              <button type="button" className="split-icon" aria-label="Next previews" disabled={firstPreview + visible.length === pageCount || busy} onClick={() => setPreview(value => value + 1)}><ChevronRight size={18} /></button>
            </nav>}
            <div className="split-page-grid">{visible.map((page, offset) => {
              const index = firstPreview + offset
              const checked = mode !== 'fixed' && selected.has(index)
              return <div key={page.id} className={`split-page${checked ? removing ? ' is-removed' : ' is-included' : ''}`}>
                <button type="button" className="split-preview-button" aria-haspopup="dialog" aria-label={`Preview page ${index + 1}`} title={`Preview page ${index + 1}`} disabled={busy} onClick={() => setReaderPage(index)}>
                  <PdfPreview source={opened.source} pageNumber={index + 1} maxWidth={190} maxHeight={215} />
                  <Maximize2 className="split-preview-icon" size={15} aria-hidden="true" />
                </button>
                {mode === 'extract' ?
                  <button type="button" className="split-page-select" aria-label={removing ? `Mark page ${index + 1} for removal` : undefined} aria-pressed={checked} disabled={selectionDisabled} onClick={() => togglePage(index)}>
                    <span>Page {index + 1}</span><span className="split-page-tick" aria-hidden="true">{checked && (removing ? <X size={12} /> : <Check size={12} />)}</span>
                  </button> : <span className="split-page-number">Page {index + 1}</span>}
              </div>
            })}</div>
          </section>
          <section className="split-output" aria-labelledby="split-output-heading">
            <h2 id="split-output-heading">{result ? 'Your download is ready' : 'Download'}</h2>
            <p>{removing ? `${countLabel(pageCount - selected.size, 'page')} remaining · ${selected.size} marked for removal` : groups.length > 0 ? `${countLabel(groups.length, 'PDF')} · ${countLabel(outputPages, 'page')}${archive ? ' · ZIP' : ''}` : 'Choose pages to enable the download.'}</p>
            {flattened && <p className="split-warning">Form field values remain visible. The exported fields are read-only.</p>}
            {opened.source.signed && <label className="split-warning"><input type="checkbox" checked={approved} disabled={busy || Boolean(result)} onChange={event => setApproved(event.target.checked)} /> I have approval to export this document. Existing certificate-based signatures will be invalidated or removed.</label>}
            {error && <p className="split-error" role="alert">{error}</p>}
            {result ? <>
              <div className="split-ready"><CheckCircle2 size={18} aria-hidden="true" /><span>{result.name}</span></div>
              <div className="pdf-tool-dock is-pinned">
                <span>{outputPageLabel}</span>
                <button type="button" className="pdf-tool-primary" onClick={() => {
                  void import('../core/files').then(({ download }) => download(result.name, result.blob, result.blob.type)).catch(error => setError(errorText(error)))
                }}><Download size={18} aria-hidden="true" /> Download again</button>
              </div>
            </> : <>
              <div className={`pdf-tool-dock${canExport ? ' is-pinned' : ''}`}>
                <span>{outputPageLabel}</span>
                <button type="button" className="pdf-tool-primary" disabled={busy || !canExport} onClick={() => void save()}>
                  <Download size={18} aria-hidden="true" /> {progress || (archive ? 'Download ZIP' : 'Download PDF')}
                </button>
              </div>
              {abortExport.current && <button type="button" className="split-text" onClick={() => abortExport.current?.abort()}>Cancel export</button>}
            </>}
          </section>
        </div>
      </>}
      <ToolGuide tool={tool} />
    </main>
    {opened && readerPage !== undefined && <PageReader
      source={opened.source} pages={opened.pages} index={readerPage}
      setIndex={setReaderPage} close={() => setReaderPage(undefined)}
      selected={selected.has(readerPage)} toggle={mode === 'extract' && !selectionDisabled ? () => togglePage(readerPage) : undefined} removing={removing}
    />}
    <SiteFooter page="tool" />
  </>
}

const tool = document.documentElement.dataset.tool === 'remove-pdf-pages' ? 'remove-pdf-pages' : 'split-pdf'
createRoot(document.getElementById('root')!).render(<PdfPages tool={tool} />)
