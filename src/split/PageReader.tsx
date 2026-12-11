import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'
import { pageSize } from '../core/coordinates'
import type { Page } from '../core/model'
import type { Source } from '../core/pdf'

const zoomLevels = [100, 125, 150, 200, 250, 300]

function ReadablePage({ source, page, scale, position }: { source: Source; page: Page; scale: number; position: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const { w, h } = pageSize(page.w, page.h, page.rotation)
  useEffect(() => {
    const canvas = ref.current!
    let active = true
    let task: ReturnType<typeof import('../core/pdf')['renderPage']> | undefined
    const resolution = Math.min(scale * Math.min(window.devicePixelRatio || 1, 2), Math.sqrt(12_000_000 / (w * h)), 8192 / Math.max(w, h))
    void Promise.all([import('../core/pdf'), source.doc.getPage(page.index + 1)]).then(([{ renderPage }, proxy]) => {
      if (!active) return
      task = renderPage(proxy, canvas, resolution, page.rotation)
      return task.promise.then(() => { if (active) setStatus('ready') })
    }).catch(() => { if (active) setStatus('failed') })
    return () => { active = false; task?.cancel() }
  }, [source, page, scale, w, h])

  return <div className="split-reader-sheet" style={{ width: w * scale, height: h * scale }}>
    {status === 'loading' && <p role="status">Rendering page…</p>}
    {status === 'failed' && <p role="alert">This page could not be displayed.</p>}
    <canvas ref={ref} data-ready={status === 'ready' ? 'true' : undefined} role="img" aria-label={`Rendered page ${position}`} />
  </div>
}

export function PageReader({ source, pages, index, setIndex, close, selected, toggle, removing }: {
  source: Source; pages: Page[]; index: number; setIndex: (index: number) => void;
  close: () => void; selected?: boolean; toggle?: () => void; removing?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [zoomIndex, setZoomIndex] = useState(0)
  const [pageNumber, setPageNumber] = useState(String(index + 1))
  const page = pages[index]
  const zoom = zoomLevels[zoomIndex]
  const scale = (width / pageSize(page.w, page.h, page.rotation).w) * (zoom / 100)

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(viewport.current!)
    return () => { observer.disconnect(); if (element.open) element.close() }
  }, [])

  function go(next: number) {
    if (!Number.isInteger(next) || next < 0 || next >= pages.length) {
      setPageNumber(String(index + 1))
      return
    }
    setPageNumber(String(next + 1))
    if (next !== index) viewport.current?.scrollTo(0, 0)
    setIndex(next)
  }

  return <dialog ref={dialog} className="split-reader" aria-labelledby="split-reader-title" onClose={close} onKeyDown={event => {
    if (event.target instanceof HTMLInputElement || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      go(index + (event.key === 'ArrowLeft' ? -1 : 1))
    }
  }}>
    <div className="split-reader-head">
      <div><h2 id="split-reader-title">Page preview</h2><p title={source.name}>{source.name}</p></div>
      <button type="button" className="split-icon" aria-label="Close preview" title="Close preview" onClick={() => dialog.current?.close()}><X size={20} /></button>
    </div>
    <div className="split-reader-toolbar">
      <form className="split-reader-nav" aria-label="Preview page navigation" onSubmit={event => {
        event.preventDefault()
        go(Number(pageNumber) - 1)
      }}>
        <button type="button" className="split-icon" aria-label="Previous page" title="Previous page" disabled={index === 0} onClick={() => go(index - 1)}><ChevronLeft size={19} /></button>
        <label>Page <input type="number" inputMode="numeric" enterKeyHint="go" aria-label="Go to page" required min={1} max={pages.length} value={pageNumber} onChange={event => setPageNumber(event.target.value)} /></label>
        <span>of {pages.length}</span>
        <button type="submit" className="split-text" disabled={Number(pageNumber) === index + 1}>Go</button>
        <button type="button" className="split-icon" aria-label="Next page" title="Next page" disabled={index === pages.length - 1} onClick={() => go(index + 1)}><ChevronRight size={19} /></button>
      </form>
      <div className="split-reader-tools">
        <div className="split-reader-zoom" aria-label="Zoom controls" role="group">
          <button type="button" className="split-icon" aria-label="Zoom out" title="Zoom out" disabled={zoomIndex === 0} onClick={() => setZoomIndex(zoomIndex - 1)}><Minus size={17} /></button>
          <output aria-label="Zoom level">{zoom}%</output>
          <button type="button" className="split-icon" aria-label="Zoom in" title="Zoom in" disabled={zoomIndex === zoomLevels.length - 1} onClick={() => setZoomIndex(zoomIndex + 1)}><Plus size={17} /></button>
          <button type="button" className="split-text" disabled={zoomIndex === 0} onClick={() => { setZoomIndex(0); viewport.current?.scrollTo(0, 0) }}>Fit width</button>
        </div>
        {toggle && <button type="button" className={`split-reader-select pdf-tool-secondary${removing ? ' split-reader-remove' : ''}`} aria-pressed={selected} onClick={toggle}>
          {selected && (removing ? <X size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />)}
          {removing ? 'Mark for removal' : selected ? 'Selected' : 'Select page'}
        </button>}
      </div>
    </div>
    <div ref={viewport} className="split-reader-scroll" aria-label={`Page ${index + 1} of ${pages.length}`} tabIndex={0}>
      {width > 0 && <ReadablePage key={`${page.id}-${scale}`} source={source} page={page} scale={scale} position={index + 1} />}
    </div>
  </dialog>
}
