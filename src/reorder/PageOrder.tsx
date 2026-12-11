import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, GripVertical, Maximize2 } from 'lucide-react'
import type { Page } from '../core/model'
import type { Source } from '../core/pdf'
import { PdfPreview } from '../site/PdfTool'

export const previewCount = 12

type Drag = {
  pointerId: number
  from: number
  startX: number
  startY: number
  x: number
  y: number
  active: boolean
  verticalDirection: number
}

type Props = {
  pages: Page[]
  source: Source
  group: number
  setGroup: (group: number) => void
  busy: boolean
  move: (from: number, to: number) => void
  preview: (position: number) => void
  choose: (position: number) => void
}

function positionAt(x: number, y: number) {
  const card = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-reorder-position]')
  return card ? Number(card.dataset.reorderPosition) : undefined
}

export function PageOrder({ pages, source, group, setGroup, busy, move, preview, choose }: Props) {
  const drag = useRef<Drag | undefined>(undefined)
  const frame = useRef(0)
  const suppressClick = useRef(false)
  const [dragView, setDragView] = useState<{ from: number; to?: number; x: number; y: number }>()
  const first = group * previewCount
  const last = Math.min(first + previewCount, pages.length)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function updateDrag() {
    const current = drag.current
    if (!current?.active) return
    const { from, x, y } = current
    if (x >= 0 && x < window.innerWidth) {
      const up = current.verticalDirection < 0 ? Math.max(0, 103 - y) : 0
      const down = current.verticalDirection > 0 ? Math.max(0, y - (window.innerHeight - 118)) : 0
      if (up || down) window.scrollBy(0, Math.max(-18, Math.min(18, (down - up) / 5)))
    }
    const to = positionAt(x, y)
    setDragView(view => view?.x === x && view.y === y && view.to === to ? view : { from, to, x, y })
    frame.current = requestAnimationFrame(updateDrag)
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, from: number) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return
    const { pointerId, clientX: x, clientY: y } = event
    suppressClick.current = false
    drag.current = { pointerId, from, startX: x, startY: y, x, y, active: false, verticalDirection: 0 }
    event.currentTarget.setPointerCapture(pointerId)
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    const verticalDistance = event.clientY - current.y
    if (Math.abs(verticalDistance) > 2) current.verticalDirection = Math.sign(verticalDistance)
    current.x = event.clientX
    current.y = event.clientY
    if (current.active || Math.hypot(current.x - current.startX, current.y - current.startY) < 6) return
    current.active = true
    suppressClick.current = true
    updateDrag()
  }

  function cancelDrag() {
    drag.current = undefined
    cancelAnimationFrame(frame.current)
    setDragView(undefined)
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    const to = positionAt(event.clientX, event.clientY)
    if (current.active && to !== undefined) move(current.from, to)
    cancelDrag()
  }

  function keyboardMove(event: KeyboardEvent<HTMLButtonElement>, position: number, id: string) {
    if (event.key === 'Escape' && drag.current) {
      cancelDrag()
      return
    }
    let offset = 0
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') offset = -1
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') offset = 1
    if (!offset || drag.current || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    const destination = position + offset
    if (destination < 0 || destination >= pages.length) return
    move(position, destination)
    requestAnimationFrame(() => document.getElementById(`reorder-handle-${id}`)?.focus())
  }

  return <section className="split-gallery" aria-labelledby="reorder-gallery-heading">
    <div className="reorder-gallery-heading">
      <h2 id="reorder-gallery-heading">Page order</h2>
      <p>{pages.length} {pages.length === 1 ? 'page' : 'pages'}</p>
    </div>
    {pages.length > 1 && <p className="split-preview-help">Drag the handle to move a page. Open a thumbnail to zoom.</p>}
    {pages.length > previewCount && <nav className="split-pagination" aria-label="Page previews">
      <button type="button" className="split-icon" aria-label="Previous previews" disabled={!group || busy || !!dragView} onClick={() => setGroup(group - 1)}><ChevronLeft size={18} /></button>
      <span aria-live="polite">Positions {first + 1}–{last} of {pages.length}</span>
      <button type="button" className="split-icon" aria-label="Next previews" disabled={last === pages.length || busy || !!dragView} onClick={() => setGroup(group + 1)}><ChevronRight size={18} /></button>
    </nav>}
    <ol className="split-page-grid reorder-grid" start={first + 1} role="list" aria-label="Current page order">
      {pages.slice(first, last).map((page, offset) => {
        const position = first + offset
        const from = dragView?.from === position
        const target = dragView?.to === position && !from
        return <li key={page.id} data-reorder-position={position} className={`split-page reorder-page${from ? ' is-dragging' : ''}${target ? ' is-target' : ''}`}>
          <button type="button" className="split-preview-button" aria-haspopup="dialog" aria-label={`Preview position ${position + 1}, original page ${page.index + 1}`} disabled={busy} onClick={() => preview(position)}>
            <PdfPreview source={source} pageNumber={page.index + 1} maxWidth={190} maxHeight={215} />
            <Maximize2 className="split-preview-icon" size={15} aria-hidden="true" />
          </button>
          <div className="reorder-card-foot">
            <div><strong>Position {position + 1}</strong><small>Original page {page.index + 1}</small></div>
            {pages.length > 1 && <button type="button" id={`reorder-handle-${page.id}`} className="reorder-handle" disabled={busy}
              aria-label={`Move original page ${page.index + 1}, currently position ${position + 1}`} title="Drag or use the arrow keys to move"
              onPointerDown={event => startDrag(event, position)} onPointerMove={moveDrag} onPointerUp={finishDrag}
              onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag} onKeyDown={event => keyboardMove(event, position, page.id)}
              onContextMenu={event => event.preventDefault()} onClick={event => {
                if (event.detail === 0 || !suppressClick.current) choose(position)
                suppressClick.current = false
              }}><GripVertical size={19} aria-hidden="true" /></button>}
          </div>
        </li>
      })}
    </ol>
    {dragView && <span className="reorder-ghost" aria-hidden="true" style={{
      left: Math.min(dragView.x, window.innerWidth - 125),
      top: Math.min(dragView.y + 14, window.innerHeight - 44),
    }}>Page {pages[dragView.from].index + 1}</span>}
  </section>
}
