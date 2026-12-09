import { useEffect, useRef, useState, type DragEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowDown, ArrowLeft, ArrowUp, CheckCircle2, Download, FileStack, FileText, GripVertical, Plus, ShieldCheck, Upload, X } from 'lucide-react'
import '@fontsource-variable/inter'
import { SiteFooter, SiteHeader } from '../site/Chrome'
import type { Page } from '../core/model'
import type { Source } from '../core/pdf'
import '../theme.css'
import '../site/styles.css'
import './styles.css'

type MergeFile = { source: Source; pages: Page[] }
type Result = { name: string; blob: Blob }
const dragType = 'application/x-pdfninjaa-merge-file'
const defaultName = 'merged.pdf'
const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`
const fileSize = (bytes: number) => bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error)

function FilePreview({ source }: { source: Source }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const canvas = ref.current!
    let active = true
    let task: ReturnType<typeof import('../core/pdf')['renderPage']> | undefined
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      try {
        const [{ renderPage }, page] = await Promise.all([import('../core/pdf'), source.doc.getPage(1)])
        if (!active) return
        const { width, height } = page.getViewport({ scale: 1 })
        const scale = Math.min(124 / width, 144 / height)
        task = renderPage(page, canvas, scale, page.rotate)
        await task.promise
        if (active) setReady(true)
      } catch {
        // Keep the file icon if the source cannot render a thumbnail.
      }
    }, { rootMargin: '160px' })
    observer.observe(canvas)
    return () => { active = false; observer.disconnect(); task?.cancel() }
  }, [source])

  return <span className="merge-preview" aria-hidden="true">
    {!ready && <FileText size={21} />}
    <canvas ref={ref} data-ready={ready ? 'true' : undefined} />
  </span>
}

function Merge() {
  const [files, setFiles] = useState<MergeFile[]>([])
  const [filename, setFilename] = useState(defaultName)
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [progress, setProgress] = useState('')
  const [result, setResult] = useState<Result>()
  const [fileDrag, setFileDrag] = useState(false)
  const [rowDrag, setRowDrag] = useState<string>()
  const [approved, setApproved] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const operation = useRef(false)
  const activeSources = useRef(new Set<Source>())
  const totalPages = files.reduce((sum, file) => sum + file.pages.length, 0)
  const totalBytes = files.reduce((sum, file) => sum + file.source.bytes.length, 0)
  const signed = files.some(file => file.source.signed)
  const hasForms = files.some(file => file.source.hasForm)
  const outputName = filename.trim().replace(/(?:\.pdf)+$/i, '').trim()
  const canMerge = files.length >= 2 && Boolean(outputName) && (!signed || approved)

  useEffect(() => {
    const sources = activeSources.current
    return () => {
      for (const source of sources) void source.doc.loadingTask.destroy().catch(() => {})
    }
  }, [])

  async function add(incoming: File[]) {
    if (!incoming.length || operation.current) return
    operation.current = true
    setErrors([])
    setMessage('')
    setProgress('Reading PDFs…')
    const added: MergeFile[] = []
    const failures: string[] = []
    let bytes = totalBytes
    try {
      const { openPdf, pdfByteLimit } = await import('../core/pdf')
      for (const file of incoming) {
        try {
          if (bytes + file.size > pdfByteLimit) throw new Error('The combined files exceed the 300 MB limit.')
          const opened = await openPdf(new Uint8Array(await file.arrayBuffer()), file.name)
          activeSources.current.add(opened.source)
          added.push(opened)
          bytes += file.size
        } catch (error) {
          failures.push(`${file.name} — ${errorText(error)}`)
        }
      }
    } catch (error) {
      failures.push(errorText(error))
    } finally {
      if (added.length) {
        setFiles(current => [...current, ...added])
        setApproved(false)
        setResult(undefined)
        setMessage(`Added ${countLabel(added.length, 'PDF')}.`)
      }
      setErrors(failures)
      setProgress('')
      operation.current = false
    }
  }

  function remove(id: string) {
    if (operation.current) return
    const file = files.find(candidate => candidate.source.id === id)
    if (!file) return
    activeSources.current.delete(file.source)
    void file.source.doc.loadingTask.destroy().catch(() => {})
    setFiles(files.filter(candidate => candidate !== file))
    setResult(undefined)
    setMessage(`Removed ${file.source.name}.`)
  }

  function move(from: number, to: number) {
    if (operation.current || from === to || from < 0 || to < 0 || to >= files.length) return
    const ordered = [...files]
    const [file] = ordered.splice(from, 1)
    ordered.splice(to, 0, file)
    setFiles(ordered)
    setResult(undefined)
    setMessage(`Moved ${file.source.name} to position ${to + 1}.`)
  }

  function reset() {
    if (operation.current) return
    for (const source of activeSources.current) void source.doc.loadingTask.destroy().catch(() => {})
    activeSources.current.clear()
    setFiles([])
    setErrors([])
    setResult(undefined)
    setFilename(defaultName)
    setApproved(false)
    setMessage('File list cleared.')
  }

  async function save() {
    if (operation.current || !canMerge) return
    operation.current = true
    setProgress('Merging PDFs…')
    setErrors([])
    setMessage('')
    try {
      const [{ exportPdf }, { download }] = await Promise.all([import('../core/pdf'), import('../core/files')])
      const sources = Object.fromEntries(files.map(({ source }) => [source.id, source]))
      const pages = files.flatMap(file => file.pages)
      const bytes = await exportPdf(sources, {
        pages, sanitized: false, includeReview: false, dpi: 150, quality: 1,
        progress: done => setProgress(`Merging page ${done} of ${pages.length}…`),
      })
      const output = { name: `${outputName}.pdf`, blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }) }
      setResult(output)
      download(output.name, output.blob, 'application/pdf')
      setMessage('Merged PDF ready.')
    } catch (error) {
      setErrors([errorText(error)])
    } finally {
      setProgress('')
      operation.current = false
    }
  }

  function dropFiles(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    dragDepth.current = 0
    setFileDrag(false)
    void add(Array.from(event.dataTransfer.files))
  }

  return <>
    <SiteHeader page="tool" />
    <main id="main" className="site-container merge-main" onDragEnter={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      dragDepth.current++
      setFileDrag(true)
    }} onDragLeave={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (!dragDepth.current) setFileDrag(false)
    }} onDragOver={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault()
      event.dataTransfer.dropEffect = progress ? 'none' : 'copy'
    }} onDrop={dropFiles}>
      <a href="../#pdf-tools" className="merge-back"><ArrowLeft size={15} aria-hidden="true" /> All PDF tools</a>
      <div className="merge-intro">
        <div>
          <h1>Merge PDF</h1>
          <p>Arrange your PDFs in the order you want and combine them into one file.</p>
        </div>
        <span className="merge-private"><ShieldCheck size={19} aria-hidden="true" /> Your files stay on your device</span>
      </div>
      <input ref={input} type="file" accept=".pdf,application/pdf" aria-label="Choose PDFs to merge" multiple hidden onChange={event => {
        const incoming = Array.from(event.currentTarget.files ?? [])
        event.currentTarget.value = ''
        void add(incoming)
      }} />
      {errors.length > 0 && <ul className="merge-errors" role="alert">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
      <span className="merge-status" role="status">{progress || message}</span>
      {!files.length ? <section className={`merge-drop${fileDrag ? ' is-over' : ''}`} aria-label="Drop PDFs here">
        <span className="merge-drop-icon"><FileStack size={31} strokeWidth={1.6} aria-hidden="true" /></span>
        <h2>Drop PDFs here</h2>
        <button className="merge-primary" type="button" disabled={Boolean(progress)} onClick={() => input.current?.click()}><Upload size={18} aria-hidden="true" /> Choose PDFs</button>
        <span>{progress || 'Add at least two PDF files'}</span>
      </section> : <div className="merge-layout">
        <section className={`merge-queue${fileDrag ? ' is-over' : ''}`} aria-labelledby="merge-files">
          <div className="merge-queue-head">
            <div><h2 id="merge-files">Files in order</h2><p>Drag files or use the arrows to reorder.</p></div>
            <button className="merge-secondary" type="button" disabled={Boolean(progress)} onClick={() => input.current?.click()}><Plus size={17} aria-hidden="true" /> Add PDFs</button>
          </div>
          <ol className="merge-list" aria-label="Merge order">{files.map(({ source, pages }, index) => <li key={source.id} className={rowDrag === source.id ? 'is-target' : ''} draggable={!progress}
            onDragStart={event => { event.dataTransfer.setData(dragType, source.id); event.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => setRowDrag(undefined)}
            onDragOver={event => {
              if (!event.dataTransfer.types.includes(dragType)) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setRowDrag(source.id)
            }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setRowDrag(undefined) }} onDrop={event => {
              if (!event.dataTransfer.types.includes(dragType)) return
              event.preventDefault()
              move(files.findIndex(file => file.source.id === event.dataTransfer.getData(dragType)), index)
              setRowDrag(undefined)
            }}>
            <GripVertical className="merge-grip" size={17} aria-hidden="true" />
            <FilePreview source={source} />
            <div className="merge-file"><span title={source.name}>{source.name}</span><small>{countLabel(pages.length, 'page')} · {fileSize(source.bytes.length)}</small></div>
            <div className="merge-row-actions">
              <button type="button" aria-label={`Move ${source.name} up`} title="Move up" disabled={Boolean(progress) || !index} onClick={() => move(index, index - 1)}><ArrowUp size={16} /></button>
              <button type="button" aria-label={`Move ${source.name} down`} title="Move down" disabled={Boolean(progress) || index === files.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={16} /></button>
              <button type="button" aria-label={`Remove ${source.name}`} title="Remove file" disabled={Boolean(progress)} onClick={() => remove(source.id)}><X size={17} /></button>
            </div>
          </li>)}</ol>
          <button className="merge-clear" type="button" disabled={Boolean(progress)} onClick={reset}>Clear list</button>
        </section>
        <section className="merge-output" aria-labelledby="merge-output-heading">
          <h2 id="merge-output-heading">{result ? 'Your PDF is ready' : 'Merged PDF'}</h2>
          <p>{countLabel(files.length, 'file')} · {countLabel(totalPages, 'page')} · {fileSize(totalBytes)} input</p>
          {result ? <>
            <div className="merge-ready"><CheckCircle2 size={20} aria-hidden="true" /><span>{result.name}</span></div>
            <button className="merge-primary" type="button" onClick={() => { void import('../core/files').then(({ download }) => download(result.name, result.blob, 'application/pdf')).catch(error => setErrors([errorText(error)])) }}><Download size={18} aria-hidden="true" /> Download merged PDF</button>
            <button className="merge-clear" type="button" onClick={reset}>Merge more PDFs</button>
          </> : <form onSubmit={event => { event.preventDefault(); void save() }}>
            <label className="merge-name">Output file name<input value={filename} maxLength={180} disabled={Boolean(progress)} onChange={event => setFilename(event.target.value)} required /></label>
            {hasForms && <p className="merge-warning">Form fields keep their visible values and become read-only in the merged PDF.</p>}
            {signed && <label className="merge-warning merge-approve"><input type="checkbox" checked={approved} disabled={Boolean(progress)} onChange={event => setApproved(event.target.checked)} /> I have approval to combine these files. Existing certificate-based signatures will be invalidated or removed.</label>}
            <button className="merge-primary" type="submit" disabled={Boolean(progress) || !canMerge}><FileStack size={18} aria-hidden="true" /> {progress || 'Merge and download'}</button>
            {files.length === 1 && <p>Add one more PDF to merge.</p>}
          </form>}
        </section>
      </div>}
    </main>
    <SiteFooter page="tool" />
  </>
}

createRoot(document.getElementById('root')!).render(<Merge />)
