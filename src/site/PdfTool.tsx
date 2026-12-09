import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react'
import type { Source } from '../core/pdf'

export function PdfToolIntro({ title, description }: { title: string; description: string }) {
  return <>
    <a href="../#pdf-tools" className="pdf-tool-back"><ArrowLeft size={15} aria-hidden="true" /> All PDF tools</a>
    <div className="pdf-tool-intro">
      <div><h1>{title}</h1><p>{description}</p></div>
      <span className="pdf-tool-private"><ShieldCheck size={19} aria-hidden="true" /> Your files stay on your device</span>
    </div>
  </>
}

export function PdfPreview({ source, pageNumber = 1, maxWidth = 124, maxHeight = 144 }: {
  source: Source; pageNumber?: number; maxWidth?: number; maxHeight?: number
}) {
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
        const [{ renderPage }, page] = await Promise.all([import('../core/pdf'), source.doc.getPage(pageNumber)])
        if (!active) return
        const { width, height } = page.getViewport({ scale: 1 })
        task = renderPage(page, canvas, Math.min(maxWidth / width, maxHeight / height), page.rotate)
        await task.promise
        if (active) setReady(true)
      } catch {
        // Keep the file icon if the source cannot render a thumbnail.
      }
    }, { rootMargin: '160px' })
    observer.observe(canvas)
    return () => { active = false; observer.disconnect(); task?.cancel() }
  }, [source, pageNumber, maxWidth, maxHeight])

  return <span className="pdf-tool-preview" aria-hidden="true">
    {!ready && <FileText size={21} />}
    <canvas ref={ref} data-ready={ready ? 'true' : undefined} />
  </span>
}
