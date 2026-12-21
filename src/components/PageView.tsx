import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Check, RotateCw } from 'lucide-react'
import { bounds, isShape, itemAt, type Box, type Item, type Page, type Point, type ShapeStyle, type Tool } from '../core/model'
import { createShape } from '../core/shapes'
import { fromView, pageSize, rotatedPoint, toView } from '../core/coordinates'
import { getProxy, renderPage, textHits, type Sources, type TextHit } from '../core/pdf'
import { loadImage, paintItem, sortedItems } from '../core/paint'

function useVisible<T extends HTMLElement>(margin: string) {
  const ref = useRef<T>(null), [visible, setVisible] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: margin })
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [margin])
  return [ref, visible] as const
}

function PdfCanvas({ page, sources, scale, visible }: { page: Page; sources: Sources; scale: number; visible: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!visible || !page.source || !ref.current) return
    const canvas = ref.current
    let valid = true, render: ReturnType<typeof renderPage> | undefined
    setError(false)
    getProxy(page, sources)?.then(proxy => {
      if (!valid) return
      const factor = Math.min(scale * Math.min(window.devicePixelRatio || 1, 2), Math.sqrt(16_000_000 / (page.w * page.h)))
      render = renderPage(proxy, canvas, factor, page.rotation)
      return render.promise.then(() => { if (valid) canvas.dataset.ready = 'true' })
    }).catch(() => { if (valid) setError(true) })
    return () => { valid = false; render?.cancel(); delete canvas.dataset.ready; canvas.width = canvas.height = 0 }
  }, [page.source, page.layoutSource, page.index, page.rotation, page.w, page.h, sources, scale, visible])
  return <><canvas ref={ref} className="pdf-canvas" />{error && <span className="render-error" role="alert">This PDF page could not be rendered.</span>}</>
}

export function Thumbnail({ page, sources, index, active, onClick, onMenu, onReorder }: { page: Page; sources: Sources; index: number; active: boolean; onClick: () => void; onMenu: (event: React.MouseEvent) => void; onReorder: (from: string, to: string) => void }) {
  const [ref, visible] = useVisible<HTMLLIElement>('100px')
  const size = pageSize(page.w, page.h, page.rotation)
  const scale = Math.min(72 / size.w, 87 / size.h)
  return <li ref={ref} className={`thumbnail-row ${active ? 'active' : ''}`} draggable onDragStart={e => e.dataTransfer.setData('application/x-mou-page', page.id)} onDragOver={e => { if (e.dataTransfer.types.includes('application/x-mou-page')) e.preventDefault() }} onDrop={e => { e.preventDefault(); onReorder(e.dataTransfer.getData('application/x-mou-page'), page.id) }}>
    <button className="thumbnail-pick" onClick={onClick} onContextMenu={onMenu} aria-label={`Page ${index + 1}${page.reviewed ? ', reviewed' : ''}`} aria-current={active ? 'page' : undefined}>
      <span className="thumb-paper" style={{ width: size.w * scale, height: size.h * scale }}><PdfCanvas page={page} sources={sources} scale={scale} visible={visible} /></span>
      <span className="thumb-label">Page {index + 1}{page.reviewed && <Check size={13} className="review-check" />}</span>
    </button>
    <button className="icon small thumb-action" title={`Page ${index + 1} options`} aria-label={`Page ${index + 1} options`} onClick={onMenu}>···</button>
  </li>
}

type Gesture = { type: 'draw' | 'move' | 'resize' | 'rotate' | 'pan'; start: Point; points: Point[]; items?: Item[]; box?: Box; client?: Point; scroll?: Point; edit?: Item }
type Props = {
  page: Page; number: number; sources: Sources; scale: number; active: boolean; tool: Tool; selected: string[]; snap: boolean;
  grid: boolean; shapeStyle: ShapeStyle; search?: TextHit; placement: boolean; activate: () => void; select: (ids: string[]) => void;
  place: (page: Page, point: Point, box?: Box, points?: Point[], sampled?: string) => void;
  update: (page: Page, items: Item[]) => void; textEdit: (page: Page, item: Item) => void;
  editSourceText: (page: Page, hit: TextHit) => void;
  sample: boolean; onMenu: (event: React.MouseEvent, item: Item) => void;
}

type Selection = { box: Box; angle: number }
const selectionBox = (items: Item[]): Selection | undefined => items.length === 1 ? { box: items[0], angle: items[0].angle } : items.length ? { box: bounds(items), angle: 0 } : undefined
const drawing = (tool: Tool) => isShape(tool) || ['whiteout', 'highlight', 'draw', 'replace'].includes(tool)
const gestureBox = (points: Point[]) => bounds(points.map(p => ({ ...p, w: 0, h: 0 })))

export function PageView(props: Props) {
  const { page, scale, sources, tool, active, selected, snap, placement } = props
  const [frame, visible] = useVisible<HTMLDivElement>('400px')
  const overlay = useRef<HTMLCanvasElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [draft, setDraft] = useState<Item[]>([])
  const [pageHits, setPageHits] = useState<{ source?: string; index: number; hits: TextHit[] }>()
  const [fontVersion, setFontVersion] = useState(0)
  const [shape, setShape] = useState<Item>()
  const baseSize = pageSize(page.w, page.h, page.rotation)
  const combined = page.items.map(item => draft.find(d => d.id === item.id) ?? item)
  const chosen = active ? combined.filter(i => selected.includes(i.id)) : []
  const selection = selectionBox(chosen)
  const drawable = visible && (page.items.length > 0 || !!shape)
  const canEditSource = visible && page.source && !placement && !props.sample && (tool === 'select' || tool === 'replace')
  const layout = page.layoutSource ?? page.source
  const hits = canEditSource && pageHits && pageHits.source === layout && pageHits.index === page.index ? pageHits.hits : []

  useEffect(() => {
    if (!canEditSource) { setPageHits(undefined); return }
    let current = true
    Promise.resolve(getProxy(page, sources)).then(textHits).then(hits => {
      if (current) setPageHits({ source: layout, index: page.index, hits })
    }).catch(() => {})
    return () => { current = false }
  }, [layout, page.index, sources, canEditSource])
  useEffect(() => {
    const refresh = () => setFontVersion(v => v + 1)
    document.fonts.addEventListener('loadingdone', refresh)
    return () => document.fonts.removeEventListener('loadingdone', refresh)
  }, [])
  useEffect(() => {
    const canvas = overlay.current
    if (!drawable || !canvas) { if (canvas) canvas.width = canvas.height = 0; return }
    let current = true
    const factor = Math.min(scale * Math.min(window.devicePixelRatio || 1, 2), Math.sqrt(12_000_000 / (page.w * page.h)))
    const items = sortedItems(draft.length ? combined : page.items)
    const images = items.map(i => i.src ? loadImage(i.src).catch(() => undefined) : undefined)
    const draw = (loaded: (CanvasImageSource | undefined)[]) => {
      if (!current) return
      const width = Math.ceil(page.w * factor), height = Math.ceil(page.h * factor)
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      const ctx = canvas.getContext('2d')!
      ctx.setTransform(width / page.w, 0, 0, height / page.h, 0, 0)
      ctx.clearRect(0, 0, page.w, page.h)
      items.forEach((item, index) => paintItem(ctx, item, loaded[index], true))
      if (shape) paintItem(ctx, shape, undefined, true)
    }
    if (images.some(Boolean)) void Promise.all(images).then(draw)
    else draw([])
    return () => { current = false }
  // The combined array is derived solely from the two listed dependencies.
  }, [page.items, draft, shape, drawable, page.w, page.h, scale, fontVersion])

  function point(event: { clientX: number; clientY: number }, clamp = false) {
    const rect = frame.current!.getBoundingClientRect()
    const p = fromView({ x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale }, page.w, page.h, page.rotation)
    if (clamp) return { x: Math.max(0, Math.min(page.w, p.x)), y: Math.max(0, Math.min(page.h, p.y)) }
    return p
  }
  function begin(event: PointerEvent<HTMLDivElement>, handle?: 'resize' | 'rotate', hitItem?: Item) {
    if (event.button !== 0) return
    event.stopPropagation()
    const target = frame.current!
    const p = point(event, true)
    const oldSelection = active ? selected : []
    props.activate()
    if (tool === 'hand') {
      const scroller = target.closest('.workspace')!
      gesture.current = { type: 'pan', start: p, points: [], client: { x: event.clientX, y: event.clientY }, scroll: { x: scroller.scrollLeft, y: scroller.scrollTop } }
    } else if (tool === 'select' && !placement && !props.sample) {
      if (handle) {
        if (!selection) return
        gesture.current = { type: handle, start: p, points: [], items: chosen.filter(i => !i.locked), box: selection.box }
      } else if (hitItem) {
        const group = hitItem.group ? page.items.filter(i => i.group === hitItem.group).map(i => i.id) : [hitItem.id]
        const already = group.every(id => oldSelection.includes(id))
        const ids = event.shiftKey ? already ? oldSelection.filter(id => !group.includes(id)) : [...oldSelection, ...group.filter(id => !oldSelection.includes(id))] : already ? oldSelection : group
        props.select(ids)
        if (hitItem.locked || event.shiftKey) return
        const items = page.items.filter(i => ids.includes(i.id) && !i.locked)
        const edit = items.length === 1 && (hitItem.kind === 'comment' || hitItem.original !== undefined) ? hitItem : undefined
        gesture.current = { type: 'move', start: p, points: [], items, edit }
      } else { props.select([]); return }
    } else if (drawing(tool) && !placement && !props.sample) {
      gesture.current = { type: 'draw', start: p, points: [p] }
    } else if (props.sample) {
      const canvas = target.querySelector<HTMLCanvasElement>('.pdf-canvas')
      const v = toView(p, page.w, page.h, page.rotation)
      const pixel = canvas?.width && canvas.height ? canvas.getContext('2d')?.getImageData(Math.max(0, Math.min(canvas.width - 1, Math.floor(canvas.width * v.x / baseSize.w))), Math.max(0, Math.min(canvas.height - 1, Math.floor(canvas.height * v.y / baseSize.h))), 1, 1).data : undefined
      props.place(page, p, undefined, undefined, pixel?.[3] ? `#${[...pixel].slice(0, 3).map(c => c.toString(16).padStart(2, '0')).join('')}` : '#ffffff')
      return
    } else { props.place(page, p); return }
    target.setPointerCapture(event.pointerId)
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g) return
    const p = point(event, g.type === 'draw')
    let dx = p.x - g.start.x, dy = p.y - g.start.y
    if (snap) { dx = Math.round(dx / 6) * 6; dy = Math.round(dy / 6) * 6 }
    if (g.type === 'pan' && g.client && g.scroll) {
      const workspace = frame.current!.closest('.workspace')!
      workspace.scrollTo(g.scroll.x + g.client.x - event.clientX, g.scroll.y + g.client.y - event.clientY)
    } else if (g.type === 'draw') {
      if (tool === 'draw') { if (g.points.length < 10000) g.points.push(p) }
      else g.points = [g.start, p]
      const box = gestureBox(g.points)
      const w = Math.max(2, box.w), h = Math.max(2, box.h)
      if (isShape(tool)) setShape(createShape(tool, g.start, props.shapeStyle, { ...box, w, h }, g.points))
      else setShape(itemAt(tool === 'replace' ? 'whiteout' : tool as Item['kind'], box, { w, h, points: g.points.map(i => ({ x: (i.x - box.x) / w, y: (i.y - box.y) / h })), ...(tool === 'replace' ? { color: '#bcd5ff', opacity: .52 } : {}) }))
    } else if (g.type === 'move') setDraft(g.items!.map(i => ({ ...i, x: i.x + dx, y: i.y + dy })))
    else if (g.type === 'resize' && g.box && g.items?.length) {
      const b = g.box
      const local = rotatedPoint({ x: dx, y: dy }, g.items.length === 1 ? -g.items[0].angle : 0)
      let sx = Math.max(5, b.w + local.x) / b.w, sy = Math.max(5, b.h + local.y) / b.h
      if (event.shiftKey || g.items.some(i => i.aspect)) { sx = sy = Math.max(sx, sy) }
      setDraft(g.items.map(i => ({ ...i, x: b.x + (i.x - b.x) * sx, y: b.y + (i.y - b.y) * sy, w: i.w * sx, h: i.h * sy, baseline: i.baseline === undefined ? undefined : i.baseline * sy, ...(g.items!.length > 1 && i.size ? { size: i.size * Math.min(sx, sy) } : {}) })))
    } else if (g.type === 'rotate' && g.box && g.items?.length) {
      const center = { x: g.box.x, y: g.box.y }
      const deg = (Math.atan2(p.y - center.y, p.x - center.x) - Math.atan2(g.start.y - center.y, g.start.x - center.x)) * 180 / Math.PI
      const change = event.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg)
      setDraft(g.items.map(i => ({ ...i, ...(() => { const pt = rotatedPoint({ x: i.x - center.x, y: i.y - center.y }, change); return { x: center.x + pt.x, y: center.y + pt.y } })(), angle: (i.angle + change) % 360 })))
    }
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    gesture.current = null
    if (g?.type === 'draw') {
      const p = point(event, true)
      const points = tool === 'draw' ? [...g.points, p] : [g.start, p]
      const box = gestureBox(points)
      if (Math.hypot(box.w, box.h) >= 3) props.place(page, g.start, { ...box, w: Math.max(2, box.w), h: Math.max(2, box.h) }, points)
      else if (isShape(tool)) props.place(page, g.start)
    } else if (g?.edit && Math.hypot(point(event).x - g.start.x, point(event).y - g.start.y) < 3) {
      props.textEdit(page, g.edit)
    } else if (draft.length) props.update(page, draft)
    setDraft([]); setShape(undefined)
  }

  const origin = toView({ x: 0, y: 0 }, page.w, page.h, page.rotation)
  const objectStyle = (i: Box, angle = 0): CSSProperties => ({ left: i.x, top: i.y, width: i.w, height: i.h, transform: `rotate(${angle}deg)` })
  return <div className="page-wrap" data-page-id={page.id} aria-current={active ? 'page' : undefined}>
    <div className={`page-frame ${placement ? 'placing' : `tool-${tool}`} ${props.sample ? 'placing' : ''}`} ref={frame} style={{ width: baseSize.w * scale, height: baseSize.h * scale }} onPointerDown={begin as (event: PointerEvent<HTMLDivElement>) => void} onPointerMove={move} onPointerUp={end} onPointerCancel={() => { gesture.current = null; setDraft([]); setShape(undefined) }}>
      <PdfCanvas page={page} scale={scale} sources={sources} visible={visible} />
      <div className="page-plane" style={{ width: page.w, height: page.h, transform: `translate(${origin.x * scale}px, ${origin.y * scale}px) rotate(${page.rotation}deg) scale(${scale})` }}>
        {props.grid && <div className="page-grid" />}
        <canvas ref={overlay} className="overlay-canvas" />
        {props.search && <div className="search-hit" style={objectStyle(props.search)} />}
        {hits.map((hit, index) => <button key={index} type="button" className="text-hit" style={objectStyle(hit, hit.angle)} title={`Edit “${hit.text}”`} aria-label={tool === 'replace' ? `Replace ${hit.text}` : `Edit text: ${hit.text}`} tabIndex={active ? 0 : -1} onPointerDown={e => e.stopPropagation()} onClick={() => props.editSourceText(page, hit)} />)}
        {tool === 'select' && !placement && !props.sample && combined.map(item => {
          const label = item.kind === 'comment' ? 'Edit page comment' : item.original !== undefined ? `Edit replacement: ${item.text || item.original || 'selected area'}` : undefined
          return <div key={item.id} className={`object-target ${item.locked ? 'locked' : ''}`} style={objectStyle(item, item.angle)} onPointerDown={e => begin(e, undefined, item)} onDoubleClick={label ? undefined : () => props.textEdit(page, item)} onContextMenu={e => props.onMenu(e, item)} title={item.text || item.kind}
            role={label ? 'button' : undefined} tabIndex={label && !item.locked ? 0 : undefined} aria-label={label}
            onKeyDown={label ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); props.textEdit(page, item) } } : undefined} />
        })}
        {selection && tool === 'select' && !placement && <div className="selected-object" style={objectStyle(selection.box, selection.angle)}>
          {chosen.some(i => !i.locked && i.kind !== 'comment') && <><button type="button" className="rotate-handle" aria-label="Rotate selection" onPointerDown={e => begin(e as unknown as PointerEvent<HTMLDivElement>, 'rotate')}><RotateCw size={11} /></button><button type="button" className="resize-handle" aria-label="Resize selection" onPointerDown={e => begin(e as unknown as PointerEvent<HTMLDivElement>, 'resize')} /></>}
        </div>}
      </div>
    </div>
    <span className="page-caption">Page {props.number}</span>
  </div>
}
