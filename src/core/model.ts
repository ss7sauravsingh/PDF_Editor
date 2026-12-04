export type Point = { x: number; y: number }
export type Box = Point & { w: number; h: number }
export type Kind = 'text' | 'signature' | 'stamp' | 'image' | 'whiteout' | 'redact' | 'highlight' | 'draw' | 'rectangle' | 'line' | 'check' | 'cross' | 'date' | 'note'
export type Tool = Kind | 'select' | 'hand' | 'replace'
export type Item = Box & {
  id: string; kind: Kind; angle: number; opacity: number; color: string; background?: string;
  text?: string; original?: string; permanent?: boolean; src?: string; font?: string; size?: number;
  bold?: boolean; italic?: boolean; underline?: boolean; align?: 'left' | 'center' | 'right';
  lineHeight?: number; letterSpacing?: number; points?: Point[]; locked?: boolean;
  aspect?: boolean; group?: string; review?: boolean;
}
export type Page = { id: string; source?: string; index: number; w: number; h: number; rotation: number; reviewed?: boolean; items: Item[] }
export type Audit = { id: string; label: string; done: boolean }
export type Sheet = { pages: Page[]; audit: Audit[] }
export type Asset = { id: string; kind: 'signature' | 'stamp' | 'image'; label: string; name: string; designation: string; src: string; w: number; h: number; opacity: number }
export type Preset = { id: string; name: string; items: Item[] }
export type Profile = { id: string; name: string; fields: { id: string; label: string; value: string }[] }

export const uid = () => crypto.randomUUID()
export const auditLabels = ['Correct institution name', 'Correct company name', 'Correct agreement value', 'Correct GST and tax details', 'Correct payment terms', 'Correct campaign duration', 'Deliverables verified', 'Scope of work verified', 'Commercial terms verified', 'Jurisdiction verified', 'Authorized signatory verified', 'Signature available', 'Company stamp available', 'All required pages reviewed', 'Final document ready for approval']
export const fieldLabels = ['Authorized person name', 'Designation', 'Company name', 'Company address', 'Email address', 'Mobile number', 'Agreement date', 'Place', 'Witness name', 'GST number', 'PAN number']
export const newSheet = (pages: Page[]): Sheet => ({ pages, audit: auditLabels.map(label => ({ id: uid(), label, done: false })) })
export const newProfile = (name: string): Profile => ({ id: uid(), name, fields: fieldLabels.map(label => ({ id: uid(), label, value: '' })) })
export const isText = (item: Item) => ['text', 'date', 'note'].includes(item.kind)
export const isPermanent = (item: Item) => item.kind === 'redact' || Boolean(item.permanent)
export const fonts = ['Arial', 'Times New Roman', 'Calibri', 'Helvetica', 'Courier New', 'Roboto', 'Inter', 'Noto Sans', 'Noto Serif']
export function itemAt(kind: Kind, at: Point, patch: Partial<Item> = {}): Item {
  return {
    id: uid(), kind, ...at, w: 170, h: 44, angle: 0, opacity: kind === 'highlight' ? .35 : 1,
    color: ({ highlight: '#facc15', redact: '#111827', whiteout: '#ffffff', note: '#b91c1c', check: '#15803d', cross: '#dc2626' } as Partial<Record<Kind, string>>)[kind] ?? '#172842',
    ...(kind === 'note' ? { review: true, background: '#fff1f2' } : {}),
    ...patch,
  }
}

export function dateText(date = new Date(), format = 'DD/MM/YYYY') {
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
