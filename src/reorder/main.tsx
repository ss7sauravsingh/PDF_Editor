import { useEffect, useRef, useState, type DragEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpDown, CheckCircle2, Download, FileText, Upload } from 'lucide-react'
import '@fontsource-variable/inter'
import type { Page } from '../core/model'
import type { Source } from '../core/pdf'
import { SiteFooter, SiteHeader } from '../site/Chrome'
import { PdfToolIntro } from '../site/PdfTool'
import { ToolGuide } from '../site/ToolGuide'
import { toolGuides } from '../site/toolGuides'
import { PageReader } from '../split/PageReader'
import { PageOrder, previewCount } from './PageOrder'
import '../theme.css'
import '../site/styles.css'
import '../site/pdf-tool.css'
import '../split/styles.css'
import './styles.css'

type Document = { source: Source; pages: Page[] }
type Result = { name: string; blob: Blob }
const guide = toolGuides['reorder-pdf-pages']
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error)

function Reorder() {
  const [opened, setOpened] = useState<Document>()
  const [pages, setPages] = useState<Page[]>([])
  const [group, setGroup] = useState(0)
  const [readerPosition, setReaderPosition] = useState<number>()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [approved, setApproved] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [result, setResult] = useState<Result>()
  const picker = useRef<HTMLInputElement>(null)
  const destinationInput = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const operation = useRef(false)
  const abortExport = useRef<AbortController | undefined>(undefined)
  const count = pages.length
  const pageLabel = `${count} ${count === 1 ? 'page' : 'pages'}`
  const reordered = pages.some((page, position) => page.index !== position)
  const canExport = reordered && (!opened?.source.signed || approved)
  const busy = Boolean(progress)

  useEffect(() => () => {
    abortExport.current?.abort()
    if (opened) void opened.source.doc.loadingTask.destroy().catch(() => {})
  }, [opened])

  async function open(file: File) {
    if (operation.current) return
    operation.current = true
    setProgress('Reading PDF…')
    setError('')
    try {
      const { openPdf, pdfByteLimit } = await import('../core/pdf')
      if (file.size > pdfByteLimit) throw new Error('This PDF exceeds the 300 MB browser limit.')
      const document = await openPdf(new Uint8Array(await file.arrayBuffer()), file.name)
      setOpened(document)
      setPages(document.pages)
      setGroup(0)
      setReaderPosition(undefined)
      setFrom('')
      setTo('')
      setApproved(false)
      setResult(undefined)
      setMessage(`Opened ${file.name}.`)
    } catch (error) {
      setError(`${file.name}: ${errorText(error)}`)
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
    if (files.length > 1) { setError('Choose one PDF at a time.'); return }
    if (files[0]) void open(files[0])
  }

  function invalidate() {
    setError('')
    setResult(undefined)
  }

  function move(from: number, to: number) {
    if (operation.current || from === to || !Number.isInteger(from) || !Number.isInteger(to) ||
      from < 0 || to < 0 || from >= count || to >= count) return
    const order = [...pages]
    const [page] = order.splice(from, 1)
    order.splice(to, 0, page)
    setPages(order)
    setGroup(Math.floor(to / previewCount))
    setFrom(String(to + 1))
    setTo('')
    invalidate()
    setMessage(`Original page ${page.index + 1} moved to position ${to + 1}.`)
  }

  function reset() {
    if (!opened || operation.current) return
    setPages(opened.pages)
    setGroup(0)
    setFrom('')
    setTo('')
    invalidate()
    setMessage('Original page order restored.')
  }

  async function download(result: Result) {
    const { download } = await import('../core/files')
    download(result.name, result.blob, 'application/pdf')
  }

  async function save() {
    if (!opened || !canExport || operation.current) return
    if (result) {
      await download(result).catch(error => setError(errorText(error)))
      return
    }
    operation.current = true
    const controller = new AbortController()
    abortExport.current = controller
    setError('')
    setProgress('Preparing download…')
    try {
      const { exportPdf } = await import('../core/pdf')
      const bytes = await exportPdf({ [opened.source.id]: opened.source }, {
        pages, sanitized: false, includeReview: false, dpi: 150, quality: 1, signal: controller.signal,
        progress: done => setProgress(`Preparing page ${done} of ${count}…`),
      })
      controller.signal.throwIfAborted()
      const name = `${opened.source.name.replace(/\.pdf$/i, '') || 'document'}-reordered.pdf`
      const next = { name, blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }) }
      await download(next)
      setResult(next)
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
      <input ref={picker} type="file" accept=".pdf,application/pdf" aria-label="Choose a PDF to reorder" hidden onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void open(file)
      }} />
      <span className="pdf-tool-status" role="status">{progress || message}</span>
      {error && <p className="split-error" role="alert">{error}</p>}
      {!opened ? <section className={`pdf-tool-drop pdf-tool-drop-compact${dragging ? ' is-over' : ''}`} aria-labelledby="reorder-drop-heading">
        <span className="pdf-tool-drop-icon"><ArrowUpDown size={30} strokeWidth={1.65} aria-hidden="true" /></span>
        <h2 id="reorder-drop-heading">Drop a PDF here</h2>
        <button type="button" className="pdf-tool-primary" disabled={busy} onClick={() => picker.current?.click()}><Upload size={18} aria-hidden="true" /> Choose PDF</button>
        <span>{progress || 'One PDF · Up to 300 MB'}</span>
      </section> : <>
        <div className={`split-document${dragging ? ' is-over' : ''}`}>
          <FileText size={22} aria-hidden="true" />
          <div><strong title={opened.source.name}>{opened.source.name}</strong><p>{pageLabel}</p></div>
          <button type="button" className="pdf-tool-secondary" disabled={busy} onClick={() => picker.current?.click()}>{progress === 'Reading PDF…' ? progress : 'Change PDF'}</button>
        </div>
        <div className="split-layout reorder-layout">
          <section className="split-settings" aria-labelledby="reorder-move-heading">
            <h2 id="reorder-move-heading">Move a page</h2>
            {count === 1 ? <p className="split-help">This PDF has one page. Choose a PDF with at least two pages to reorder.</p> : <form className="reorder-form" onSubmit={event => {
              event.preventDefault()
              move(Number(from) - 1, Number(to) - 1)
            }}>
              <label className="split-field">Current position<input type="number" inputMode="numeric" required min={1} max={count} value={from} disabled={busy} onChange={event => setFrom(event.target.value)} /></label>
              <label className="split-field">New position<input ref={destinationInput} type="number" inputMode="numeric" required min={1} max={count} value={to} disabled={busy} onChange={event => setTo(event.target.value)} /></label>
              <button type="submit" className="pdf-tool-secondary" disabled={busy || !from || !to || Number(from) === Number(to)}>Move page</button>
            </form>}
            {reordered && <button type="button" className="split-text" disabled={busy} onClick={reset}>Reset order</button>}
          </section>
          <PageOrder pages={pages} source={opened.source} group={group} setGroup={setGroup} busy={busy} move={move} preview={setReaderPosition} choose={position => {
            setFrom(String(position + 1))
            setTo('')
            destinationInput.current?.focus()
          }} />
          <section className="split-output" aria-labelledby="reorder-output-heading">
            <h2 id="reorder-output-heading">{result ? 'Your PDF is ready' : 'Download'}</h2>
            <p>{reordered ? pageLabel : 'Move a page to enable the download.'}</p>
            {reordered && opened.source.hasForm && <p className="split-warning">Form field values remain visible and become read-only.</p>}
            {reordered && opened.source.signed && <label className="split-warning"><input type="checkbox" checked={approved} disabled={busy || !!result} onChange={event => setApproved(event.target.checked)} /> I have approval to reorder this PDF. Existing certificate-based signatures will be invalidated or removed.</label>}
            {result && <div className="split-ready"><CheckCircle2 size={18} aria-hidden="true" /><span>{result.name}</span></div>}
            <div className={`pdf-tool-dock${canExport ? ' is-pinned' : ''}`}>
              <span>{pageLabel}</span>
              <button type="button" className="pdf-tool-primary" disabled={busy || !canExport} onClick={() => void save()}>
                <Download size={18} aria-hidden="true" /> {progress || (result ? 'Download again' : 'Download PDF')}
              </button>
            </div>
            {abortExport.current && <button type="button" className="split-text" onClick={() => abortExport.current?.abort()}>Cancel export</button>}
          </section>
        </div>
      </>}
      <ToolGuide tool="reorder-pdf-pages" />
    </main>
    {opened && readerPosition !== undefined && <PageReader source={opened.source} pages={pages} index={readerPosition} setIndex={setReaderPosition} close={() => setReaderPosition(undefined)} />}
    <SiteFooter page="tool" />
  </>
}

createRoot(document.getElementById('root')!).render(<Reorder />)
