export type Point = { x: number; y: number }
export type Box = Point & { w: number; h: number }
export const shapeKinds = ['rectangle', 'ellipse', 'line', 'arrow', 'polyline', 'pentagon', 'cloud', 'star', 'cross', 'check'] as const
export type ShapeKind = typeof shapeKinds[number]
export type Kind = 'text' | 'signature' | 'stamp' | 'image' | 'whiteout' | 'redact' | 'highlight' | 'draw' | ShapeKind | 'date' | 'note' | 'comment'
export type Tool = Exclude<Kind, 'redact' | 'stamp'> | 'select' | 'hand' | 'replace'
export type Item = Box & {
  id: string; kind: Kind; angle: number; opacity: number; color: string; background?: string;
  text?: string; original?: string; permanent?: boolean; src?: string; font?: string; size?: number; baseline?: number;
  bold?: boolean; italic?: boolean; underline?: boolean; align?: 'left' | 'center' | 'right';
  lineHeight?: number; letterSpacing?: number; points?: Point[]; locked?: boolean;
  aspect?: boolean; group?: string; review?: boolean; stroke?: boolean;
}
export type Page = { id: string; source?: string; layoutSource?: string; index: number; w: number; h: number; rotation: number; reviewed?: boolean; items: Item[] }
export type Audit = { id: string; label: string; done: boolean }
export type Sheet = { pages: Page[]; audit: Audit[] }
export type Asset = { id: string; kind: 'signature' | 'stamp' | 'image'; label: string; name: string; designation: string; src: string; w: number; h: number; opacity: number }
export type Preset = { id: string; name: string; items: Item[] }

export const uid = () => crypto.randomUUID()
export const newSheet = (pages: Page[]): Sheet => ({ pages, audit: [] })
export const isText = (item: Item) => ['text', 'date', 'note'].includes(item.kind)
export const isPermanent = (item: Item) => item.kind === 'redact' || Boolean(item.permanent)
export const isShape = (kind: string): kind is ShapeKind => shapeKinds.some(shape => shape === kind)
export const canFillShape = (kind: ShapeKind) => ['rectangle', 'ellipse', 'pentagon', 'cloud', 'star'].includes(kind)
export type ShapeStyle = Pick<Item, 'color' | 'background' | 'stroke' | 'opacity'>
export const defaultShapeStyle: ShapeStyle = { color: '#172842', opacity: 1 }
export const fonts = ['Arial', 'Times New Roman', 'Calibri', 'Helvetica', 'Courier New', 'Roboto', 'Inter', 'Noto Sans', 'Noto Serif']
export function itemAt(kind: Kind, at: Point, patch: Partial<Item> = {}): Item {
  return {
    id: uid(), kind, ...at, w: 170, h: 44, angle: 0, opacity: kind === 'highlight' ? .35 : 1,
    color: ({ highlight: '#facc15', redact: '#111827', whiteout: '#ffffff', note: '#b91c1c', comment: '#ca8a04', check: '#15803d', cross: '#dc2626' } as Partial<Record<Kind, string>>)[kind] ?? '#172842',
    ...(kind === 'note' ? { review: true, background: '#fff1f2' } : {}),
    ...patch,
  }
}

export const dateFormats = ['DD/MM/YYYY', 'DD-MM-YYYY', 'DD MMM YYYY', 'DD Month YYYY', 'YYYY-MM-DD']

export function dateText(date = new Date(), format = dateFormats[0]) {
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const yyyy = String(date.getFullYear())
  const short = date.toLocaleString('en', { month: 'short' })
  const long = date.toLocaleString('en', { month: 'long' })
  return ({ 'DD/MM/YYYY': `${dd}/${mm}/${yyyy}`, 'DD-MM-YYYY': `${dd}-${mm}-${yyyy}`, 'DD MMM YYYY': `${dd} ${short} ${yyyy}`, 'DD Month YYYY': `${dd} ${long} ${yyyy}`, 'YYYY-MM-DD': `${yyyy}-${mm}-${dd}` })[format] ?? `${dd}/${mm}/${yyyy}`
}

export function bounds(items: Box[]): Box {
  const x = Math.min(...items.map(i => i.x)), y = Math.min(...items.map(i => i.y))
  return { x, y, w: Math.max(...items.map(i => i.x + i.w)) - x, h: Math.max(...items.map(i => i.y + i.h)) - y }
}

export function parsePages(input: string, count: number): number[] {
  if (!input.trim()) throw new Error('Enter page numbers such as 1, 3, 5–8.')
  const pages = new Set<number>()
  for (const entry of input.split(',')) {
    const match = entry.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/)
    if (!match) throw new Error('Enter page numbers such as 1, 3, 5–8.')
    const start = Number(match[1]), end = Number(match[2] ?? match[1])
    if (start < 1 || end > count || start > end) throw new Error(`Use page numbers between 1 and ${count}.`)
    for (let n = start; n <= end; n++) pages.add(n - 1)
  }
  return [...pages].sort((a, b) => a - b)
}
