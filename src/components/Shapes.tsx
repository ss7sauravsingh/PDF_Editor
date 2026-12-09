import { useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, Circle, Cloud, Minus, Pentagon, Shapes, Spline, Square, Star, X, type LucideIcon } from 'lucide-react'
import { canFillShape, defaultShapeStyle, isShape, type ShapeKind, type ShapeStyle, type Tool } from '../core/model'

const shapes: { kind: ShapeKind; label: string; icon: LucideIcon }[] = [
  { kind: 'rectangle', label: 'Rectangle', icon: Square },
  { kind: 'ellipse', label: 'Ellipse', icon: Circle },
  { kind: 'line', label: 'Line', icon: Minus },
  { kind: 'arrow', label: 'Arrow', icon: ArrowUpRight },
  { kind: 'polyline', label: 'Angled line', icon: Spline },
  { kind: 'pentagon', label: 'Pentagon', icon: Pentagon },
  { kind: 'cloud', label: 'Cloud', icon: Cloud },
  { kind: 'star', label: 'Star', icon: Star },
  { kind: 'cross', label: 'Cross mark', icon: X },
  { kind: 'check', label: 'Checkmark', icon: Check },
]

const colors = [
  ['Black', '#172842'], ['Red', '#d4352b'], ['Blue', '#306bba'], ['Green', '#188477'],
  ['Yellow', '#ffe08a'], ['Light blue', '#d8eff9'], ['White', '#ffffff'],
]

export function ShapeColors({ kind, style, change }: { kind: ShapeKind; style: ShapeStyle; change: (patch: Partial<ShapeStyle>) => void }) {
  const [layer, setLayer] = useState<'fill' | 'border'>('fill')
  const supportsFill = canFillShape(kind)
  const fill = supportsFill && layer === 'fill'
  const selected = fill ? style.background : style.stroke === false ? undefined : style.color
  const clearable = fill ? style.stroke !== false : supportsFill && Boolean(style.background)
  const select = (color?: string) => change(fill ? { background: color } : color ? { color, stroke: true } : { stroke: false })

  return <div className="shape-colors">
    {supportsFill && <div className="shape-layers" role="group" aria-label="Shape color layer">
      <button type="button" aria-pressed={fill} onClick={() => setLayer('fill')}>Fill</button>
      <button type="button" aria-pressed={!fill} onClick={() => setLayer('border')}>Border</button>
    </div>}
    <div className="shape-palette" role="group" aria-label={fill ? 'Fill colors' : 'Border colors'}>
      <button type="button" className="shape-swatch transparent-swatch" aria-label={fill ? 'No fill' : 'No border'} aria-pressed={!selected} disabled={!clearable} onClick={() => select()} title={fill ? 'No fill' : 'No border'} />
      {colors.map(([label, color]) => <button type="button" key={color} className="shape-swatch" aria-label={label} aria-pressed={selected === color} style={{ background: color }} onClick={() => select(color)} title={label} />)}
      <input type="color" aria-label={fill ? 'Custom fill color' : 'Custom border color'} value={selected ?? '#172842'} onChange={e => select(e.target.value)} />
    </div>
  </div>
}

export function ShapePicker({ active, disabled, useShape }: { active: Tool; disabled: boolean; useShape: (kind: ShapeKind, style: ShapeStyle) => void }) {
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<ShapeKind>('rectangle')
  const [style, setStyle] = useState(defaultShapeStyle)
  const drawStyle = canFillShape(kind) ? style : { ...style, stroke: true, background: undefined }

  function toggle(trigger: HTMLButtonElement) {
    const popup = panel.current
    if (!popup) return
    if (popup.matches(':popover-open')) { popup.hidePopover(); return }
    const rect = trigger.getBoundingClientRect()
    popup.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 328))}px`
    popup.style.top = `${rect.bottom + 8}px`
    popup.showPopover()
  }

  return <>
    <button type="button" className={`tool-button ${isShape(active) ? 'active' : ''}`} aria-haspopup="dialog" aria-expanded={open} aria-label="Shapes" disabled={disabled} onClick={e => toggle(e.currentTarget)}>
      <Shapes size={19} strokeWidth={1.75} /><span className="shape-tool-label">Shapes <ChevronDown size={11} /></span>
    </button>
    <div className="shapes-popover" role="dialog" aria-label="Shapes and style" popover="auto" ref={panel} onToggle={e => setOpen(e.currentTarget.matches(':popover-open'))}>
      <strong>Shape</strong>
      <div className="shape-choices" role="group" aria-label="Select shape">
        {shapes.map(({ kind: choice, label, icon: Icon }) => <button type="button" key={choice} title={label} aria-label={label} aria-pressed={choice === kind} onClick={() => setKind(choice)}><Icon size={20} strokeWidth={1.8} /></button>)}
      </div>
      <strong>Style</strong>
      <ShapeColors kind={kind} style={drawStyle} change={patch => setStyle(previous => ({ ...previous, ...patch }))} />
      <label className="shape-opacity"><span>Opacity</span><input type="range" min={0} max={100} value={Math.round(style.opacity * 100)} onChange={e => setStyle(previous => ({ ...previous, opacity: Number(e.target.value) / 100 }))} /><output>{Math.round(style.opacity * 100)}%</output></label>
      <button type="button" className="primary" onClick={() => { useShape(kind, drawStyle); panel.current?.hidePopover() }}>Use shape</button>
    </div>
  </>
}
