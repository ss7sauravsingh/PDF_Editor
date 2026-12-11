import { useEffect, useRef, useState, type DragEvent, type RefObject } from 'react'
import { createRoot } from 'react-dom/client'
import { CheckCircle2, Download, FileCode2, FileImage, FileText, FileType2, LockKeyhole, LockKeyholeOpen, Minimize2, Presentation, Sheet, Upload } from 'lucide-react'
import '@fontsource-variable/inter'
import { download } from '../core/download'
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
const officeFileLabels = {
  'word-to-pdf': { drop: 'a Word document', choose: 'Word file', invalid: 'Choose a DOC, DOCX, ODT, or RTF document.' },
  'excel-to-pdf': { drop: 'a spreadsheet', choose: 'spreadsheet', invalid: 'Choose an XLS, XLSX, or ODS spreadsheet.' },
  'powerpoint-to-pdf': { drop: 'a presentation', choose: 'presentation', invalid: 'Choose a PPT, PPTX, or ODP presentation.' },
  'html-to-pdf': { drop: 'an HTML file', choose: 'HTML file', invalid: 'Choose an HTML or HTM file.' },
}
const compression = [
  { id: 'lossless', name: 'Preserve quality', detail: 'Compress the PDF structure and leave image quality intact.' },
  { id: 'balanced', name: 'Balanced', detail: 'Use moderate compression on eligible images.' },
  { id: 'small', name: 'Smaller file', detail: 'Use stronger image compression to save more space.' },
] as const
const fileSize = (bytes: number) => bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${(bytes / 1000).toFixed(1)} KB`

function CompressionResult({ file, result, error, downloadAgain, headingRef }: {
  file: File; result: Output; error: string; downloadAgain: () => void; headingRef: RefObject<HTMLHeadingElement | null>
}) {
  const reduction = Math.floor((1 - result.blob.size / file.size) * 100)
  return <section className="utility-card compression-result" aria-labelledby="compression-result-heading">
    <div className="compression-result-header">
      <h2 id="compression-result-heading" ref={headingRef} tabIndex={-1}>{result.original ? 'No size reduction' : 'PDF compressed'}</h2>
      {!result.original && <strong>{reduction ? `${reduction}% smaller` : 'Less than 1% smaller'}</strong>}
    </div>
    <dl className="compression-sizes">
      <div><dt>Original size</dt><dd>{fileSize(file.size)}</dd></div>
      {!result.original && <div><dt>Compressed size</dt><dd>{fileSize(result.blob.size)}</dd></div>}
    </dl>
    <p>{result.original ? 'Try another compression level or download the original.' : result.name}</p>
    {error && <p className="utility-error" role="alert">{error}</p>}
    <button type="button" className="pdf-tool-primary" onClick={downloadAgain}><Download size={18} aria-hidden="true" /> {result.original ? 'Download original' : 'Download again'}</button>
  </section>
}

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
  const compress = utility === 'compress-pdf'
  const jpg = utility === 'pdf-to-jpg'
  const converting = jpg || utility === 'pdf-to-text'
  const office = isOfficeTool(utility)
  const protect = utility === 'protect-pdf', unlock = utility === 'unlock-pdf'
  const usesExportLayout = converting || protect
  const guideTool = compress || usesExportLayout || office ? utility : undefined
  const labels = office ? officeFileLabels[utility] : undefined
  const allowed = !office || officeBrowserSupported()
  const fileLimit = office ? 50 : 300
  const fileLabel = office ? 'file' : 'PDF'
  const dropLabel = labels?.drop ?? 'a PDF'
  const chooseLabel = labels?.choose ?? fileLabel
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
  const resultHeading = useRef<HTMLHeadingElement>(null)
  const dragDepth = useRef(0)
  const operation = useRef<AbortController | undefined>(undefined)
  const busy = Boolean(progress)
  const passwordBytes = new TextEncoder().encode(password).length
  const passwordIssue = passwordBytes > 127 ? 'Use a shorter password. The limit is 127 bytes in UTF-8.'
    : password.includes('\0') ? 'Remove the null character from the password.' : ''
  const mismatch = protect && Boolean(confirmation) && password !== confirmation
  const valid = !protect || (Boolean(password) && !passwordIssue && password === confirmation)
  const exportSettingsTitle = protect ? 'Set an opening password' : jpg ? 'Image export settings' : 'Text extraction settings'
  const exportResultTitle = protect ? 'Your protected PDF is ready'
    : jpg ? (result?.blob.type === 'application/zip' ? 'Your JPGs are ready' : 'Your JPG is ready') : 'Your text file is ready'

  useEffect(() => {
    if ((usesExportLayout && file) || ((compress || office) && result)) resultHeading.current?.focus()
  }, [compress, usesExportLayout, file, office, result])

  function take(files: File[]) {
    if (operation.current || !files.length || !allowed) return
    setError('')
    if (files.length !== 1) { setError(`Choose one ${fileLabel} at a time.`); return }
    if (!files[0].size || files[0].size > fileLimit * 1_000_000) { setError(`Choose a nonempty ${fileLabel} up to ${fileLimit} MB.`); return }
    if (labels && !tool.accept.split(',').some(ext => files[0].name.toLowerCase().endsWith(ext))) {
      setError(labels.invalid)
      return
    }
    setFile(files[0])
    setResult(undefined)
    setPages('')
    setPassword('')
    setConfirmation('')
    if (protect) setShowPassword(false)
  }

  function drop(event: DragEvent) {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    take(Array.from(event.dataTransfer.files))
  }

  function downloadResult(output: Output) {
    download(output.name, output.blob, output.blob.type)
  }

  function downloadAgain(output: Output) {
    try { downloadResult(output) }
    catch { setError('The download could not start.') }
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
        setProgress(compress ? 'Compressing PDF…' : protect ? 'Protecting PDF…' : 'Applying password settings…')
        const transformed = await runPdfWorker({ bytes, password, quality, action: utility }, start.signal)
        const base = file.name.replace(/\.pdf$/i, '') || 'document'
        const suffix = protect ? '-protected' : unlock ? '-unlocked' : '-compressed'
        output = compress && transformed.length >= file.size
          ? { name: file.name, blob: new Blob([file], { type: 'application/pdf' }), original: true }
          : { name: `${base}${suffix}.pdf`, blob: new Blob([transformed], { type: 'application/pdf' }) }
      }
      start.signal.throwIfAborted()
      setResult(output)
      if (protect || unlock) { setPassword(''); setConfirmation(''); setShowPassword(false) }
      if (!output.original) downloadResult(output)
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
      if (!allowed || !event.dataTransfer.types.includes('Files')) return
      event.preventDefault(); dragDepth.current++; setDragging(true)
    }} onDragLeave={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (!dragDepth.current) setDragging(false)
    }} onDragOver={event => {
      if (!event.dataTransfer.types.includes('Files')) return
      event.preventDefault(); event.dataTransfer.dropEffect = busy || !allowed ? 'none' : 'copy'
    }} onDrop={drop}>
      <PdfToolIntro title={tool.title} description={guideTool ? toolGuides[guideTool].intro : tool.description} />
      <input ref={input} type="file" accept={tool.accept} aria-label={office ? 'Choose a document file' : 'Choose a PDF file'} hidden onChange={event => {
        take(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ''
      }} />
      {error && !file && <p className="utility-error" role="alert">{error}</p>}
      {!file ? <section className={`pdf-tool-drop${guideTool ? ' pdf-tool-drop-compact' : ''}${dragging ? ' is-over' : ''}`} aria-labelledby="utility-drop-heading">
        <span className="pdf-tool-drop-icon"><Icon size={30} aria-hidden="true" /></span>
        <h2 id="utility-drop-heading">{allowed ? `Drop ${dropLabel} here` : 'Use a compatible browser'}</h2>
        {!allowed
          ? <p className="office-browser-note">This browser can’t run {tool.title}. Try an up-to-date desktop version of Chrome or Edge.</p>
          : <button className="pdf-tool-primary" type="button" onClick={() => input.current?.click()}><Upload size={18} aria-hidden="true" /> Choose {chooseLabel}</button>}
        <span>{office ? `${tool.accept.replaceAll('.', '').split(',').join(', ').toUpperCase()} · Up to ${fileLimit} MB` : `One PDF up to ${fileLimit} MB`}</span>
      </section> : <div className={`utility-layout${compress ? ' compression-layout' : office ? ' office-layout' : usesExportLayout ? ' pdf-export-layout' : ''}`}>
        <section className={`utility-card utility-file${dragging ? ' is-over' : ''}`} aria-label="Source file">
          <span className="utility-file-icon"><FileText size={25} aria-hidden="true" /></span>
          <div><h2 title={file.name}>{file.name}</h2><p>{office && `${file.name.split('.').at(-1)?.toUpperCase()} · `}{fileSize(file.size)}</p></div>
          <button className="pdf-tool-secondary" type="button" disabled={busy} onClick={() => input.current?.click()}>Change {fileLabel}</button>
        </section>
        {compress ? <>
          {result && <CompressionResult file={file} result={result} error={error} downloadAgain={() => downloadAgain(result)} headingRef={resultHeading} />}
          <section className="utility-card compression-settings" aria-labelledby="compression-settings-heading">
            <form onSubmit={event => { event.preventDefault(); void processFile() }}>
              <fieldset disabled={busy} className="utility-options">
                <legend id="compression-settings-heading">Compression level</legend>
                {compression.map(option => <label key={option.id}>
                  <input type="radio" name="compression" checked={quality === option.id} onChange={() => { setQuality(option.id); setError('') }} />
                  <span>{option.name}<small>{option.detail}</small></span>
                </label>)}
              </fieldset>
              {!result && error && <p className="utility-error" role="alert">{error}</p>}
              <p>Compressing a PDF can invalidate an existing digital signature.</p>
              <div className="compression-actions">
                <button type="submit" className="pdf-tool-primary" disabled={busy}><Minimize2 size={17} aria-hidden="true" /> {tool.action}</button>
                {busy && <button type="button" className="utility-text" onClick={() => operation.current?.abort()}>Cancel</button>}
              </div>
              {busy && <p role="status">{progress}</p>}
            </form>
          </section>
        </> : office ? <section className={`utility-card office-conversion${result ? ' office-result' : ''}`} aria-labelledby="office-conversion-heading">
          <div className="office-conversion-copy">
            <h2 id="office-conversion-heading" ref={resultHeading} tabIndex={-1}>
              {result && <CheckCircle2 size={19} aria-hidden="true" />}
              {result ? 'Your PDF is ready' : busy ? 'Converting to PDF' : 'Ready to convert'}
            </h2>
            {result ? <p className="utility-name">{result.name} · {fileSize(result.blob.size)}</p>
              : <p role="status">{busy ? progress : 'The first conversion downloads about 80 MB for the local conversion engine.'}</p>}
          </div>
          {result
            ? <button type="button" className="pdf-tool-primary" onClick={() => downloadAgain(result)}><Download size={18} aria-hidden="true" /> Download again</button>
            : busy
              ? <button type="button" className="pdf-tool-secondary" onClick={() => operation.current?.abort()}>Cancel</button>
              : <button type="button" className="pdf-tool-primary" onClick={() => void processFile()}><Icon size={17} aria-hidden="true" /> {tool.action}</button>}
          {error && <p className="utility-error" role="alert">{error}</p>}
        </section> : usesExportLayout ? <section className={`utility-card pdf-export${result ? ' pdf-export-result' : ''}`} aria-labelledby="pdf-export-heading">
          <div className="pdf-export-copy">
            <h2 id="pdf-export-heading" ref={resultHeading} tabIndex={-1}>
              {result && <CheckCircle2 size={19} aria-hidden="true" />}
              {result ? exportResultTitle : exportSettingsTitle}
            </h2>
            {result && <p className="utility-name">{result.name} · {fileSize(result.blob.size)}</p>}
          </div>
          {error && <p className="utility-error" role="alert">{error}</p>}
          {result ? <div className="pdf-export-actions">
            <button type="button" className="pdf-tool-primary" onClick={() => downloadAgain(result)}><Download size={18} aria-hidden="true" /> Download again</button>
            <button type="button" className="pdf-tool-secondary" onClick={() => { setResult(undefined); setError('') }}>{protect ? 'Set another password' : jpg ? 'Change settings' : 'Change pages'}</button>
          </div> : <form onSubmit={event => { event.preventDefault(); void processFile() }}>
            {protect ? <>
              <div className="pdf-export-fields has-two-fields">
                <div className="utility-field">
                  <label htmlFor="protect-password">New password</label>
                  <input id="protect-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={password} disabled={busy} required
                    aria-invalid={Boolean(passwordIssue)} aria-describedby={passwordIssue ? 'protect-password-error' : 'protect-password-help'} onChange={event => { setPassword(event.target.value); setError('') }} />
                  {passwordIssue && <small id="protect-password-error" className="password-error" role="status">{passwordIssue}</small>}
                </div>
                <div className="utility-field">
                  <label htmlFor="protect-confirmation">Confirm password</label>
                  <input id="protect-confirmation" type={showPassword ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={confirmation} disabled={busy} required
                    aria-invalid={mismatch} aria-describedby={mismatch ? 'protect-confirmation-error' : undefined} onChange={event => { setConfirmation(event.target.value); setError('') }} />
                  {mismatch && <small id="protect-confirmation-error" className="password-error" role="status">Passwords must match.</small>}
                </div>
              </div>
              <label className="utility-check protect-show-password"><input type="checkbox" checked={showPassword} disabled={busy} onChange={event => setShowPassword(event.target.checked)} /> Show passwords</label>
              <p id="protect-password-help">Save the password somewhere safe. You’ll need it to open the protected copy.</p>
            </> : <div className={`pdf-export-fields${jpg ? ' has-two-fields' : ''}`}>
              <div className="utility-field">
                <label htmlFor="pdf-export-pages">Pages</label>
                <input id="pdf-export-pages" value={pages} placeholder="All pages" aria-describedby="pdf-export-pages-help" maxLength={12000} disabled={busy} onChange={event => { setPages(event.target.value); setError('') }} />
                <small id="pdf-export-pages-help">Leave blank for all pages, or enter page numbers and ranges like 1, 3–5.</small>
              </div>
              {jpg && <label className="utility-field">Resolution
                <select value={resolution} disabled={busy} onChange={event => { setResolution(Number(event.target.value)); setError('') }}>
                  <option value={96}>96 DPI · Smaller files</option>
                  <option value={144}>144 DPI · Standard</option>
                  <option value={216}>216 DPI · Sharper images</option>
                </select>
              </label>}
            </div>}
            <p>{protect ? 'Adding a password can invalidate existing digital signatures.' : jpg ? 'One page downloads as a JPG. Multiple pages download together in a ZIP.' : 'Downloads as plain text (.txt). Image-only scans need text recognition (OCR) first.'}</p>
            <div className="pdf-export-actions">
              <button type="submit" className="pdf-tool-primary" disabled={busy || !valid}><Icon size={17} aria-hidden="true" /> {tool.action}</button>
              {busy && <button type="button" className="pdf-tool-secondary" onClick={() => operation.current?.abort()}>Cancel</button>}
            </div>
            {busy && <p role="status">{progress}</p>}
          </form>}
        </section> : <section className="utility-card utility-output" aria-labelledby="utility-heading">
          <h2 id="utility-heading">{result ? 'Download ready' : 'Password settings'}</h2>
          {error && <p className="utility-error" role="alert">{error}</p>}
          {result ? <>
            <p className="utility-name">{result.name}</p>
            <button type="button" className="pdf-tool-primary" onClick={() => downloadAgain(result)}><Download size={18} aria-hidden="true" /> Download again</button>
            <button type="button" className="utility-text" onClick={() => setResult(undefined)}>Change settings</button>
          </> : <form onSubmit={event => { event.preventDefault(); void processFile() }}>
            <label className="utility-field">Current PDF password <input type={showPassword ? 'text' : 'password'} autoComplete="off" value={password} disabled={busy} onChange={event => setPassword(event.target.value)} /></label>
            <label className="utility-check"><input type="checkbox" checked={showPassword} onChange={event => setShowPassword(event.target.checked)} /> Show password</label>
            <p>Changing a PDF can invalidate an existing digital signature.</p>
            <button type="submit" className="pdf-tool-primary" disabled={busy}><Icon size={17} aria-hidden="true" /> {tool.action}</button>
            {busy && <><p role="status">{progress}</p><button type="button" className="utility-text" onClick={() => operation.current?.abort()}>Cancel</button></>}
          </form>}
        </section>}
      </div>}
      {guideTool && <ToolGuide tool={guideTool} />}
    </main>
    <SiteFooter page="tool" />
  </>
}

const utility = document.documentElement.dataset.utility
if (utility && Object.hasOwn(utilities, utility)) createRoot(document.getElementById('root')!).render(<UtilityPage utility={utility as Utility} />)
