import { useState, type ReactNode } from 'react'
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Check, Copy, Eye, Grid3X3, Group, Layers, Lock, LockOpen, Pipette, Plus, Trash2, Ungroup } from 'lucide-react'
import { dateText, fonts, isPermanent, isText, uid, type Item, type Page, type Profile, type Sheet } from '../core/model'
import { useEditor } from '../core/store'
import { EmptyProperties, IconButton } from './Chrome'

export const field = (name: string, control: ReactNode) => <label className="field"><span>{name}</span>{control}</label>
export function NumberField({ name, value, min, max, step = 1, change }: { name: string; value: number; min: number; max: number; step?: number; change: (v: number) => void }) {
  return field(name, <input type="number" key={`${name}-${value}`} defaultValue={Number(value.toFixed(2))} min={min} max={max} step={step} onBlur={e => { const updated = e.currentTarget.valueAsNumber; if (Number.isFinite(updated) && updated !== Number(value.toFixed(2))) change(Math.max(min, Math.min(max, updated))) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />)
}

export function Properties({ items, patch, action, help, apply, sample, removeWhite, textEdit }: { items: Item[]; patch: (p: Partial<Item>) => void; action: (action: string) => void; help: () => void; apply: () => void; sample: () => void; removeWhite: () => void; textEdit: () => void }) {
  const i = items[0]
  if (!i) return <EmptyProperties help={help} />
  const multi = items.length > 1, text = isText(i), image = Boolean(i.src)
  return <div className="panel-body properties-body">
    <div className="selection-chip"><Layers size={15} />{multi ? `${items.length} elements selected` : i.permanent ? 'Permanent replacement' : i.kind === 'redact' ? 'Permanent redaction' : i.kind === 'text' && i.original !== undefined ? 'Visual replacement' : `${i.kind[0].toUpperCase()}${i.kind.slice(1)}`}</div>
    {!multi && i.kind === 'whiteout' && <p className="warning compact">Whiteout only hides underlying PDF content.</p>}
    {!multi && isPermanent(i) && <p className="warning compact">This page requires sanitized export.</p>}
    <fieldset disabled={items.some(item => item.locked)} className="inspector-fields">
      {!multi && text && <><button className="secondary wide" onClick={textEdit}>Edit text</button>
        {field('Font family', <select value={i.font ?? 'Arial'} onChange={e => patch({ font: e.target.value })}>{fonts.map(f => <option key={f}>{f}</option>)}</select>)}
        <div className="two-col"><NumberField name="Font size" value={i.size ?? 16} min={4} max={400} change={size => patch({ size })} /><NumberField name="Line spacing" value={i.lineHeight ?? 1.25} min={.5} max={5} step={.05} change={lineHeight => patch({ lineHeight })} /></div>
        <div className="button-line justify">{(['bold', 'italic', 'underline'] as const).map((key, n) => <button key={key} className={`mini-toggle ${i[key] ? 'selected' : ''} fmt-${key}`} title={key} aria-label={key} aria-pressed={Boolean(i[key])} onClick={() => patch({ [key]: !i[key] })}>{['B', 'I', 'U'][n]}</button>)}<IconButton icon={AlignLeft} label="Align text left" click={() => patch({ align: 'left' })} /><IconButton icon={AlignCenter} label="Align text center" click={() => patch({ align: 'center' })} /><IconButton icon={AlignRight} label="Align text right" click={() => patch({ align: 'right' })} /></div>
        <div className="two-col"><NumberField name="Letter spacing" value={i.letterSpacing ?? 0} min={-8} max={40} step={.1} change={letterSpacing => patch({ letterSpacing })} />{field('Text color', <input type="color" value={i.color} onChange={e => patch({ color: e.target.value })} />)}</div>
        <div className="button-line">{field('Background', <input type="color" value={i.background ?? '#ffffff'} onChange={e => patch({ background: e.target.value })} />)}<button className="text-button" onClick={() => patch({ background: undefined })}>Transparent</button></div>
      </>}
      {!multi && !text && !image && <div className="button-line">{field('Color', <input type="color" value={i.color} onChange={e => patch({ color: e.target.value })} />)}{i.kind === 'whiteout' && <IconButton icon={Pipette} label="Sample page background" click={sample} />}</div>}
      {!multi && <><div className="two-col"><NumberField name="X (pt)" value={i.x} min={-20000} max={20000} change={x => patch({ x })} /><NumberField name="Y (pt)" value={i.y} min={-20000} max={20000} change={y => patch({ y })} /><NumberField name="Width (pt)" value={i.w} min={2} max={20000} change={w => patch(i.aspect ? { w, h: w * i.h / i.w } : { w })} /><NumberField name="Height (pt)" value={i.h} min={2} max={20000} change={h => patch(i.aspect ? { h, w: h * i.w / i.h } : { h })} /><NumberField name="Rotation (°)" value={i.angle} min={-360} max={360} change={angle => patch({ angle })} />{!isPermanent(i) && <NumberField name="Opacity (%)" value={i.opacity * 100} min={0} max={100} change={v => patch({ opacity: v / 100 })} />}</div>
      {image && <><label className="checkbox"><input type="checkbox" checked={i.aspect ?? false} onChange={e => patch({ aspect: e.target.checked })} /> Lock aspect ratio</label><button className="secondary wide" onClick={removeWhite}>Remove white background</button></>}
      {!isPermanent(i) && <label className="checkbox"><input type="checkbox" checked={i.review ?? false} onChange={e => patch({ review: e.target.checked })} /> Review annotation</label>}
      </>}
      {multi && <>{field('Align or distribute', <select value="" onChange={e => action(e.target.value)}><option value="" disabled>Choose alignment</option>{[['left','Align left'],['center','Align center'],['right','Align right'],['top','Align top'],['bottom','Align bottom'],['horizontal','Distribute horizontally'],['vertical','Distribute vertically']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>)}</>}
    </fieldset>
    <div className="inspector-actions"><IconButton icon={items.some(item => item.locked) ? LockOpen : Lock} label={items.some(item => item.locked) ? 'Unlock selection' : 'Lock selection'} click={() => action('lock')} /><IconButton icon={Copy} label="Duplicate selection" click={() => action('duplicate')} /><IconButton icon={ArrowUp} label="Bring forward" click={() => action('forward')} /><IconButton icon={ArrowDown} label="Send backward" click={() => action('backward')} /><IconButton icon={Group} label="Group selection" click={() => action('group')} disabled={!multi} /><IconButton icon={Ungroup} label="Ungroup selection" click={() => action('ungroup')} disabled={!items.some(item => item.group)} /><IconButton icon={Trash2} label="Delete selection" click={() => action('delete')} /></div>
    <button className="secondary wide" onClick={apply}>Apply to pages</button>
  </div>
}

export const dateFormats = ['DD/MM/YYYY', 'DD-MM-YYYY', 'DD MMM YYYY', 'DD Month YYYY', 'YYYY-MM-DD']
export function QuickFill({ profiles, current, setProfiles, setCurrent, insert, format, setFormat }: { profiles: Profile[]; current: string; setProfiles: (profiles: Profile[]) => void; setCurrent: (id: string) => void; insert: (text: string) => void; format: string; setFormat: (format: string) => void }) {
  const [adding, setAdding] = useState<'profile' | 'field'>(), [label, setLabel] = useState('')
  const profile = profiles.find(p => p.id === current) ?? profiles[0]
  const update = (fields: Profile['fields']) => setProfiles(profiles.map(p => p.id === profile.id ? { ...p, fields } : p))
  return <div className="panel-body quick-body"><p className="panel-copy">Insert frequently used details or drag a field onto the document.</p>
    <div className="button-line">{field('Profile', <select value={profile.id} onChange={e => setCurrent(e.target.value)}>{profiles.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select>)}<IconButton icon={Plus} label="New profile" click={() => { setAdding('profile'); setLabel('') }} /></div>
    {field('Date format', <select value={format} onChange={e => setFormat(e.target.value)}>{dateFormats.map(f => <option key={f}>{f}</option>)}</select>)}
    {profile.fields.map(f => <div key={f.id} className="quick-field"><label>{f.label}<input aria-label={f.label} value={f.value} onChange={e => update(profile.fields.map(x => x.id === f.id ? { ...x, value: e.target.value } : x))} /></label><button className="icon" title={`Insert ${f.label}`} aria-label={`Insert ${f.label}`} disabled={!f.value.trim()} draggable={Boolean(f.value.trim())} onDragStart={e => e.dataTransfer.setData('application/x-mou-field', f.value)} onClick={() => insert(f.value)}><Plus size={16} /></button>{f.label === 'Agreement date' && <button className="text-button today" onClick={() => update(profile.fields.map(x => x.id === f.id ? { ...x, value: dateText(new Date(), format) } : x))}>Today</button>}</div>)}
    {adding && <form className="inline-form" onSubmit={e => { e.preventDefault(); if (!label.trim()) return; if (adding === 'field') update([...profile.fields, { id: uid(), label: label.trim(), value: '' }]); else { const id = uid(); setProfiles([...profiles, { id, name: label.trim(), fields: profile.fields.map(f => ({ ...f, id: uid(), value: '' })) }]); setCurrent(id) } setAdding(undefined) }}><input autoFocus placeholder={adding === 'field' ? 'Field name' : 'Profile name'} value={label} onChange={e => setLabel(e.target.value)} /><button className="primary" type="submit">Add</button></form>}
    <div className="button-line justify"><button className="text-button" onClick={() => { setAdding('field'); setLabel('') }}><Plus size={15} /> New field</button><button className="text-button" onClick={() => update(profile.fields.map(f => ({ ...f, value: '' })))}>Reset values</button></div></div>
}

export function AuditPanel({ sheet, page, search, note, highlight }: { sheet: Sheet; page?: Page; search: () => void; note: () => void; highlight: () => void }) {
  const change = useEditor(s => s.change), editPage = useEditor(s => s.editPage)
  const [label, setLabel] = useState('')
  const complete = sheet.audit.filter(a => a.done).length
  if (!page) return <div className="panel-body"><p className="panel-copy">Open a PDF to review its pages and audit checklist.</p></div>
  return <div className="panel-body audit-body"><div className="audit-progress"><strong>Audit checklist</strong><span>{complete}/{sheet.audit.length} complete</span><progress value={complete} max={sheet.audit.length || 1} /></div>
    <div className="audit-actions"><button className="secondary" onClick={search}>Find text</button><button className="secondary" onClick={note}>Add issue note</button><button className="secondary" onClick={highlight}>Review highlight</button><button className="secondary" onClick={() => editPage(page.id, p => ({ ...p, reviewed: !p.reviewed }))}>{page.reviewed ? <Check size={15} /> : <Eye size={15} />}{page.reviewed ? 'Page reviewed' : 'Mark page reviewed'}</button></div>
    {sheet.audit.map(a => <div className="audit-item" key={a.id}><input type="checkbox" aria-label={`Verify ${a.label}`} checked={a.done} onChange={() => change(s => ({ ...s, audit: s.audit.map(x => x.id === a.id ? { ...x, done: !x.done } : x) }))} /><input aria-label="Checklist item" defaultValue={a.label} key={a.label} maxLength={500} onBlur={e => { const value = e.target.value.trim(); if (value && value !== a.label) change(s => ({ ...s, audit: s.audit.map(x => x.id === a.id ? { ...x, label: value } : x) })) }} /><IconButton icon={Trash2} label={`Remove ${a.label}`} click={() => change(s => ({ ...s, audit: s.audit.filter(x => x.id !== a.id) }))} /></div>)}
    <form className="inline-form" onSubmit={e => { e.preventDefault(); if (!label.trim()) return; change(s => ({ ...s, audit: [...s.audit, { id: uid(), label: label.trim(), done: false }] })); setLabel('') }}><input aria-label="New checklist item" placeholder="New checklist item" value={label} onChange={e => setLabel(e.target.value)} /><button className="icon" aria-label="Add checklist item"><Plus size={17} /></button></form>
  </div>
}

export function GridSwitch({ value, click }: { value: boolean; click: () => void }) {
  return <label className="checkbox"><input type="checkbox" checked={value} onChange={click} /><Grid3X3 size={16} /> Show grid and snap to 6 pt</label>
}
