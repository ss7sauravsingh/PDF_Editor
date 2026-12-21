import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Columns2, Copy, FilePlus2, FileText, FolderOpen, LayoutList, Maximize, Minus, MousePointer2, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Pipette, Plus, RotateCw, Save, Search, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { Header, IconButton, Toolbar, Welcome } from './components/Chrome'
import { ApplyDialog, AssetLibrary, CommentDialog, ExportDialog, Modal, PresetLibrary, TextDialog, assetItem, batchLayout, type ExportChoice } from './components/Dialogs'
import { FormDialog } from './components/FormDialog'
import { GridSwitch, Properties } from './components/Inspector'
import { PageView, Thumbnail } from './components/PageView'
import { bounds, dateText, defaultShapeStyle, isShape, isText, itemAt, newSheet, uid, type Asset, type Box, type Item, type Page, type Point, type Preset, type ShapeKind, type ShapeStyle, type Tool } from './core/model'
import { createShape } from './core/shapes'
import { normalizeRotation, pageSize, rotatedPoint } from './core/coordinates'
import { exportPdf, getProxy, openPdf, openPdfFiles, pdfByteLimit, textHits, type Source, type Sources, type TextHit } from './core/pdf'
import { download, eraseDevice, loadDevice, readProject, saveDevice, saveProject } from './core/files'
import { clearImages, linesFor, loadItemFonts, makeCanvas, processImage, textStyle } from './core/paint'
import { fitSourceReplacement, moveItemsBelow } from './core/textReplacement'
import { photoBatchLimit, photoFileTypes } from './core/photoFiles'
import { useEditor } from './core/store'
import type { EditorLaunch } from './editorLaunch'
import { SiteFooter } from './site/Chrome'
import { ToolGuide } from './site/ToolGuide'
import type { FormEdits } from './core/pdfForms'

type Dialog = 'signature' | 'image' | 'preset' | 'settings' | 'export' | 'help' | 'apply' | 'text' | 'save-project' | 'form' | 'comment' | ''
type Menu = { x: number; y: number; entries: { label: string; click: () => void }[] }
type Hit = TextHit & { page: string }
type PageCopies = { id: string; items: Item[] }
const emptySources: Sources = Object.create(null)
const narrowLayout = '(max-width: 600px)'
const pdfFileTypes = '.pdf,application/pdf'
const percent = (n: number) => `${Math.round(n * 100)}%`
const fileSize = (bytes: number) => bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`
const sourceIds = (pages: Page[]) => new Set(pages.flatMap(p => [p.source, p.layoutSource].filter((id): id is string => Boolean(id))))
function takeFiles(event: ChangeEvent<HTMLInputElement>) {
  const files = Array.from(event.currentTarget.files ?? [])
  event.currentTarget.value = ''
  return files
}

function Toast({ event, dismiss }: { event: { text: string; error?: boolean }; dismiss: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = ref.current; if (el && !el.matches(':popover-open')) el.showPopover?.() }, [event])
  return <div ref={ref} popover="manual" role={event.error ? 'alert' : 'status'} className={`toast ${event.error ? 'error' : ''}`}>{event.error ? <CircleHelp size={18} /> : <Check size={18} />}<span>{event.text}</span><IconButton icon={X} label="Dismiss message" click={dismiss} /></div>
}

export default function App({ launch }: { launch?: EditorLaunch }) {
  const editor = useEditor()
  const { sheet, active, selected, tool } = editor
  const pages = sheet.pages, pageIndex = pages.findIndex(p => p.id === active), page = pages[pageIndex]
  const selection = page?.items.filter(i => selected.includes(i.id)) ?? []
  const dirty = sheet !== editor.checkpoint
  const [sources, setSources] = useState<Sources>(emptySources), [name, setName] = useState('')
  const utilityStart = !page && (launch === 'merge' || launch === 'extract' || launch === 'photos')
  const [compact, setCompact] = useState(false)
  const [left, setLeft] = useState(true), [right, setRight] = useState(true)
  const [zoom, setZoom] = useState<number | 'page' | 'width'>('page'), [continuous, setContinuous] = useState(true)
  const [workspaceSize, setWorkspaceSize] = useState({ w: 760, h: 650 })
  const [assets, setAssets] = useState<Asset[]>([]), [presets, setPresets] = useState<Preset[]>([])
  const [grid, setGrid] = useState(false), [dark, setDark] = useState(false)
  const [remember, setRemember] = useState(false), [loadedSettings, setLoadedSettings] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(''), [text, setText] = useState<{ page: string; item: Item; quick?: boolean }>()
  const savingText = useRef<symbol | undefined>(undefined)
  const [shapeStyle, setShapeStyle] = useState<ShapeStyle>(defaultShapeStyle)
  const [formSourceId, setFormSourceId] = useState<string>()
  const [placement, setPlacement] = useState<Item[]>(), [eyedropper, setEyedropper] = useState<string>()
  const [progress, setProgress] = useState<[number, number]>(), [exportRange, setExportRange] = useState<string>()
  const [menu, setMenu] = useState<Menu>(), [dragging, setDragging] = useState(false), [loading, setLoading] = useState('')
  const [toast, setToast] = useState<{ text: string; error?: boolean }>()
  const [searchOpen, setSearchOpen] = useState(false), [query, setQuery] = useState(''), [matches, setMatches] = useState<Hit[]>([]), [hit, setHit] = useState(-1), [searching, setSearching] = useState(false)
  const [confirm, setConfirm] = useState<{ title: string; message: string; run: () => void }>()
  const pdfInput = useRef<HTMLInputElement>(null), projectInput = useRef<HTMLInputElement>(null), insertInput = useRef<HTMLInputElement>(null)
  const mergeInput = useRef<HTMLInputElement>(null), extractInput = useRef<HTMLInputElement>(null), photosInput = useRef<HTMLInputElement>(null)
  const startPicker = { merge: mergeInput, extract: extractInput, photos: photosInput, remove: pdfInput, reorder: pdfInput }
  const openPicker = () => (!page && launch ? startPicker[launch] : pdfInput).current?.click()
  const workspace = useRef<HTMLElement>(null), app = useRef<HTMLDivElement>(null), searchInput = useRef<HTMLInputElement>(null)
  const clipboard = useRef<Item[]>([]), abortExport = useRef<AbortController | undefined>(undefined), searchingId = useRef(0), dragDepth = useRef(0)
  const scrollFrame = useRef(0)
  const navigationScrollTop = useRef<number | undefined>(undefined)
  const activeSource = page?.source ? sources[page.source] : undefined
  const formSource = dialog === 'form' && formSourceId ? sources[formSourceId] : undefined
  const currentSourceIds = sourceIds(pages)
  const signed = [...currentSourceIds].some(id => sources[id]?.signed)
  const totals = [...currentSourceIds].reduce((sum, id) => sum + (sources[id]?.bytes.length ?? 0), 0)
  const viewport = continuous && pages.length ? pages.reduce((max, p) => { const size = pageSize(p.w, p.h, p.rotation); return { w: Math.max(max.w, size.w), h: Math.max(max.h, size.h) } }, { w: 0, h: 0 }) : page ? pageSize(page.w, page.h, page.rotation) : { w: 595, h: 842 }
  const fitWidth = (workspaceSize.w - (compact ? 28 : 68)) / viewport.w
  const fitHeight = (workspaceSize.h - (compact ? 44 : 68)) / viewport.h
  const scale = zoom === 'width' ? Math.max(.25, Math.min(4, fitWidth)) : zoom === 'page' ? Math.max(.25, Math.min(1.6, fitWidth, fitHeight)) : zoom
  const showToast = (text: string, error = false) => setToast({ text, error })
  const report = (error: unknown) => showToast(error instanceof Error ? error.message : String(error), true)
  const closeDialog = () => { savingText.current = undefined; setDialog('') }

  useEffect(() => {
    const active = sourceIds(sheet.pages)
    const inactive = Object.values(sources).filter(source => !active.has(source.id))
    if (!inactive.length) return
    const saved = new Set<string>()
    for (const step of [...editor.past, ...editor.future]) {
      for (const id of sourceIds(step.pages)) saved.add(id)
    }
    const expired = inactive.filter(source => !saved.has(source.id))
    if (!expired.length) return
    setSources(current => {
      const next = { ...current }
      for (const source of expired) if (next[source.id] === source) delete next[source.id]
      return next
    })
    for (const source of expired) void source.doc.loadingTask.destroy().catch(() => {})
  }, [sources, sheet, editor.past, editor.future])

  useEffect(() => {
    const media = matchMedia(narrowLayout)
    const change = () => {
      setCompact(media.matches)
      setLeft(!media.matches)
      setRight(!media.matches)
    }
    change()
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    const resize = new ResizeObserver(([entry]) => setWorkspaceSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    if (workspace.current) resize.observe(workspace.current)
    return () => resize.disconnect()
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  useEffect(() => {
    let live = true
    if (localStorage.getItem('mou-studio-device-consent') === 'yes') {
      setRemember(true)
      void loadDevice().then(saved => {
        if (!live || !saved) return
        setAssets(saved.assets); setPresets(saved.presets); setDark(saved.dark)
      }).catch(report).finally(() => { if (live) setLoadedSettings(true) })
    } else setLoadedSettings(true)
    return () => { live = false }
  }, [])
  useEffect(() => {
    if (!remember || !loadedSettings) return
    const timeout = setTimeout(() => { void saveDevice({ assets: assets.filter(a => a.kind !== 'image'), presets, dark }).catch(report) }, 150)
    return () => clearTimeout(timeout)
  }, [assets, presets, dark, remember, loadedSettings])
  useEffect(() => {
    if (!dirty) return
    const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  useEffect(() => {
    if (!toast) return
    const timeout = setTimeout(() => setToast(undefined), toast.error ? 6600 : 3200)
    return () => clearTimeout(timeout)
  }, [toast])

  function setEditor(patch: Partial<ReturnType<typeof useEditor.getState>>) { useEditor.setState(patch) }
  function activate(id: string) { if (useEditor.getState().active !== id) setEditor({ active: id, selected: [] }) }
  function scrollToPosition(top: number, left?: number) {
    const area = workspace.current
    if (!area) return
    area.scrollTo({ top, left: left ?? area.scrollLeft })
    navigationScrollTop.current = area.scrollTop
  }
  function revealPage(id: string, inContinuousView = continuous) {
    activate(id)
    if (!inContinuousView) { scrollToPosition(0, 0); return }
    requestAnimationFrame(() => {
      const area = workspace.current
      const target = area?.querySelector(`[data-page-id="${CSS.escape(id)}"]`)
      if (!area || !target) return
      const bannerHeight = area.querySelector('.workspace-banners')?.getBoundingClientRect().height ?? 0
      scrollToPosition(area.scrollTop + target.getBoundingClientRect().top - area.getBoundingClientRect().top - bannerHeight - 12)
    })
  }
  function go(index: number) {
    const target = pages[Math.max(0, Math.min(pages.length - 1, index))]
    if (target) revealPage(target.id)
  }
  function togglePageView() {
    if (!page) return
    setContinuous(!continuous)
    revealPage(page.id, !continuous)
  }
  function newDocument(action: () => void) {
    if (loading || abortExport.current) return
    if (dirty) setConfirm({ title: 'Discard unsaved edits?', message: 'Download the current PDF or save a project before replacing or closing it.', run: action })
    else action()
  }
  function resetWorkspace() {
    void Promise.all(Object.values(sources).map(s => s.doc.loadingTask.destroy().catch(() => {})))
    setSources(emptySources); setName(''); editor.load(newSheet([])); clipboard.current = []; clearImages()
    scrollToPosition(0, 0)
    setPlacement(undefined); setEyedropper(undefined); setSearchOpen(false); setQuery(''); setMatches([]); setHit(-1); searchingId.current++; setSearching(false); setText(undefined); setExportRange(undefined)
  }
  function loadDocument(filename: string, documentSources: Sources, documentPages: Page[]) {
    resetWorkspace()
    setSources(documentSources)
    setName(filename)
    editor.load(newSheet(documentPages))
    setZoom('page')
  }
  function openFile(file: File, extract = false) {
    const action = async () => {
      setLoading('Opening document…')
      try {
        if (/\.mouproject$/i.test(file.name)) {
          if (extract) throw new Error('Choose a PDF to extract or split pages.')
          const opened = await readProject(file)
          resetWorkspace(); setSources(opened.sources); setName(opened.name); editor.load(opened.sheet)
          setAssets(current => [...current, ...opened.assets.filter(a => !current.some(x => x.id === a.id))]); showToast('Editable project opened.')
        } else {
          if (file.size > pdfByteLimit) throw new Error('This PDF exceeds the 300 MB browser limit.')
          const opened = await openPdf(new Uint8Array(await file.arrayBuffer()), file.name)
          loadDocument(file.name, { [opened.source.id]: opened.source }, opened.pages)
          if (extract) { setExportRange(''); setDialog('export') }
          if (opened.source.signed) showToast('A PDF signature was detected. Edits may invalidate it.')
        }
      } catch (error) { report(error) } finally { setLoading('') }
    }
    newDocument(() => void action())
  }
  function fileChange(event: ChangeEvent<HTMLInputElement>, extract = false) {
    const [file] = takeFiles(event)
    if (file) openFile(file, extract)
  }
  function mergeFiles(files: File[], after?: string) {
    if (!files.length || loading || abortExport.current) return
    if (!after && files.length < 2) { showToast('Choose at least two PDFs to merge.', true); return }
    const action = async () => {
      setLoading(after ? 'Inserting PDF pages…' : 'Merging PDFs…')
      try {
        const batch = await openPdfFiles(files, after ? totals : 0)
        if (after) {
          setSources(current => ({ ...current, ...batch.sources }))
          editor.change(s => {
            const index = s.pages.findIndex(p => p.id === after)
            const at = index < 0 ? s.pages.length : index + 1
            return { ...s, pages: [...s.pages.slice(0, at), ...batch.pages, ...s.pages.slice(at)] }
          })
          revealPage(batch.pages[0].id)
        } else {
          loadDocument('Merged.pdf', batch.sources, batch.pages)
        }
        const count = batch.pages.length
        showToast(`${after ? 'Inserted' : 'Merged'} ${count} ${count === 1 ? 'page' : 'pages'} from ${files.length} ${files.length === 1 ? 'PDF' : 'PDFs'}.`)
      } catch (error) { report(error) } finally { setLoading('') }
    }
    if (after) void action()
    else newDocument(() => void action())
  }
  function createPhotoDocument(files: File[]) {
    if (!files.length) return
    if (files.reduce((size, file) => size + file.size, 0) > photoBatchLimit) {
      showToast('Choose up to 150 MB of images at a time.', true)
      return
    }
    newDocument(async () => {
      setLoading(`Converting 0 of ${files.length} images…`)
      try {
        const { photosToPdf } = await import('./core/photos')
        const bytes = await photosToPdf(files, done => setLoading(`Converting ${done} of ${files.length} images…`))
        const filename = 'Images.pdf'
        const opened = await openPdf(bytes, filename)
        loadDocument(filename, { [opened.source.id]: opened.source }, opened.pages)
        showToast('PDF ready. Reorder or edit the pages before downloading.')
      } catch (error) { report(error) } finally { setLoading('') }
    })
  }
  function openForm() {
    if (!activeSource?.hasForm || loading) return
    setFormSourceId(activeSource.id)
    setDialog('form')
  }
  async function fillForm(edits: FormEdits) {
    if (!formSource || loading) return
    setLoading('Applying form changes…')
    try {
      const { applyFormEdits } = await import('./core/pdfForms')
      const bytes = await applyFormEdits(formSource.bytes, edits)
      const { source } = await openPdf(bytes, formSource.name)
      setSources(current => ({ ...current, [source.id]: source }))
      editor.change(sheet => ({ ...sheet, pages: sheet.pages.map(page => page.source === formSource.id ? { ...page, source: source.id } : page) }))
      dismissSearch()
      closeDialog()
      showToast('Form changes applied.')
    } finally { setLoading('') }
  }
  function choose(next: Tool) {
    if (compact) closeWorkspacePanels()
    if (next === 'signature' || next === 'image') { setDialog(next); return }
    if (!page && next !== 'select' && next !== 'hand') { showToast('Open a PDF to use the editing tools.'); return }
    setPlacement(undefined); setEyedropper(undefined); setEditor({ tool: next })
    if (next === 'replace') showToast('Click extracted text or drag a rectangle over an area.')
    if (next === 'whiteout') showToast('Whiteout only visually hides PDF content.')
    if (next === 'comment') showToast('Click a page to place a comment.')
  }
  function selectShapeTool(kind: ShapeKind, style: ShapeStyle) {
    setShapeStyle(style)
    choose(kind)
  }
  function showPages() {
    if (compact) setRight(false)
    setLeft(true)
  }
  function showProperties() {
    if (compact) setLeft(false)
    setRight(true)
  }
  function closeWorkspacePanels() {
    setLeft(false)
    setRight(false)
  }
  function addItems(target: Page, items: Item[]) {
    editor.editPage(target.id, p => ({ ...p, items: [...p.items, ...items] }))
    setEditor({ active: target.id, selected: items.map(i => i.id), tool: 'select' }); setPlacement(undefined)
    if (!compact) showProperties()
  }
  function startPlacement(items: Item[]) {
    if (!page) { report('Open a PDF before placing an item.'); return }
    closeDialog(); setPlacement(items); setEyedropper(undefined); setEditor({ tool: 'select', selected: [] })
  }
  function place(target: Page, p: Point, region?: Box, points?: Point[], sampled?: string) {
    if (eyedropper) {
      if (sampled) editor.change(s => ({ ...s, pages: s.pages.map(pg => ({ ...pg, items: pg.items.map(i => i.id === eyedropper ? { ...i, color: sampled } : i) })) }))
      setEyedropper(undefined); return
    }
    if (placement) {
      const group = placement.length > 1 ? uid() : undefined
      addItems(target, placement.map(i => ({ ...i, id: uid(), x: i.x + p.x, y: i.y + p.y, group }))); return
    }
    if (tool === 'replace' && region) {
      const picked = { x: Math.max(0, region.x - 2), y: Math.max(0, region.y - 2), w: region.w + 6, h: region.h + 4 }
      setText({ page: target.id, item: itemAt('text', picked, { ...picked, size: Math.max(4, Math.round(Math.min(16, region.h - 4))), background: '#ffffff', font: 'Arial', original: '', text: '' }) }); setDialog('text'); return
    }
    if (tool === 'text' || tool === 'date') {
      const w = Math.max(22, Math.min(225, target.w - p.x))
      setText({ page: target.id, item: itemAt(tool, p, { w, size: 16, text: tool === 'date' ? dateText() : '' }) }); setDialog('text'); return
    }
    if (tool === 'comment') {
      setToast(undefined)
      const w = Math.min(24, target.w), h = Math.min(24, target.h)
      const position = { x: Math.min(p.x, target.w - w), y: Math.min(p.y, target.h - h) }
      setText({ page: target.id, item: itemAt('comment', position, { w, h }) })
      setDialog('comment')
      return
    }
    if (isShape(tool)) addItems(target, [createShape(tool, p, shapeStyle, region, points)])
    else if (region && ['whiteout', 'highlight', 'draw'].includes(tool)) addItems(target, [itemAt(tool as Item['kind'], region, { ...region, ...(points && tool === 'draw' ? { points: points.map(i => ({ x: (i.x - region.x) / region.w, y: (i.y - region.y) / region.h })) } : {}) })])
  }
  function editSourceText(target: Page, hit: TextHit) {
    const offset = rotatedPoint({ x: -2, y: -2 }, hit.angle)
    const font = hit.font === 'serif' ? 'Times New Roman' : hit.font === 'monospace' ? 'Courier New' : 'Arial'
    const quick = tool === 'select'
    const item = itemAt('text', { x: hit.x + offset.x, y: hit.y + offset.y }, {
      w: hit.w + 4, h: hit.h + 4, angle: hit.angle, size: Math.max(1, hit.size),
      baseline: quick ? hit.baseline + 2 : undefined, color: '#000000', background: '#ffffff',
      font, original: hit.text, text: hit.text,
    })
    setEditor({ active: target.id, selected: [] })
    setText({ page: target.id, item, quick })
    setDialog('text')
  }
  function textEdit(target: Page, item: Item) {
    if ((!isText(item) && item.kind !== 'comment') || item.locked) return
    if (compact && item.kind === 'comment') setRight(false)
    setText({ page: target.id, item, quick: item.baseline !== undefined })
    setDialog(item.kind === 'comment' ? 'comment' : 'text')
  }
  async function saveText(item: Item) {
    const target = pages.find(p => p.id === text?.page)
    if (!target || savingText.current) return
    const existing = target.items.some(i => i.id === item.id)
    if (!existing && text?.quick && item === text.item) { closeDialog(); return }
    const token = Symbol()
    savingText.current = token
    let layout: Source | undefined
    try {
      let movedItems: Item[] | undefined
      if (item.baseline !== undefined) {
        const hits = await textHits(await getProxy(target, sources))
        const result = await fitSourceReplacement(item, target, hits)
        item = result.replacement
        if (result.shift) {
          const { cutoff, distance } = result.shift
          movedItems = moveItemsBelow(target, item, result.shift)
          if (hits.some(hit => hit.y + hit.baseline >= cutoff)) {
            const original = target.source && sources[target.source]
            if (!original || original.hasForm || original.signed) throw new Error('Choose an unsigned PDF page without form fields to move the source text.')
            const source = target.layoutSource ? sources[target.layoutSource] : original
            const { movePdfTextBelow } = await import('./core/pdfTextFlow')
            layout = await movePdfTextBelow(source, target.layoutSource ? 0 : target.index, cutoff, distance, hits)
          }
        }
      } else if (!existing && item.kind !== 'comment' && item.original === undefined) {
        await loadItemFonts([item]).catch(() => {})
        const { ctx } = makeCanvas(1, 1); ctx.font = textStyle(item)
        const rows = linesFor(item.text ?? '', Math.max(1, item.w - 4), line => ctx.measureText(line).width).length
        const height = Math.max(item.h, rows * (item.size ?? 16) * (item.lineHeight ?? 1.25) + 6)
        item = { ...item, y: Math.min(item.y, Math.max(0, target.h - height)), h: Math.min(target.h, height) }
      }
      if (savingText.current !== token || !useEditor.getState().sheet.pages.some(page => page.id === target.id)) return
      if (movedItems) {
        const layoutSource = layout?.id ?? target.layoutSource
        const items = existing ? movedItems : [...movedItems, item]
        if (layout) {
          const updated = layout
          setSources(current => ({ ...current, [updated.id]: updated }))
          layout = undefined
        }
        editor.editPage(target.id, p => ({ ...p, items, layoutSource }))
        setEditor({ active: target.id, selected: [item.id], tool: 'select' })
        if (!compact) showProperties()
        dismissSearch()
      } else if (existing && item !== text?.item) updateItems(target, [item])
      else if (existing) { closeDialog(); return }
      else addItems(target, [item])
      closeDialog()
    } catch (error) {
      if (savingText.current === token) throw error
    } finally {
      void layout?.doc.loadingTask.destroy().catch(() => {})
      if (savingText.current === token) savingText.current = undefined
    }
  }
  function updateItems(target: Page, edits: Item[]) { editor.editPage(target.id, p => ({ ...p, items: p.items.map(i => edits.find(x => x.id === i.id) ?? i) })) }
  function patchSelection(patch: Partial<Item>) { if (page) updateItems(page, selection.filter(i => !i.locked).map(i => ({ ...i, ...patch }))) }
  function addPageCopies(layouts: PageCopies[]) {
    const copies = new Map(layouts.map(({ id, items }) => [id, items]))
    editor.change(s => ({ ...s, pages: s.pages.map(p => {
      const items = copies.get(p.id)
      if (!items) return p
      const group = items.length > 1 ? uid() : undefined
      return { ...p, items: [...p.items, ...items.map(item => ({ ...item, id: uid(), group }))] }
    }) }))
  }
  function copySignatureToAllPages() {
    const [signature] = selection
    if (!page || selection.length !== 1 || signature.kind !== 'signature') return
    const layouts = pages.filter(p => p.id !== page.id).flatMap(target => {
      const [copy] = batchLayout([signature], page, target, 'same', 0).items
      const exists = target.items.some(item =>
        item.kind === 'signature' && item.src === copy.src && item.opacity === copy.opacity &&
        Boolean(item.review) === Boolean(copy.review) &&
        Math.abs(normalizeRotation(item.angle - copy.angle + 180) - 180) < .01 &&
        (['x', 'y', 'w', 'h'] as const).every(key => Math.abs(item[key] - copy[key]) < .01))
      return exists ? [] : [{ id: target.id, items: [copy] }]
    })
    if (!layouts.length) { showToast('This signature is already on every page.'); return }
    addPageCopies(layouts)
    showToast(`Signature copied to ${layouts.length} other ${layouts.length === 1 ? 'page' : 'pages'}.`)
  }
  function objectAction(action: string, chosen = selection, target = page) {
    if (!target || !chosen.length) return
    const ids = new Set(chosen.map(i => i.id)), movable = chosen.filter(i => !i.locked)
    if (action === 'copy') { clipboard.current = chosen; showToast('Selection copied.'); return }
    if (action === 'duplicate') { const group = chosen.length > 1 ? uid() : undefined; addItems(target, chosen.map(i => ({ ...i, id: uid(), group, locked: false, x: i.x + 12, y: i.y + 12 }))); return }
    if (action === 'delete') { editor.editPage(target.id, p => ({ ...p, items: p.items.filter(i => !ids.has(i.id) || i.locked) })); setEditor({ selected: [] }); return }
    if (action === 'lock') { const lock = !chosen.some(i => i.locked); updateItems(target, chosen.map(i => ({ ...i, locked: lock }))); return }
    if (['forward', 'backward', 'front', 'back'].includes(action)) {
      editor.editPage(target.id, p => {
        const items = [...p.items]
        if (action === 'front') return { ...p, items: [...items.filter(i => !ids.has(i.id)), ...chosen] }
        if (action === 'back') return { ...p, items: [...chosen, ...items.filter(i => !ids.has(i.id))] }
        if (action === 'forward') for (let i = items.length - 2; i >= 0; i--) { if (ids.has(items[i].id) && !ids.has(items[i + 1].id)) [items[i], items[i + 1]] = [items[i + 1], items[i]] }
        if (action === 'backward') for (let i = 1; i < items.length; i++) { if (ids.has(items[i].id) && !ids.has(items[i - 1].id)) [items[i], items[i - 1]] = [items[i - 1], items[i]] }
        return { ...p, items }
      }); return
    }
    if (!movable.length) return
    if (action === 'group' || action === 'ungroup') { const group = action === 'group' ? uid() : undefined; updateItems(target, movable.map(i => ({ ...i, group }))); return }
    const b = bounds(movable)
    if (action === 'horizontal' || action === 'vertical') {
      if (movable.length < 3) { showToast('Select at least three unlocked elements to distribute.'); return }
      const axis = action === 'horizontal' ? 'x' : 'y', dim = axis === 'x' ? 'w' : 'h'
      const ordered = [...movable].sort((a, b) => a[axis] - b[axis]); let cursor = b[axis]
      const gap = (b[dim] - ordered.reduce((sum, i) => sum + i[dim], 0)) / (ordered.length - 1)
      updateItems(target, ordered.map(i => { const moved = { ...i, [axis]: cursor }; cursor += i[dim] + gap; return moved })); return
    }
    updateItems(target, movable.map(i => ({ ...i, x: action === 'left' ? b.x : action === 'center' ? b.x + (b.w - i.w) / 2 : action === 'right' ? b.x + b.w - i.w : i.x, y: action === 'top' ? b.y : action === 'bottom' ? b.y + b.h - i.h : i.y })))
  }

  function movePage(from: string, to: string) {
    if (!from || from === to) return
    const old = pages.findIndex(p => p.id === from), next = pages.findIndex(p => p.id === to)
    if (old < 0 || next < 0) return
    editor.change(s => { const copy = [...s.pages]; const [moving] = copy.splice(old, 1); copy.splice(next, 0, moving); return { ...s, pages: copy } }); revealPage(from)
  }
  function blank() {
    const added = { id: uid(), index: 0, w: 595.28, h: 841.89, rotation: 0, items: [] }
    if (!page) { setName('Untitled.pdf'); editor.load(newSheet([added])); return }
    editor.change(s => ({ ...s, pages: [...s.pages.slice(0, pageIndex + 1), added, ...s.pages.slice(pageIndex + 1)] })); revealPage(added.id)
  }
  function beginExport(range?: string) { if (!loading && pages.length) { setExportRange(range); setDialog('export') } }
  function pageMenu(e: MouseEvent, p: Page, index: number) {
    e.preventDefault()
    setMenu({ x: e.clientX, y: e.clientY, entries: [
      { label: 'Rotate clockwise', click: () => editor.editPage(p.id, pg => ({ ...pg, rotation: (pg.rotation + 90) % 360 })) },
      { label: 'Duplicate page', click: () => { const copy = { ...p, id: uid(), items: p.items.map(i => ({ ...i, id: uid() })) }; editor.change(s => ({ ...s, pages: [...s.pages.slice(0, index + 1), copy, ...s.pages.slice(index + 1)] })); revealPage(copy.id) } },
      ...(index > 0 ? [{ label: 'Move page up', click: () => movePage(p.id, pages[index - 1].id) }] : []),
      ...(index < pages.length - 1 ? [{ label: 'Move page down', click: () => movePage(p.id, pages[index + 1].id) }] : []),
      { label: 'Download this page', click: () => beginExport(String(index + 1)) },
      { label: p.reviewed ? 'Mark pending review' : 'Mark as reviewed', click: () => editor.editPage(p.id, pg => ({ ...pg, reviewed: !pg.reviewed })) },
      ...(pages.length > 1 ? [{ label: 'Delete page', click: () => editor.change(s => ({ ...s, pages: s.pages.filter(pg => pg.id !== p.id) })) }] : []),
    ] })
  }

  async function runExport(choice: ExportChoice) {
    if (abortExport.current) return
    const controller = new AbortController(); abortExport.current = controller; setProgress([0, choice.pages.length])
    if (choice.sanitized) showToast('Creating a sanitized PDF locally…')
    try {
      const options = { ...choice, signal: controller.signal, progress: (n: number, total: number) => setProgress([n, total]) }
      if (choice.groups) {
        const { exportPdfArchive } = await import('./core/pdfArchive')
        const archive = await exportPdfArchive(sources, choice.groups, options)
        controller.signal.throwIfAborted()
        download(choice.name, archive, 'application/zip')
        closeDialog(); showToast(`Downloaded ${choice.groups.length} PDFs in a ZIP.`)
        return
      }
      const bytes = await exportPdf(sources, options)
      controller.signal.throwIfAborted()
      download(choice.name, bytes, 'application/pdf'); closeDialog(); showToast('PDF downloaded.')
    } catch (error) { if (controller.signal.aborted) showToast('Export canceled.'); else report(error) }
    finally { abortExport.current = undefined; setProgress(undefined) }
  }
  function projectSave() {
    try { saveProject(name, sources, sheet, assets.filter(a => pages.some(p => p.items.some(i => i.src === a.src)))); editor.savePoint(); closeDialog(); showToast('Editable project downloaded.') } catch (error) { report(error) }
  }
  async function deviceToggle(enable: boolean) {
    try {
      if (enable) { await saveDevice({ assets: assets.filter(a => a.kind !== 'image'), presets, dark }); localStorage.setItem('mou-studio-device-consent', 'yes'); setRemember(true) }
      else { setRemember(false); localStorage.removeItem('mou-studio-device-consent'); await eraseDevice() }
    } catch (error) { report(error) }
  }

  function navigateHit(values: Hit[], index: number) {
    if (!values.length) { setHit(-1); return }
    const n = (index + values.length) % values.length
    setHit(n); go(pages.findIndex(p => p.id === values[n].page))
  }
  async function runSearch() {
    const term = query.trim().toLowerCase()
    if (!term) return
    const running = ++searchingId.current; setSearching(true); setMatches([]); setHit(-1)
    const results: Hit[] = []
    try {
      for (const p of pages) {
        if (searchingId.current !== running) return
        const items = await textHits(await getProxy(p, sources))
        const haystack = items.map(i => i.text).join(' ').toLowerCase()
        let cursor = -1
        const positions = items.map(i => (cursor += i.text.length + 1))
        let from = 0
        for (let start = haystack.indexOf(term, from); start !== -1; start = haystack.indexOf(term, from)) {
          const first = positions.findIndex(pos => pos >= start), last = positions.findIndex(pos => pos >= start + term.length - 1)
          if (first >= 0 && last >= first) { const area = bounds(items.slice(first, last + 1)); results.push({ ...items[first], ...area, page: p.id }) }
          from = start + term.length
        }
      }
      if (searchingId.current === running) { setMatches(results); navigateHit(results, 0); if (!results.length) showToast('No matching searchable text found.') }
    } catch (error) { if (searchingId.current === running) report(error) }
    finally { if (searchingId.current === running) setSearching(false) }
  }
  function showSearch() { setSearchOpen(true); requestAnimationFrame(() => searchInput.current?.focus()) }
  function dismissSearch() { searchingId.current++; setSearchOpen(false); setSearching(false); setMatches([]); setHit(-1) }

  function scrollPages() {
    if (!continuous || scrollFrame.current) return
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = 0
      const area = workspace.current
      const frames = area?.querySelector('.page-deck')?.children
      if (!area || !frames?.length) return
      // A thumbnail or page-number jump remains on its target until the reader scrolls again.
      if (navigationScrollTop.current === area.scrollTop) return
      navigationScrollTop.current = undefined
      const center = area.getBoundingClientRect().top + area.clientHeight / 2
      let first = 0, last = frames.length - 1
      while (first < last) {
        const middle = Math.floor((first + last) / 2)
        if (frames[middle].getBoundingClientRect().bottom < center) first = middle + 1
        else last = middle
      }
      const id = (frames[first] as HTMLElement).dataset.pageId
      if (id) activate(id)
    })
  }

  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      const target = e.target as HTMLElement
      if (target.closest('input, textarea, select, [contenteditable]') || dialog || confirm || loading) return
      const cmd = e.metaKey || e.ctrlKey, key = e.key.toLowerCase()
      if (cmd && key === 'o') { e.preventDefault(); openPicker() }
      else if (utilityStart) return
      else if (cmd && key === 's') { e.preventDefault(); beginExport() }
      else if (cmd && key === 'f' && page) { e.preventDefault(); showSearch() }
      else if (cmd && key === 'z') { e.preventDefault(); if (e.shiftKey) editor.redo(); else editor.undo() }
      else if (cmd && key === 'y') { e.preventDefault(); editor.redo() }
      else if (cmd && key === 'a' && page) { e.preventDefault(); setEditor({ selected: page.items.map(i => i.id), tool: 'select' }); showProperties() }
      else if (cmd && key === 'c' && selection.length) { e.preventDefault(); objectAction('copy') }
      else if (cmd && key === 'v' && page && clipboard.current.length) { e.preventDefault(); objectAction('duplicate', clipboard.current) }
      else if (cmd && key === 'd' && selection.length) { e.preventDefault(); objectAction('duplicate') }
      else if (key === 'escape') {
        if (compact && (left || right)) { closeWorkspacePanels(); return }
        setMenu(undefined); setPlacement(undefined); setEyedropper(undefined); setEditor({ selected: [], tool: 'select' })
      }
      else if (['delete', 'backspace'].includes(key) && selection.length) { e.preventDefault(); objectAction('delete') }
      else if (key.startsWith('arrow') && selection.length && page) { e.preventDefault(); const offset = e.shiftKey ? 10 : 1; updateItems(page, selection.filter(i => !i.locked).map(i => ({ ...i, x: i.x + (key === 'arrowleft' ? -offset : key === 'arrowright' ? offset : 0), y: i.y + (key === 'arrowup' ? -offset : key === 'arrowdown' ? offset : 0) }))) }
      else if (!cmd && !e.altKey) { const next = ({ v: 'select', t: 'text', s: 'signature', h: 'highlight', w: 'whiteout' } as Record<string, Tool>)[key]; if (next) choose(next); if (key === '?') setDialog('help') }
    }
    window.addEventListener('keydown', shortcuts)
    return () => window.removeEventListener('keydown', shortcuts)
  })

  const shown = continuous ? pages : page ? [page] : []
  return <div className={`app-shell${page ? '' : ' editor-empty'}${utilityStart ? ' utility-start' : ''}`} ref={app} onClick={() => { if (menu) setMenu(undefined) }} onDragEnter={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); dragDepth.current++; setDragging(true) } }} onDragLeave={() => { if (dragDepth.current > 0 && --dragDepth.current === 0) setDragging(false) }} onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault() }} onDrop={e => {
    const files = Array.from(e.dataTransfer.files)
    if (!files.length) return
    e.preventDefault(); setDragging(false); dragDepth.current = 0
    if (utilityStart) {
      if (launch === 'merge') mergeFiles(files)
      else if (launch === 'photos') createPhotoDocument(files)
      else if (files.length === 1) openFile(files[0], true)
      else showToast('Choose one PDF to split or extract pages.', true)
      return
    }
    if (files.length === 1) openFile(files[0])
    else if (files.every(file => /\.pdf$/i.test(file.name) || file.type === 'application/pdf')) mergeFiles(files, page?.id)
    else showToast('To merge several files, drop PDFs only.', true)
  }}>
    <Header name={name} dirty={dirty} canUndo={Boolean(editor.past.length)} canRedo={Boolean(editor.future.length)} open={openPicker} undo={editor.undo} redo={editor.redo} settings={() => setDialog('settings')} download={() => beginExport()} close={() => newDocument(resetWorkspace)} utilityStart={utilityStart} />
    {!utilityStart && <Toolbar active={tool} hasDocument={Boolean(page)} hasForm={Boolean(activeSource?.hasForm)} choose={choose} find={() => { if (compact) closeWorkspacePanels(); showSearch() }} fill={openForm} useShape={selectShapeTool} />}
    <div className={`editor-layout ${page ? '' : 'empty-layout'} ${left ? '' : 'left-collapsed'} ${right ? '' : 'right-collapsed'}`}>
      {compact && page && <div className="editor-mobile-document">
        <button type="button" aria-label={left ? 'Collapse pages' : 'Expand pages'} aria-controls="editor-pages" aria-expanded={left} onClick={() => left ? setLeft(false) : showPages()}><LayoutList size={16} /> Pages</button>
        <div className="editor-mobile-name" title={name}><span>{name}</span>{dirty && <i aria-label="Unsaved changes" />}</div>
        <button type="button" className={selection.length ? 'has-selection' : ''} aria-label={right ? 'Collapse inspector' : 'Expand inspector'} aria-controls="editor-properties" aria-expanded={right} onClick={() => right ? setRight(false) : showProperties()}><SlidersHorizontal size={16} /> Properties</button>
      </div>}
      {compact && page && (left || right) && <button type="button" className="editor-drawer-scrim" aria-label="Dismiss workspace panel" onClick={closeWorkspacePanels} />}
      <aside id="editor-pages" className="left-panel" aria-label="Pages"><div className="sidebar-title">{left ? <><span>Pages {pages.length > 0 && <small>{pages.length}</small>}</span><IconButton icon={PanelLeftClose} label={compact ? 'Close pages panel' : 'Collapse pages'} click={() => setLeft(false)} /></> : <IconButton icon={PanelLeftOpen} label="Expand pages" click={showPages} />}</div>
      {left && (pages.length ? <div className="pages-content"><ol className="thumbnails">{pages.map((p, n) => <Thumbnail page={p} sources={sources} key={p.id} index={n} active={p.id === active} onClick={() => { go(n); if (compact) setLeft(false) }} onMenu={e => { e.stopPropagation(); pageMenu(e, p, n) }} onReorder={movePage} />)}</ol><div className="page-actions"><IconButton icon={Plus} label="Add blank page" click={blank} /><IconButton icon={FilePlus2} label="Insert pages from another PDF" click={() => insertInput.current?.click()} /><IconButton icon={RotateCw} label="Rotate current page" click={() => page && editor.editPage(page.id, p => ({ ...p, rotation: (p.rotation + 90) % 360 }))} /><IconButton icon={Save} label="Save editable project" click={() => setDialog('save-project')} /></div></div> : <div className="empty-pages"><FileText size={23} strokeWidth={1.6} /><strong>No pages yet</strong><span>Open a PDF to see its pages.</span></div>)}</aside>
      <main className={`workspace ${page ? 'has-document' : 'no-document'} ${dragging ? 'file-drag' : ''}`} aria-label="PDF workspace" tabIndex={page ? 0 : undefined} inert={compact && Boolean(page) && (left || right)} ref={workspace} onScroll={scrollPages}>
        {!page ? <Welcome launch={launch} open={openPicker} project={() => projectInput.current?.click()} /> : <>
          {(searchOpen || signed || placement || eyedropper) && <div className="workspace-banners">
          {searchOpen && <form className="search-strip" onSubmit={e => { e.preventDefault(); void runSearch() }}><Search size={16} /><input ref={searchInput} aria-label="Search PDF text" placeholder="Search document text" value={query} onChange={e => setQuery(e.target.value)} /><button className="secondary">Find</button><span>{searching ? 'Searching…' : matches.length ? `${hit + 1} / ${matches.length}` : ''}</span><IconButton icon={ArrowUp} label="Previous match" disabled={!matches.length} click={() => navigateHit(matches, hit - 1)} /><IconButton icon={ArrowDown} label="Next match" disabled={!matches.length} click={() => navigateHit(matches, hit + 1)} /><IconButton icon={X} label="Close search" click={dismissSearch} /></form>}
          {signed && <p className="warning compact">A certificate-based signature was detected. Get approval before altering an executed agreement.</p>}
          {placement && <div className="placement-banner"><MousePointer2 size={15} aria-hidden="true" /><span role="status">Click a page to place the {placement.length > 1 ? 'selection' : placement[0]?.kind === 'signature' ? 'signature' : 'image'}.</span><button className="text-button" onClick={() => setPlacement(undefined)}>Cancel</button></div>}
          {eyedropper && <div className="placement-banner"><Pipette size={15} aria-hidden="true" /><span role="status">Click a page to sample its background.</span><button className="text-button" onClick={() => setEyedropper(undefined)}>Cancel</button></div>}</div>}
          <div className="page-deck">{shown.map((p, index) => <PageView key={p.id} page={p} number={continuous ? index + 1 : pageIndex + 1} sources={sources} scale={scale} active={p.id === active} tool={tool} selected={selected} snap={grid} grid={grid} shapeStyle={shapeStyle} search={matches[hit]?.page === p.id ? matches[hit] : undefined} placement={Boolean(placement)} sample={Boolean(eyedropper)} activate={() => activate(p.id)} select={ids => { setEditor({ selected: ids }); if (ids.length && !compact) showProperties() }} place={place} update={updateItems} textEdit={textEdit} editSourceText={editSourceText} onMenu={(e, i) => { e.preventDefault(); e.stopPropagation(); activate(p.id); const items = selection.some(x => x.id === i.id) ? selection : [i]; setEditor({ selected: items.map(x => x.id) }); setMenu({ x: e.clientX, y: e.clientY, entries: [['Copy','copy'],['Duplicate','duplicate'],['Bring to front','front'],['Send to back','back'],[i.locked ? 'Unlock' : 'Lock','lock'],['Delete','delete']].map(([label, action]) => ({ label, click: () => objectAction(action, items, p) })) }) }} />)}</div>
        </>}
        {loading && <div className="workspace-overlay" role="status"><span className="spinner" />{loading}</div>}
        {dragging && <div className="workspace-overlay drop-overlay"><FolderOpen size={32} /> {utilityStart ? 'Drop files here' : 'Drop to open document'}</div>}
      </main>
      <aside id="editor-properties" className="right-panel" aria-label="Inspector"><div className="sidebar-title">{right ? <><span>Properties</span><IconButton icon={PanelRightClose} label={compact ? 'Close properties panel' : 'Collapse inspector'} click={() => setRight(false)} /></> : <IconButton icon={PanelRightOpen} label="Expand inspector" click={showProperties} />}</div>
      {right && <Properties items={selection} patch={patchSelection} action={objectAction} copySignature={pages.length > 1 ? copySignatureToAllPages : undefined} apply={() => setDialog('apply')} help={() => setDialog('help')} sample={() => { setEditor({ tool: 'select' }); setEyedropper(selection[0]?.id) }} removeWhite={() => { const i = selection[0]; if (i?.src && page) void processImage(i.src, { white: true }).then(image => updateItems(page, [{ ...i, src: image.src }])).catch(report) }} textEdit={() => page && selection[0] && textEdit(page, selection[0])} />}</aside>
    </div>
    {page ? <footer className="statusbar"><span className="status-meta">{name && totals > 0 && <span className="status-size">{fileSize(totals)}</span>}</span><div className="status-navigation"><IconButton icon={ChevronLeft} label="Previous page" disabled={pageIndex <= 0} click={() => go(pageIndex - 1)} /><span><span className="status-page-label">Page</span> <input key={pageIndex} aria-label="Go to page" type="number" min={1} max={pages.length} defaultValue={pageIndex + 1} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={e => { if (Number.isFinite(e.target.valueAsNumber)) go(e.target.valueAsNumber - 1) }} /> / {pages.length}</span><IconButton icon={ChevronRight} label="Next page" disabled={pageIndex < 0 || pageIndex === pages.length - 1} click={() => go(pageIndex + 1)} /><span className="status-divider" /><IconButton icon={Minus} label="Zoom out" disabled={!page} click={() => setZoom(Math.max(.25, scale / 1.2))} /><span className="zoom-display"><select aria-label="Zoom" value="current" title={zoom === 'page' ? 'Fit page' : zoom === 'width' ? 'Fit width' : 'Zoom level'} onChange={e => setZoom(e.target.value === 'page' || e.target.value === 'width' ? e.target.value : Number(e.target.value))} disabled={!page}><option value="current" disabled>{page ? percent(scale) : '—'}</option><option value="page">Fit page</option><option value="width">Fit width</option><option value="1">Actual size</option><option value=".25">25%</option><option value=".5">50%</option><option value="1.5">150%</option><option value="2">200%</option><option value="4">400%</option></select><ChevronDown size={12} /></span><IconButton icon={Plus} label="Zoom in" disabled={!page} click={() => setZoom(Math.min(4, scale * 1.2))} /><span className="status-divider" /><IconButton icon={continuous ? Columns2 : LayoutList} label={continuous ? 'Single page view' : 'Continuous scrolling'} disabled={!page} click={togglePageView} /><IconButton icon={Maximize} label="Toggle fullscreen" click={() => { void (document.fullscreenElement ? document.exitFullscreen() : app.current?.requestFullscreen())?.catch(report) }} /></div><IconButton icon={CircleHelp} label="Help and shortcuts" click={() => setDialog('help')} /></footer>
      : <SiteFooter page="tool" compact action={utilityStart ? undefined : <IconButton icon={CircleHelp} label="Help and shortcuts" click={() => setDialog('help')} />} />}
    <input ref={pdfInput} aria-label="Open PDF file" type="file" accept={pdfFileTypes} hidden onChange={fileChange} />
    <input ref={projectInput} aria-label="Open project file" type="file" accept=".mouproject" hidden onChange={fileChange} />
    <input ref={insertInput} aria-label="Insert PDF file" type="file" accept={pdfFileTypes} multiple hidden onChange={e => { const files = takeFiles(e); if (page) mergeFiles(files, page.id) }} />
    <input ref={mergeInput} aria-label="Choose PDFs to merge" type="file" accept={pdfFileTypes} multiple hidden onChange={e => mergeFiles(takeFiles(e))} />
    <input ref={extractInput} aria-label="Choose a PDF to split" type="file" accept={pdfFileTypes} hidden onChange={e => fileChange(e, true)} />
    <input ref={photosInput} aria-label="Choose images to convert" type="file" accept={photoFileTypes} multiple hidden onChange={e => createPhotoDocument(takeFiles(e))} />
    {menu && <div role="menu" className="context-menu" style={{ left: Math.max(4, Math.min(window.innerWidth - 200, menu.x)), top: Math.max(4, Math.min(window.innerHeight - 40 - menu.entries.length * (compact ? 42 : 35), menu.y)) }}>{menu.entries.map(entry => <button role="menuitem" key={entry.label} onClick={() => { setMenu(undefined); entry.click() }}>{entry.label}</button>)}</div>}
    {(dialog === 'signature' || dialog === 'image') && <AssetLibrary key={dialog} initialKind={dialog} assets={assets} change={setAssets} close={closeDialog} canInsert={Boolean(page)} report={report} insert={asset => startPlacement([assetItem(asset, 0, 0)])} />}
    {formSource && <FormDialog key={formSource.id} source={formSource} close={closeDialog} apply={fillForm} />}
    {dialog === 'preset' && <PresetLibrary presets={presets} change={setPresets} selection={selection} assets={assets} canPlace={Boolean(page)} place={p => startPlacement(p.items)} close={closeDialog} report={report} />}
    {dialog === 'text' && text && <TextDialog item={text.item} quick={text.quick} close={closeDialog} save={saveText} />}
    {dialog === 'comment' && text && <CommentDialog initial={text.item.text ?? ''} close={closeDialog} save={value => void saveText({ ...text.item, text: value }).catch(report)} />}
    {dialog === 'export' && <ExportDialog name={name} pages={pages} initial={exportRange} signed={signed} close={closeDialog} run={choice => void runExport(choice)} progress={progress} cancel={() => abortExport.current?.abort()} />}
    {dialog === 'apply' && page && selection.length > 0 && <ApplyDialog page={page} pages={pages} items={selection} close={closeDialog} apply={layouts => { addPageCopies(layouts); closeDialog(); showToast(`Applied copies to ${layouts.length} ${layouts.length === 1 ? 'page' : 'pages'}.`) }} />}
    {dialog === 'save-project' && <Modal title="Save editable project" close={closeDialog}><p className="warning">Project files can contain the original unredacted document and sensitive signature or stamp images. Store them securely.</p><div className="dialog-footer"><button className="secondary" onClick={closeDialog}>Cancel</button><button className="primary" onClick={projectSave}><Save size={16} /> Save project</button></div></Modal>}
    {dialog === 'settings' && <Modal title="Settings" description="Configure this workspace and manage local data." close={closeDialog}>
      <div className="settings-options">
        <label className="checkbox"><input type="checkbox" checked={dark} onChange={e => setDark(e.target.checked)} /> Dark mode</label>
        <GridSwitch value={grid} click={() => setGrid(v => !v)} />
        <label className="checkbox"><input type="checkbox" checked={remember} disabled={!loadedSettings} onChange={e => void deviceToggle(e.target.checked)} /> Remember signatures and presets on this device</label>
        <p className="panel-copy">Device storage is optional. Documents and newly uploaded regular images stay in session memory.</p>
        <a href="../privacy/#analytics" className="panel-copy" target="_blank" rel="noopener noreferrer">Privacy choices</a>
        <a href="../report-problem/" className="panel-copy" target="_blank" rel="noopener noreferrer">Report a problem</a>
      </div>
      <div className="button-line flex-wrap">
        <button className="secondary" disabled={!name} onClick={() => { closeDialog(); newDocument(resetWorkspace) }}>Clear current document</button>
        <button className="secondary" disabled={!loadedSettings || !assets.length} title="Clear images, signatures, and stamps from the library" onClick={() => { setAssets([]); clearImages(); showToast('Image library cleared.') }}>Clear images</button>
        <button className="secondary" onClick={() => { closeDialog(); setConfirm({ title: 'Clear local application data?', message: 'This clears the active document, saved assets, presets and local preferences.', run: () => { resetWorkspace(); setAssets([]); setPresets([]); setDark(false); void deviceToggle(false) } }) }}><Trash2 size={15} /> Clear all data</button>
      </div>
      {name && <div className="dialog-footer">
        <button className="primary" onClick={() => setDialog('save-project')}><Save size={16} /> Save project</button>
      </div>}
    </Modal>}
    {dialog === 'help' && <Modal title="Help and shortcuts" close={closeDialog}>
      <ToolGuide tool="edit-pdf" />
      <section aria-labelledby="keyboard-shortcuts-heading">
        <h3 id="keyboard-shortcuts-heading">Keyboard shortcuts</h3>
        <div className="shortcut-list">{[['Open PDF','⌘/Ctrl O'],['Download PDF','⌘/Ctrl S'],['Find document text','⌘/Ctrl F'],['Undo / Redo','⌘/Ctrl Z / Shift Z'],['Copy / Paste','⌘/Ctrl C / V'],['Duplicate / Select all','⌘/Ctrl D / A'],['Delete / Deselect','Delete / Esc'],['Move selection','Arrow keys'],['Move faster','Shift + arrows'],['Select / Text / Signature','V / T / S'],['Highlight / Whiteout','H / W']].map(([label, key]) => <div key={label}><span>{label}</span><kbd>{key}</kbd></div>)}</div>
      </section>
      <div className="dialog-footer"><button className="secondary" onClick={() => setDialog('preset')}>Signing presets</button>{!page && <button className="secondary" onClick={() => { closeDialog(); blank() }}>Start with a blank page</button>}</div>
    </Modal>}
    {confirm && <Modal title={confirm.title} close={() => setConfirm(undefined)}><p>{confirm.message}</p><div className="dialog-footer"><button className="secondary" onClick={() => setConfirm(undefined)}>Cancel</button><button className="danger" onClick={() => { const run = confirm.run; setConfirm(undefined); run() }}>Continue</button></div></Modal>}
    {toast && <Toast event={toast} dismiss={() => setToast(undefined)} />}
  </div>
}
