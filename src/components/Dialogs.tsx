import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ArrowDownToLine, Crop, FileText, ImagePlus, PenLine, RotateCcw, ShieldAlert, Signature, Trash2, Upload, WandSparkles, X } from 'lucide-react'
import { bounds, dateFormats, dateText, fonts, isPermanent, itemAt, parsePages, uid, type Asset, type Box, type Item, type Page, type Preset } from '../core/model'
import { fromView, pageSize, rotatedPoint, toView } from '../core/coordinates'
import { download, validPreset } from '../core/files'
import { makeCanvas, processImage, readImage } from '../core/paint'
import { field, NumberField } from './Inspector'
import { IconButton } from './Chrome'

export function Modal({ title, description, close, children, wide = false, initialFocus }: { title: string; description?: string; close: () => void; children: ReactNode; wide?: boolean; initialFocus?: RefObject<HTMLElement | null> }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    initialFocus?.current?.focus()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className={`modal ${wide ? 'wide-modal' : ''}`} onCancel={e => { e.preventDefault(); close() }} aria-label={title}>
    <header className="modal-header"><div><h2>{title}</h2>{description && <p>{description}</p>}</div><IconButton icon={X} label="Close dialog" click={close} /></header><div className="modal-body">{children}</div>
  </dialog>
}

export function CommentDialog({ initial, close, save }: { initial: string; close: () => void; save: (text: string) => void }) {
  const [value, setValue] = useState(initial)
  return <Modal title={initial ? 'Edit comment' : 'Add comment'} close={close}>
    <form className="dialog-form" onSubmit={e => { e.preventDefault(); if (value.trim()) save(value.trim()) }}>
      {field('Comment', <textarea autoFocus value={value} rows={5} maxLength={50000} onChange={e => setValue(e.target.value)} />)}
      <div className="dialog-footer"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={!value.trim()}>Save comment</button></div>
    </form>
  </Modal>
}

export function TextDialog({ item, quick = false, close, save }: { item: Item; quick?: boolean; close: () => void; save: (i: Item) => void }) {
  const [draft, set] = useState(item)
  const replacementInput = useRef<HTMLInputElement>(null)
  const replace = item.original !== undefined
  function patch(changes: Partial<Item>) { set(i => ({ ...i, ...changes })) }
  const replacementMode = replace && field('Replacement mode', <select value={draft.permanent ? 'permanent' : 'visual'} onChange={e => patch({ permanent: e.target.value === 'permanent' })}><option value="visual">Visual replacement</option><option value="permanent">Permanent replacement</option></select>)
  const replacementNotice = draft.permanent ? 'Permanent replacement removes the original text by exporting pages as images.' : 'The original text may still be searchable in a standard PDF export.'
  const formatting = <div className="two-col">{field('Font', <select value={draft.font ?? 'Arial'} onChange={e => patch({ font: e.target.value })}>{fonts.map(f => <option key={f}>{f}</option>)}</select>)}<NumberField name="Font size (pt)" value={draft.size ?? 16} min={1} max={2000} step="any" change={size => patch({ size })} />{field('Text color', <input type="color" value={draft.color} onChange={e => patch({ color: e.target.value })} />)}{replace && field('Cover color', <input type="color" value={draft.background ?? '#ffffff'} onChange={e => patch({ background: e.target.value })} />)}</div>
  return <Modal title={quick ? 'Edit PDF text' : replace ? 'Replace PDF text' : item.kind === 'note' ? 'Review issue note' : item.kind === 'date' ? 'Add date' : 'Edit text'} close={close} initialFocus={quick ? replacementInput : undefined}>
    {/* NumberField validates edits on blur, including when the optional controls are collapsed. */}
    <form className="dialog-form" noValidate onSubmit={e => { e.preventDefault(); if (draft.text?.trim() || replace) save(draft) }}>
      {replace && !quick && <><div className="original-text"><strong>Original text</strong><span>{item.original || 'Manually selected area'}</span><small>Area {Math.round(item.w)} × {Math.round(item.h)} pt at {Math.round(item.x)}, {Math.round(item.y)} pt</small></div>
      {replacementMode}<p className="warning compact">{replacementNotice}</p></>}
      {item.kind === 'date' && field('Insert today’s date', <select value="" onChange={e => patch({ text: dateText(new Date(), e.target.value) })}><option value="" disabled>Choose a date format</option>{dateFormats.map(format => <option key={format}>{format}</option>)}</select>)}
      {quick ? <>
        {field('Replacement text', <input type="text" ref={replacementInput} onFocus={e => e.currentTarget.select()} value={draft.text ?? ''} maxLength={50000} onChange={e => patch({ text: e.target.value })} />)}
        <p className="warning compact">{replacementNotice}</p>
        <details className="text-edit-options"><summary>Formatting and replacement mode</summary>{replacementMode}{formatting}</details>
      </> : <>
        {field(replace ? 'Replacement text' : 'Text', <textarea autoFocus value={draft.text ?? ''} rows={4} maxLength={50000} onChange={e => patch({ text: e.target.value })} onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') e.currentTarget.form?.requestSubmit() }} placeholder="Type here…" />)}
        {formatting}
      </>}
      <div className="dialog-footer"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={!draft.text?.trim() && !replace}>Save text</button></div>
    </form>
  </Modal>
}

function DrawSignature({ onSave }: { onSave: (src: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), down = useRef(false)
  const [ink, setInk] = useState(false)
  function coordinates(event: React.PointerEvent<HTMLCanvasElement>) {
    const el = event.currentTarget, rect = el.getBoundingClientRect()
    return [(event.clientX - rect.left) * el.width / rect.width, (event.clientY - rect.top) * el.height / rect.height] as const
  }
  return <div className="draw-area"><canvas aria-label="Draw a signature" ref={canvas} width={900} height={280} onPointerDown={e => { const ctx = e.currentTarget.getContext('2d')!; e.currentTarget.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...coordinates(e)); ctx.strokeStyle = '#142743'; ctx.lineWidth = 5; ctx.lineCap = 'round'; down.current = true }} onPointerMove={e => { if (!down.current) return; const ctx = e.currentTarget.getContext('2d')!; ctx.lineTo(...coordinates(e)); ctx.stroke(); setInk(true) }} onPointerUp={() => { down.current = false }} onPointerCancel={() => { down.current = false }} /><div className="button-line justify"><button className="text-button" onClick={() => { canvas.current!.getContext('2d')!.clearRect(0, 0, 900, 280); setInk(false) }}><RotateCcw size={15} /> Clear</button><button className="primary" disabled={!ink} onClick={() => onSave(canvas.current!.toDataURL('image/png'))}>Use drawing</button></div></div>
}

export function AssetLibrary({ initialKind, assets, change, close, insert, canInsert, report }: { initialKind: 'image' | 'signature'; assets: Asset[]; change: (assets: Asset[]) => void; close: () => void; insert: (asset: Asset) => void; canInsert: boolean; report: (e: unknown) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState(initialKind)
  const [editing, setEditing] = useState<Asset>()
  const [drawing, setDrawing] = useState(false), [processing, setProcessing] = useState(false), [detail, setDetail] = useState(4096)
  async function upload(file?: File, src?: string) {
    setProcessing(true)
    try {
      const image = src ? await processImage(src, { crop: true }) : file ? await readImage(file) : undefined
      if (!image) return
      const w = editing?.w ?? 132
      setEditing({ id: editing?.id ?? uid(), kind: editing?.kind ?? kind, label: editing?.label ?? file?.name.replace(/\.[^.]+$/, '') ?? 'Drawn signature', name: editing?.name ?? '', designation: editing?.designation ?? '', src: image.src, w, h: w * image.h / image.w, opacity: editing?.opacity ?? 1 })
      setDrawing(false)
    } catch (e) { report(e) } finally { setProcessing(false) }
  }
  async function adjust(options: { white?: boolean; crop?: boolean; max?: number }) {
    if (!editing) return
    setProcessing(true)
    try {
      const image = await processImage(editing.src, options)
      setEditing({ ...editing, src: image.src, h: editing.w * image.h / image.w })
    } catch (e) { report(e) } finally { setProcessing(false) }
  }
  const Icon = kind === 'signature' ? Signature : ImagePlus
  const choices = assets.filter(a => kind === 'signature' ? a.kind === 'signature' : a.kind !== 'signature')
  function save() { if (editing?.label.trim()) { change([...assets.filter(a => a.id !== editing.id), editing]); setEditing(undefined) } }
  return <Modal title="Image library" description="Upload and place images or signatures." wide close={close}>
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" hidden onChange={e => { void upload(e.target.files?.[0]); e.currentTarget.value = '' }} />
    <div className="dialog-form">
      {field('Image type', <select value={kind} disabled={Boolean(editing) || drawing || processing} onChange={e => setKind(e.target.value === 'signature' ? 'signature' : 'image')}><option value="image">Image</option><option value="signature">Signature</option></select>)}
      {kind === 'signature' && <p className="panel-copy">Only upload signatures you are authorized to apply. Signatures are placed as images.</p>}
      <div className="button-line library-buttons"><button className="primary" disabled={processing} onClick={() => input.current?.click()}><Upload size={16} /> {editing ? 'Replace image' : `Upload ${kind}`}</button>{kind === 'signature' && <button className="secondary" disabled={processing} onClick={() => setDrawing(v => !v)}><PenLine size={16} /> Draw signature</button>}</div>
    </div>
    {drawing && <DrawSignature onSave={src => void upload(undefined, src)} />}
    {editing ? <div className="asset-editor">
      <div className="asset-preview"><img src={editing.src} alt="Asset preview" style={{ opacity: editing.opacity }} /></div>
      <div className="button-line flex-wrap"><button className="secondary" disabled={processing} onClick={() => void adjust({ crop: true })}><Crop size={15} /> Auto-crop margins</button><button className="secondary" disabled={processing} onClick={() => void adjust({ white: true })}><WandSparkles size={15} /> Remove white</button></div>
      {field('Label', <input value={editing.label} maxLength={160} onChange={e => setEditing({ ...editing, label: e.target.value })} />)}
      {kind === 'signature' && <div className="two-col">{field('Authorized person', <input value={editing.name} maxLength={160} onChange={e => setEditing({ ...editing, name: e.target.value })} />)}{field('Designation', <input value={editing.designation} maxLength={160} onChange={e => setEditing({ ...editing, designation: e.target.value })} />)}</div>}
      <div className="two-col"><NumberField name="Default width (pt)" value={editing.w} min={5} max={2000} change={w => setEditing({ ...editing, w })} /><NumberField name="Default height (pt)" value={editing.h} min={5} max={2000} change={h => setEditing({ ...editing, h })} /><NumberField name="Opacity (%)" value={editing.opacity * 100} min={0} max={100} change={v => setEditing({ ...editing, opacity: v / 100 })} />{field('Maximum image size', <select value={detail} onChange={e => { const max = Number(e.target.value); setDetail(max); void adjust({ max }) }}><option value={4096}>4096 px</option><option value={2048}>2048 px</option><option value={1024}>1024 px</option><option value={512}>512 px</option></select>)}</div>
      <div className="button-line justify"><button className="secondary" onClick={() => setEditing(undefined)}>Cancel edit</button><button className="primary" disabled={!editing.label.trim() || processing} onClick={save}>Save {kind}</button></div>
    </div> : choices.length ? <div className="asset-list">{choices.map(a => <div className="asset-row" key={a.id}><img src={a.src} alt="" /><div><strong>{a.label}</strong><small>{a.name || `${Math.round(a.w)} × ${Math.round(a.h)} pt`}</small></div><button className="text-button" onClick={() => setEditing(a)}>Edit</button><IconButton icon={Trash2} label={`Delete ${a.label}`} click={() => change(assets.filter(x => x.id !== a.id))} />{canInsert && <button className="primary" onClick={() => insert(a)}>Place</button>}</div>)}</div> : <div className="empty-library"><Icon size={26} /><strong>No {kind === 'image' ? 'images' : `${kind}s`} yet</strong><span>Upload a PNG, JPEG or WEBP file to get started.</span></div>}
  </Modal>
}

export function PresetLibrary({ presets, change, selection, assets, place, canPlace, close, report }: { presets: Preset[]; change: (presets: Preset[]) => void; selection: Item[]; assets: Asset[]; place: (preset: Preset) => void; canPlace: boolean; close: () => void; report: (error: unknown) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(''), [signature, setSignature] = useState(''), [stamp, setStamp] = useState(''), [fields, setFields] = useState({ person: '', designation: '', company: '', date: dateText(), place: '' })
  const [fromSelection, setFromSelection] = useState(Boolean(selection.length)), [warning, setWarning] = useState(false)
  function create() {
    const items: Item[] = []
    if (fromSelection && selection.length) {
      const origin = bounds(selection)
      items.push(...selection.filter(i => !isPermanent(i)).map(i => ({ ...i, id: uid(), x: i.x - origin.x, y: i.y - origin.y, group: undefined, locked: false })))
    } else {
      const a = assets.find(x => x.id === signature), b = assets.find(x => x.id === stamp)
      if (a) items.push(assetItem(a, 0, 0))
      if (b) items.push(assetItem(b, a ? a.w + 14 : 0, 0))
      let y = Math.max(a?.h ?? 0, b?.h ?? 0) + 8
      Object.entries(fields).forEach(([key, value]) => { if (value.trim()) { const label = key === 'person' ? 'Name' : key[0].toUpperCase() + key.slice(1); items.push(itemAt('text', { x: 0, y }, { w: 285, h: 20, size: 12, text: `${label}: ${value.trim()}` })); y += 22 } })
    }
    if (!items.length) { report('Add at least one asset or field to the preset.'); return }
    change([...presets, { name: name.trim(), id: uid(), items }]); setName('')
  }
  return <Modal title="Signing presets" description="Save reusable arrangements of signatures, stamps and signatory details." close={close} wide>
    <div className="button-line flex-wrap"><button className="secondary" onClick={() => input.current?.click()}><Upload size={15} /> Import JSON</button><button className="secondary" disabled={!presets.length} onClick={() => setWarning(v => !v)}><ArrowDownToLine size={15} /> Export JSON</button></div>
    {warning && <div className="warning"><p>Preset files may contain sensitive signature and stamp images.</p><button className="secondary" onClick={() => { download('PDF-Editor-Presets.json', JSON.stringify({ type: 'mou-studio-presets', version: 1, presets }), 'application/json'); setWarning(false) }}>Export sensitive preset file</button></div>}
    <input ref={input} type="file" accept=".json" hidden onChange={async e => { const file = e.target.files?.[0]; e.currentTarget.value = ''; if (!file) return; try { if (file.size > 90_000_000) throw new Error('The preset file is too large.'); const data = JSON.parse(await file.text()); if (data.type !== 'mou-studio-presets' || data.version !== 1 || !Array.isArray(data.presets) || data.presets.length > 100 || !data.presets.every(validPreset)) throw new Error('This is not a valid PDF Editor preset file.'); change([...presets, ...data.presets.map((p: Preset) => ({ ...p, id: uid() }))]) } catch (error) { report(error) } }} />
    <div className="asset-list">{presets.map(p => <div className="asset-row" key={p.id}><span className="asset-type"><PenLine size={20} /></span><div><strong>{p.name}</strong><small>{p.items.length} elements</small></div><IconButton icon={Trash2} label={`Delete ${p.name}`} click={() => change(presets.filter(x => x.id !== p.id))} />{canPlace && <button className="primary" onClick={() => place(p)}>Place</button>}</div>)}</div>
    <form className="dialog-form preset-form" onSubmit={e => { e.preventDefault(); if (name.trim()) create() }}><h3>Create preset</h3>{field('Preset name', <input required value={name} maxLength={160} onChange={e => setName(e.target.value)} />)}{selection.length > 0 && <label className="checkbox"><input type="checkbox" checked={fromSelection} onChange={e => setFromSelection(e.target.checked)} /> Use selected page elements</label>}
      {!fromSelection && <div className="two-col">{field('Signature', <select value={signature} onChange={e => { setSignature(e.target.value); const asset = assets.find(a => a.id === e.target.value); if (asset) setFields(f => ({ ...f, person: f.person || asset.name, designation: f.designation || asset.designation })) }}><option value="">None</option>{assets.filter(a => a.kind === 'signature').map(a => <option key={a.id} value={a.id}>{a.label}</option>)}</select>)}{field('Company stamp', <select value={stamp} onChange={e => setStamp(e.target.value)}><option value="">None</option>{assets.filter(a => a.kind !== 'signature').map(a => <option key={a.id} value={a.id}>{a.label}</option>)}</select>)}{Object.entries(fields).map(([key, value]) => <div key={key}>{field(key === 'person' ? 'Authorized person' : key[0].toUpperCase() + key.slice(1), <input value={value} onChange={e => setFields({ ...fields, [key]: e.target.value })} />)}</div>)}</div>}
      <button className="primary" disabled={!name.trim()}>Save preset</button></form>
  </Modal>
}

export const assetItem = (a: Asset, x: number, y: number) => itemAt(a.kind, { x, y }, { src: a.src, w: a.w, h: a.h, aspect: true, opacity: a.opacity })

export type ExportChoice = { name: string; pages: Page[]; groups?: Page[][]; sanitized: boolean; includeReview: boolean; dpi: number; quality: number }
export function ExportDialog({ name, pages, initial, signed, close, run, progress, cancel }: { name: string; pages: Page[]; initial?: string; signed: boolean; close: () => void; run: (choice: ExportChoice) => void; progress?: [number, number]; cancel: () => void }) {
  const [range, setRange] = useState(initial ?? '')
  const [mode, setMode] = useState(initial === undefined ? 'all' : 'some')
  const [format, setFormat] = useState('standard'), [dpi, setDpi] = useState(200), [quality, setQuality] = useState(1), [review, setReview] = useState(false), [confirm, setConfirm] = useState(false), [approved, setApproved] = useState(false)
  const signedByImage = pages.some(page => page.items.some(item => item.kind === 'signature' || item.kind === 'stamp'))
  const [filename, setFilename] = useState(`${name.replace(/\.pdf$/i, '')}_${signedByImage ? 'Signed' : 'Edited'}.pdf`)
  const split = mode === 'split'
  const extension = split ? '.zip' : '.pdf'
  const outputName = filename.trim().replace(/\.(?:pdf|zip)$/i, '')
  let selected: Page[] = [], groups: Page[][] | undefined, error = ''
  try {
    if (split) {
      const ranges = range.split(',')
      if (ranges.length < 2) throw new Error('Enter at least two groups, such as 1–2, 3.')
      groups = ranges.map(group => parsePages(group, pages.length).map(i => pages[i]))
      selected = groups.flat()
      if (new Set(selected).size !== selected.length) throw new Error('Use each page in only one group.')
    } else {
      selected = mode === 'some' ? parsePages(range, pages.length).map(i => pages[i]) : pages
    }
  } catch (e) { error = (e as Error).message }
  const redactions = selected.some(p => p.items.some(isPermanent)), sanitized = redactions || format === 'sanitized'
  const hasComments = selected.some(p => p.items.some(item => item.kind === 'comment'))
  const disabled = Boolean(progress || error || !outputName || (sanitized && !confirm) || (signed && !approved))
  return <Modal title="Download PDF" description="Create a new PDF file on your device." close={progress ? cancel : close}>
    <form className="dialog-form" onSubmit={e => { e.preventDefault(); if (!disabled && selected.length) run({ name: outputName + extension, pages: selected, groups, sanitized, includeReview: review, dpi, quality }) }}>
      <fieldset className="inspector-fields" disabled={Boolean(progress)}>
      {field('File name', <input required value={filename} maxLength={220} onChange={e => setFilename(e.target.value)} />)}
      {field('Pages', <select aria-label="Pages" value={mode} onChange={e => {
        const nextMode = e.target.value
        setMode(nextMode)
        setFilename(value => value.replace(/\.(?:pdf|zip)$/i, '') + (nextMode === 'split' ? '.zip' : '.pdf'))
        setConfirm(false)
      }}><option value="all">All pages</option><option value="some">Selected pages (one PDF)</option>{pages.length > 1 && <option value="split">Split into multiple PDFs (ZIP)</option>}</select>)}
      {mode !== 'all' && field(split ? 'Page groups' : 'Page numbers', <input placeholder={split ? '1–2, 3' : '1, 3, 5–8'} value={range} maxLength={12000} onChange={e => { setRange(e.target.value); setConfirm(false) }} />)}
      {split && <p className="panel-copy">Separate groups with commas. Each group becomes its own PDF.</p>}
      {error && range.trim() && <p className="error-text" role="alert">{error}</p>}
      {field('PDF format', <select value={sanitized ? 'sanitized' : 'standard'} disabled={redactions} onChange={e => { setFormat(e.target.value); setConfirm(false) }}><option value="standard">Standard PDF</option><option value="sanitized">Sanitized PDF</option></select>)}
      {sanitized && <><div className="warning"><ShieldAlert size={18} /><span>{redactions ? 'Marked redactions require sanitized export. ' : ''}Pages are rebuilt as images. Searchable text, links, forms and digital signatures will be lost. File size may increase.</span></div><div className="two-col">{field('Resolution', <select value={dpi} onChange={e => setDpi(Number(e.target.value))}>{[150, 200, 300].map(v => <option key={v} value={v}>{v} DPI</option>)}</select>)}{field('Image quality', <select value={quality} onChange={e => setQuality(Number(e.target.value))}><option value={1}>Lossless PNG</option><option value={.92}>High (JPEG)</option><option value={.75}>Smaller (JPEG)</option></select>)}</div><label className="checkbox"><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} /> I confirm sanitized export</label></>}
      {signed && <label className="checkbox warning"><input type="checkbox" checked={approved} onChange={e => setApproved(e.target.checked)} /> I have approval to export this signed agreement. Its original digital signature will be invalidated or removed.</label>}
      {sanitized && hasComments && <p className="warning compact">Sanitized export omits comments. Save an editable project to keep them.</p>}
      <label className="checkbox"><input type="checkbox" checked={review} onChange={e => setReview(e.target.checked)} /> Include review annotations</label>
      </fieldset>
      {progress && <div className="export-progress"><span>Exporting {progress[0]} of {progress[1]} pages</span><progress value={progress[0]} max={progress[1]} /></div>}
      <div className="dialog-footer"><button className="secondary" type="button" onClick={progress ? cancel : close}>Cancel</button><button className="primary" disabled={disabled}><ArrowDownToLine size={16} /> {split ? 'Download ZIP' : 'Download PDF'}</button></div>
    </form>
  </Modal>
}

const positions = [['same','Same relative position'],['bl','Bottom left'],['bc','Bottom center'],['br','Bottom right'],['tl','Top left'],['tr','Top right']]
export function batchLayout(items: Item[], source: Page, dest: Page, position: string, margin: number) {
  const from = pageSize(source.w, source.h, source.rotation), to = pageSize(dest.w, dest.h, dest.rotation)
  const displayed = (x: number, y: number) => toView({ x, y }, source.w, source.h, source.rotation)
  const visible = bounds(items.flatMap(i => [{ x: 0, y: 0 }, { x: i.w, y: 0 }, { x: 0, y: i.h }, { x: i.w, y: i.h }].map(pt => {
    const rotated = rotatedPoint(pt, i.angle)
    return { ...displayed(i.x + rotated.x, i.y + rotated.y), w: 0, h: 0 }
  })))
  const inset = Math.min(margin, (Math.min(to.w, to.h) - 1) / 2)
  const scale = Math.min(1, Math.max(1, to.w - 2 * inset) / Math.max(1, visible.w), Math.max(1, to.h - 2 * inset) / Math.max(1, visible.h))
  const w = visible.w * scale, h = visible.h * scale
  const x = position === 'same' ? Math.min(Math.max(0, to.w - w), Math.max(0, visible.x / from.w * to.w)) : position === 'bc' ? (to.w - w) / 2 : position.endsWith('r') ? to.w - w - inset : inset
  const y = position === 'same' ? Math.min(Math.max(0, to.h - h), Math.max(0, visible.y / from.h * to.h)) : position.startsWith('b') ? to.h - h - inset : inset
  const result = items.map(item => {
    // Convert the item's anchor to displayed coordinates, then invert the destination viewport.
    const anchor = displayed(item.x, item.y)
    const p = fromView({ x: x + (anchor.x - visible.x) * scale, y: y + (anchor.y - visible.y) * scale }, dest.w, dest.h, dest.rotation)
    return { ...item, ...p, w: item.w * scale, h: item.h * scale, size: item.size ? item.size * scale : undefined, baseline: item.baseline === undefined ? undefined : item.baseline * scale, angle: (item.angle + source.rotation - dest.rotation) % 360 }
  })
  return { items: result, area: { x, y, w, h }, to }
}

export function ApplyDialog({ page, pages, items, close, apply }: { page: Page; pages: Page[]; items: Item[]; close: () => void; apply: (layouts: { id: string; items: Item[] }[]) => void }) {
  const [range, setRange] = useState('all'), [custom, setCustom] = useState(''), [pos, setPos] = useState('same'), [margin, setMargin] = useState(24)
  let indexes = pages.map((_, i) => i), error = ''
  try {
    if (range === 'custom') indexes = parsePages(custom, pages.length)
    if (range === 'current') indexes = [pages.indexOf(page)]
    if (range === 'first') indexes = [0]
    if (range === 'last') indexes = [pages.length - 1]
    if (range === 'odd' || range === 'even') indexes = indexes.filter(i => i % 2 === (range === 'odd' ? 0 : 1))
  } catch (e) { error = (e as Error).message; indexes = [] }
  const preview = indexes.length ? batchLayout(items, page, pages[indexes[0]], pos, margin) : undefined
  function style(area: Box, size: { w: number; h: number }) { return { left: `${area.x / size.w * 100}%`, top: `${area.y / size.h * 100}%`, width: `${area.w / size.w * 100}%`, height: `${area.h / size.h * 100}%` } }
  return <Modal title="Apply to pages" description="Preview where copies of the selection will appear." close={close}><div className="dialog-form">
    {field('Target pages', <select value={range} onChange={e => setRange(e.target.value)}>{[['all','All pages'],['current','Current page'],['first','First page'],['last','Last page'],['odd','Odd pages'],['even','Even pages'],['custom','Custom pages']].map(([v, t]) => <option value={v} key={v}>{t}</option>)}</select>)}{range === 'custom' && field('Custom pages', <input value={custom} placeholder="1, 3, 5–8" onChange={e => setCustom(e.target.value)} />)}{error && <p className="error-text">{error}</p>}
    <div className="two-col">{field('Placement', <select value={pos} onChange={e => setPos(e.target.value)}>{positions.map(([v,t]) => <option key={v} value={v}>{t}</option>)}</select>)}<NumberField name="Margin (pt)" min={0} max={200} value={margin} change={setMargin} /></div>
    {preview && <div className="batch-preview"><div className="batch-page" style={{ width: Math.max(50, Math.min(134, 120 * preview.to.w / preview.to.h)), aspectRatio: preview.to.w / preview.to.h }}><FileText size={20} /><div style={style(preview.area, preview.to)} /></div><span>Preview on page {indexes[0] + 1}<br />{indexes.length} {indexes.length === 1 ? 'page' : 'pages'} selected</span></div>}
    <div className="dialog-footer"><button className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={!indexes.length} onClick={() => apply(indexes.map(i => ({ id: pages[i].id, items: batchLayout(items, page, pages[i], pos, margin).items })))}>Apply copies</button></div>
  </div></Modal>
}
