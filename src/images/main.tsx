import { useRef, useState, type DragEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowDown, ArrowUp, CheckCircle2, Download, ImagePlus, Plus, Upload, X } from 'lucide-react'
import '@fontsource-variable/inter'
import { download } from '../core/download'
import { photoBatchLimit, photoFileTypes } from '../core/photoFiles'
import { SiteFooter, SiteHeader } from '../site/Chrome'
import { PdfToolIntro } from '../site/PdfTool'
import { ToolGuide } from '../site/ToolGuide'
import { toolGuides } from '../site/toolGuides'
import '../theme.css'
import '../site/styles.css'
import '../site/pdf-tool.css'
import './styles.css'

type Photo = { id: number; file: File; preview: string }
type Result = { name: string; blob: Blob }
const guide = toolGuides['images-to-pdf']
const defaultName = 'images.pdf'
const errorText = (error: unknown) => error instanceof Error ? error.message : String(error)

function ImagesToPdf() {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [filename, setFilename] = useState(defaultName)
  const [progress, setProgress] = useState('')
  const [message, setMessage] = useState('')
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [exportError, setExportError] = useState('')
  const [result, setResult] = useState<Result>()
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const nextId = useRef(0)
  const operation = useRef(false)
  const busy = Boolean(progress)
  const outputName = filename.trim().replace(/(?:\.pdf)+$/i, '').trim()
  const pageLabel = `${photos.length} ${photos.length === 1 ? 'page' : 'pages'}`

  function invalidate() {
    setResult(undefined)
    setExportError('')
  }

  async function add(incoming: File[]) {
    if (!incoming.length || operation.current) return
    operation.current = true
    setProgress('Preparing previews…')
    setFileErrors([])
    setMessage('')
    const added: Photo[] = []
    const failures: string[] = []
    let total = photos.reduce((size, { file }) => size + file.size, 0)
    try {
      const { previewPhoto } = await import('../core/photos')
      for (const file of incoming) {
        try {
          if (total + file.size > photoBatchLimit) throw new Error(`${file.name}: The images would exceed the 150 MB combined limit.`)
          const preview = await previewPhoto(file)
          added.push({ id: nextId.current++, file, preview })
          total += file.size
        } catch (error) {
          failures.push(errorText(error))
        }
      }
    } catch (error) {
      failures.push(errorText(error))
    } finally {
      if (added.length) {
        setPhotos(current => [...current, ...added])
        invalidate()
        setMessage(`Added ${added.length} ${added.length === 1 ? 'image' : 'images'}.`)
      }
      setFileErrors(failures)
      setProgress('')
      operation.current = false
    }
  }

  function drop(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    void add(Array.from(event.dataTransfer.files))
  }

  function move(from: number, to: number) {
    if (operation.current || to < 0 || to >= photos.length) return
    const next = [...photos]
    const [photo] = next.splice(from, 1)
    next.splice(to, 0, photo)
    setPhotos(next)
    invalidate()
    setMessage(`${photo.file.name} moved to page ${to + 1}.`)
  }

  function remove(photo: Photo) {
    if (operation.current) return
    setPhotos(photos.filter(candidate => candidate.id !== photo.id))
    invalidate()
    setMessage(`Removed ${photo.file.name}.`)
  }

  function clear() {
    if (operation.current) return
    setPhotos([])
    setFilename(defaultName)
    setFileErrors([])
    invalidate()
    setMessage('Image list cleared.')
  }

  async function save() {
    if (!photos.length || !outputName || operation.current) return
    operation.current = true
    setExportError('')
    setProgress('Preparing PDF…')
    try {
      if (result) {
        download(result.name, result.blob, 'application/pdf')
        return
      }
      const { photosToPdf } = await import('../core/photos')
      const bytes = await photosToPdf(photos.map(({ file }) => file), done => setProgress(`Converting ${done} of ${photos.length}…`))
      const next = { name: `${outputName}.pdf`, blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }) }
      download(next.name, next.blob, 'application/pdf')
      setResult(next)
      setMessage('PDF ready.')
    } catch (error) {
      setExportError(errorText(error))
    } finally {
      setProgress('')
      operation.current = false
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
      <input ref={picker} type="file" accept={photoFileTypes} aria-label="Choose images to convert" multiple hidden onChange={event => {
        const incoming = Array.from(event.currentTarget.files ?? [])
        event.currentTarget.value = ''
        void add(incoming)
      }} />
      <span className="pdf-tool-status" role="status">{progress || message}</span>
      {fileErrors.length > 0 && <ul className="images-errors" role="alert">{fileErrors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
      {!photos.length ? <section className={`pdf-tool-drop pdf-tool-drop-compact${dragging ? ' is-over' : ''}`} aria-labelledby="images-drop-heading">
        <span className="pdf-tool-drop-icon"><ImagePlus size={30} strokeWidth={1.65} aria-hidden="true" /></span>
        <h2 id="images-drop-heading">Drop images here</h2>
        <button type="button" className="pdf-tool-primary" disabled={busy} onClick={() => picker.current?.click()}><Upload size={18} aria-hidden="true" /> Choose images</button>
        <span>{progress || 'JPG, PNG, or WebP · Up to 150 MB total'}</span>
      </section> : <div className="images-layout">
        <section className={`images-gallery${dragging ? ' is-over' : ''}`} aria-labelledby="images-order-heading">
          <div className="images-gallery-head">
            <div><h2 id="images-order-heading">Images in order</h2><p>Use the arrows to set the page order.</p></div>
            <button type="button" className="pdf-tool-secondary" disabled={busy} onClick={() => picker.current?.click()}><Plus size={17} aria-hidden="true" /> Add images</button>
          </div>
          <ol className="images-grid" role="list" aria-label="Image page order">{photos.map((photo, index) => <li key={photo.id}>
            <div className="images-preview"><img src={photo.preview} alt="" loading="lazy" /></div>
            <div className="images-card-label"><strong>Page {index + 1}</strong><span title={photo.file.name}>{photo.file.name}</span></div>
            <div className="images-actions">
              <button type="button" aria-label={`Move ${photo.file.name} earlier`} disabled={busy || index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={17} aria-hidden="true" /></button>
              <button type="button" aria-label={`Move ${photo.file.name} later`} disabled={busy || index === photos.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={17} aria-hidden="true" /></button>
              <button type="button" aria-label={`Remove ${photo.file.name}`} disabled={busy} onClick={() => remove(photo)}><X size={17} aria-hidden="true" /></button>
            </div>
          </li>)}</ol>
          <button type="button" className="images-clear" disabled={busy} onClick={clear}>Clear images</button>
        </section>
        <section className="images-output" aria-labelledby="images-output-heading">
          <h2 id="images-output-heading">{result ? 'Your PDF is ready' : 'Download'}</h2>
          <p>{pageLabel} · A4, auto orientation</p>
          <form onSubmit={event => { event.preventDefault(); void save() }}>
            <label>File name<input type="text" value={filename} maxLength={180} disabled={busy} onChange={event => { setFilename(event.target.value); invalidate() }} required /></label>
            {exportError && <p className="images-errors" role="alert">{exportError}</p>}
            {result && <p className="images-ready"><CheckCircle2 size={18} aria-hidden="true" /> <span>{result.name}</span></p>}
            <div className={`pdf-tool-dock${outputName ? ' is-pinned' : ''}`}>
              <span>{pageLabel}</span>
              <button type="submit" className="pdf-tool-primary" disabled={busy || !outputName}><Download size={18} aria-hidden="true" /> {progress || (result ? 'Download again' : 'Download PDF')}</button>
            </div>
          </form>
        </section>
      </div>}
      <ToolGuide tool="images-to-pdf" />
    </main>
    <SiteFooter page="tool" />
  </>
}

createRoot(document.getElementById('root')!).render(<ImagesToPdf />)
