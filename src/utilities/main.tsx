import { useRef, useState, type DragEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { Download, FileCode2, FileImage, FileText, FileType2, LockKeyhole, LockKeyholeOpen, Minimize2, Presentation, Sheet, Upload } from 'lucide-react'
import '@fontsource-variable/inter'
import { isOfficeTool, utilities, type Utility } from './catalog'
import { convertOffice, officeBrowserSupported } from './office'
import type { PdfJob } from './pdf-worker'
import { SiteFooter, SiteHeader } from '../site/Chrome'
import { PdfToolIntro } from '../site/PdfTool'
import { ToolGuide } from '../site/ToolGuide'
import { toolGuides } from '../site/toolGuides'
import '../theme.css'
import '../site/styles.css'
import '../site/pdf-tool.css'
import './styles.css'

type Output = { name: string; blob: Blob; original?: boolean }
const icons = {
  'compress-pdf': Minimize2, 'pdf-to-jpg': FileImage, 'pdf-to-text': FileText,
  'protect-pdf': LockKeyhole, 'unlock-pdf': LockKeyholeOpen,
  'word-to-pdf': FileType2, 'excel-to-pdf': Sheet, 'powerpoint-to-pdf': Presentation, 'html-to-pdf': FileCode2,
}
const compression = [
  { id: 'lossless', name: 'Preserve quality', detail: 'Compress the PDF structure and leave image quality intact.' },
  { id: 'balanced', name: 'Balanced', detail: 'Optimize eligible images for a smaller file.' },
  { id: 'small', name: 'Smaller file', detail: 'Use stronger compression on eligible images.' },
] as const
const fileSize = (bytes: number) => bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${(bytes / 1000).toFixed(1)} KB`

function runPdfWorker(job: PdfJob, signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    const worker = new Worker(new URL('./pdf-worker.ts', import.meta.url), { type: 'module' })
    const cleanup = () => { signal.removeEventListener('abort', abort); worker.terminate() }
    const abort = () => { cleanup(); reject(signal.reason) }
    signal.addEventListener('abort', abort, { once: true })
    worker.onmessage = ({ data }: MessageEvent<{ output?: Uint8Array<ArrayBuffer>; error?: string }>) => {
      cleanup()
      if (data.output) resolve(data.output)
      else reject(new Error(data.error || 'The PDF could not be processed.'))
    }
    worker.onerror = () => { cleanup(); reject(new Error('The PDF engine could not start. Reload the page and try again.')) }
    worker.postMessage(job, [job.bytes.buffer])
  })
}

function UtilityPage({ utility }: { utility: Utility }) {
  const tool = utilities[utility], Icon = icons[utility]
  const converting = utility === 'pdf-to-jpg' || utility === 'pdf-to-text'
  const office = isOfficeTool(utility)
  const protect = utility === 'protect-pdf', unlock = utility === 'unlock-pdf'
  const allowed = !office || officeBrowserSupported()
  const fileLimit = office ? 50 : 300
  const fileLabel = office ? 'file' : 'PDF'
  const [file, setFile] = useState<File>()
  const [result, setResult] = useState<Output>()
  const [quality, setQuality] = useState<PdfJob['quality']>('balanced')
  const [resolution, setResolution] = useState(144)
  const [pages, setPages] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const operation = useRef<AbortController | undefined>(undefined)
  const busy = Boolean(progress)
  const passwordBytes = new TextEncoder().encode(password).length
  const mismatch = protect && Boolean(confirmation) && password !== confirmation
  const valid = !protect || (passwordBytes > 0 && passwordBytes <= 127 && !password.includes('\0') && password === confirmation)

  function take(files: File[]) {
    if (operation.current || !files.length || !allowed) return
    setError('')
    if (files.length !== 1) { setError(`Choose one ${fileLabel} at a time.`); return }
    if (!files[0].size || files[0].size > fileLimit * 1_000_000) { setError(`Choose a nonempty ${fileLabel} up to ${fileLimit} MB.`); return }
    if (office && !tool.accept.split(',').some(ext => files[0].name.toLowerCase().endsWith(ext))) {
      setError('Choose one of the formats listed below the file picker.')
      return
    }
    setFile(files[0])
    setResult(undefined)
    setPages('')
    setPassword('')
    setConfirmation('')
  }

  function drop(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    take(Array.from(event.dataTransfer.files))
  }

  async function downloadResult(output: Output) {
    const { download } = await import('../core/files')
    download(output.name, output.blob, output.blob.type)
  }

  async function processFile() {
    if (!file || !valid || operation.current) return
    const start = new AbortController()
    operation.current = start
    setProgress('Preparing file…')
    setError('')
    setResult(undefined)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      start.signal.throwIfAborted()
      if (!office && !new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-')) throw new Error('Choose a valid PDF file.')
      let output: Output
      if (office) {
        setProgress('Loading the document engine and converting…')
        output = await convertOffice(bytes, file.name, utility, start.signal)
      } else if (converting) {
        const { convertPdf } = await import('./convertPdf')
        output = await convertPdf(bytes, file.name, utility, {
          pages, resolution, signal: start.signal,
          progress: (done, total) => setProgress(`Processing page ${done} of ${total}…`),
        })
      } else {
        setProgress(utility === 'compress-pdf' ? 'Compressing PDF…' : 'Applying password settings…')
        const transformed = await runPdfWorker({ bytes, password, quality, action: utility }, start.signal)
        const base = file.name.replace(/\.pdf$/i, '') || 'document'
        const suffix = protect ? '-protected' : unlock ? '-unlocked' : '-compressed'
        output = utility === 'compress-pdf' && transformed.length >= file.size
          ? { name: file.name, blob: new Blob([file], { type: 'application/pdf' }), original: true }
          : { name: `${base}${suffix}.pdf`, blob: new Blob([transformed], { type: 'application/pdf' }) }
      }
      start.signal.throwIfAborted()
      setResult(output)
      if (protect || unlock) { setPassword(''); setConfirmation(''); setShowPassword(false) }
      if (!output.original) await downloadResult(output)
    } catch (error) {
      if (!start.signal.aborted) setError(error instanceof Error ? error.message : 'This file could not be processed.')
    } finally {
      operation.current = undefined
      setProgress('')
    }
  }

  return <>
    <SiteHeader page="tool" />
    <main id="main" className="site-container pdf-tool-main utility-main" onDragEnter={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault(); dragDepth.current++; setDragging(true)
    }} onDragLeave={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (!dragDepth.current) setDragging(false)
    }} onDragOver={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault(); event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
    }} onDrop={drop}>
      <PdfToolIntro title={tool.title} description={utility === 'compress-pdf' ? toolGuides[utility].intro : tool.description} />
      <input ref={input} type="file" accept={tool.accept} aria-label={office ? 'Choose a document file' : 'Choose a PDF file'} hidden onChange={event => {
        take(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ''
      }} />
      {error && !file && <p className="utility-error" role="alert">{error}</p>}
      {!file ? <section className={`pdf-tool-drop${dragging ? ' is-over' : ''}`} aria-label={`Drop a ${fileLabel} here`}>
        <span className="pdf-tool-drop-icon"><Icon size={30} aria-hidden="true" /></span>
        <h2>Drop a {fileLabel} here</h2>
        <button className="pdf-tool-primary" type="button" disabled={!allowed} onClick={() => input.current?.click()}><Upload size={18} aria-hidden="true" /> Choose {fileLabel}</button>
        <span>{allowed
          ? office ? `${tool.accept.replaceAll('.', '').split(',').join(', ').toUpperCase()} · Up to ${fileLimit} MB` : `One PDF up to ${fileLimit} MB`
          : 'Open this converter in an up-to-date Chrome or Edge browser.'}</span>
      </section> : <div className="utility-layout">
        <section className={`utility-card utility-file${dragging ? ' is-over' : ''}`} aria-label="Source file">
          <span className="utility-file-icon"><FileText size={25} aria-hidden="true" /></span>
          <div><h2 title={file.name}>{file.name}</h2><p>{fileSize(file.size)}</p></div>
          <button className="pdf-tool-secondary" type="button" disabled={busy} onClick={() => input.current?.click()}>Change {fileLabel}</button>
        </section>
        <section className="utility-card utility-output" aria-labelledby="utility-heading">
          <h2 id="utility-heading">{result ? result.original ? 'Original is already smaller' : 'Download ready' : protect || unlock ? 'Password settings' : utility === 'compress-pdf' ? 'Compression settings' : 'Export options'}</h2>
          {error && <p className="utility-error" role="alert">{error}</p>}
          {result ? <>
            <p className="utility-name">{result.name}</p>
            {utility === 'compress-pdf' && <p>{result.original ? 'This setting could not reduce the file further.' : `${fileSize(file.size)} → ${fileSize(result.blob.size)} · ${Math.round((1-result.blob.size/file.size)*100)}% smaller`}</p>}
            <button type="button" className="pdf-tool-primary" onClick={() => void downloadResult(result).catch(() => setError('The download could not start.'))}><Download size={18} aria-hidden="true" /> {result.original ? 'Download original' : 'Download again'}</button>
            <button type="button" className="utility-text" onClick={() => setResult(undefined)}>Change settings</button>
          </> : <form onSubmit={event => { event.preventDefault(); void processFile() }}>
            {utility === 'compress-pdf' && <fieldset disabled={busy} className="utility-options">
              <legend>Compression level</legend>
              {compression.map(option => <label key={option.id}>
                <input type="radio" name="compression" checked={quality === option.id} onChange={() => setQuality(option.id)} />
                <span>{option.name}<small>{option.detail}</small></span>
              </label>)}
            </fieldset>}
            {converting && <label className="utility-field">Pages <input value={pages} placeholder="All pages" maxLength={12000} disabled={busy} onChange={event => setPages(event.target.value)} /><small>Use page numbers or ranges such as 1, 3–5.</small></label>}
            {utility === 'pdf-to-jpg' && <label className="utility-field">Resolution <select value={resolution} disabled={busy} onChange={event => setResolution(Number(event.target.value))}>
              <option value={96}>96 DPI</option><option value={144}>144 DPI</option><option value={216}>216 DPI</option>
            </select><small>Multiple images download together in a ZIP.</small></label>}
            {utility === 'pdf-to-text' && <p>Text is saved as UTF-8. Scanned pages need OCR first.</p>}
            {(protect || unlock) && <>
              <label className="utility-field">{protect ? 'New password' : 'Current PDF password'} <input type={showPassword ? 'text' : 'password'} autoComplete={protect ? 'new-password' : 'off'} value={password} disabled={busy} required={protect} onChange={event => setPassword(event.target.value)} /></label>
              {protect && <label className="utility-field">Confirm password <input type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmation} disabled={busy} required onChange={event => setConfirmation(event.target.value)} /></label>}
              <label className="utility-check"><input type="checkbox" checked={showPassword} onChange={event => setShowPassword(event.target.checked)} /> Show password</label>
              {mismatch && <p role="status">Passwords must match.</p>}
              {protect && passwordBytes > 127 && <p role="status">Use a password no longer than 127 UTF-8 bytes.</p>}
              {protect && <p>Keep a copy of the password. You’ll need it to open the protected file.</p>}
            </>}
            {office && <p>The first conversion downloads about 80 MB. Keep this tab open while it runs.</p>}
            {utility === 'html-to-pdf' && <p>Export uses the saved HTML and local embedded assets. Remote assets and interactive scripts are excluded.</p>}
            {!converting && !office && <p>Changing a PDF can invalidate an existing digital signature.</p>}
            <button type="submit" className="pdf-tool-primary" disabled={busy || !valid}><Icon size={17} aria-hidden="true" /> {tool.action}</button>
            {busy && <><p role="status">{progress}</p><button type="button" className="utility-text" onClick={() => operation.current?.abort()}>Cancel</button></>}
          </form>}
        </section>
      </div>}
      {!file && utility === 'compress-pdf' && <ToolGuide tool={utility} />}
    </main>
    <SiteFooter page="tool" />
  </>
}

const utility = document.documentElement.dataset.utility
if (utility && Object.hasOwn(utilities, utility)) createRoot(document.getElementById('root')!).render(<UtilityPage utility={utility as Utility} />)
