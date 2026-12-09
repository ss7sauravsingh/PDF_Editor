import { openPdf, type Sources } from './pdf'
import { fonts, shapeKinds, type Asset, type Item, type Page, type Preset, type Sheet } from './model'

const projectLimit = 450_000_000
const maxText = 50_000
const kinds = ['text', 'signature', 'stamp', 'image', 'whiteout', 'redact', 'highlight', 'draw', 'date', 'note', 'comment', ...shapeKinds]
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, max = 200) => typeof v === 'string' && v.length <= max
const num = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const optional = (v: unknown, validate: (value: unknown) => boolean) => v === undefined || validate(v)
const color = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const inlinePng = (v: unknown) => typeof v === 'string' && v.length < 90_000_000 && /^data:image\/png;base64,[a-z0-9+/]+=*$/i.test(v)
const isBool = (v: unknown) => typeof v === 'boolean'

function encodeBytes(bytes: Uint8Array) {
  const parts: string[] = []
  // A multiple of three keeps base64 padding confined to the final block.
  for (let i = 0; i < bytes.length; i += 24576) parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))))
  return parts.join('')
}

function decodeBytes(encoded: string) {
  if (encoded.length > 400_000_000 || encoded.length % 4 !== 0) throw new Error('The project PDF data is invalid.')
  const bytes = new Uint8Array(encoded.length / 4 * 3 - (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0))
  for (let i = 0; i < encoded.length; i += 32768) {
    const part = atob(encoded.slice(i, i + 32768))
    for (let j = 0; j < part.length; j++) bytes[i / 4 * 3 + j] = part.charCodeAt(j)
  }
  return bytes
}

export function validItem(i: unknown): i is Item {
  return isObject(i) && str(i.id) && kinds.includes(String(i.kind)) && num(i.x, -100_000, 100_000) && num(i.y, -100_000, 100_000) && num(i.w, .1, 20_000) && num(i.h, .1, 20_000) && num(i.angle, -36000, 36000) && num(i.opacity, 0, 1) && color(i.color) && optional(i.background, color) && optional(i.size, v => num(v, 1, 2000)) && optional(i.lineHeight, v => num(v, .2, 8)) && optional(i.letterSpacing, v => num(v, -20, 80)) && optional(i.align, v => ['left', 'center', 'right'].includes(String(v))) && optional(i.font, v => fonts.includes(String(v))) && optional(i.text, v => str(v, maxText)) && optional(i.original, v => str(v, maxText)) && optional(i.src, inlinePng) && (!['signature', 'stamp', 'image'].includes(String(i.kind)) || inlinePng(i.src)) && optional(i.group, str) && ['bold', 'italic', 'underline', 'locked', 'aspect', 'review', 'permanent', 'stroke'].every(key => optional(i[key], isBool)) && optional(i.points, v => Array.isArray(v) && v.length <= 20000 && v.every(p => isObject(p) && num(p.x, -1, 2) && num(p.y, -1, 2))) && (!(i.permanent || i.kind === 'redact') || !i.review)
}
const unique = <T extends {id: string}>(items: T[]) => new Set(items.map(i => i.id)).size === items.length
export const validPreset = (p: unknown): p is Preset => isObject(p) && str(p.id) && str(p.name) && Array.isArray(p.items) && p.items.length > 0 && p.items.length <= 200 && p.items.every(i => validItem(i) && !i.permanent && i.kind !== 'redact') && unique(p.items)
export const validAsset = (a: unknown): a is Asset => isObject(a) && str(a.id) && ['signature', 'stamp', 'image'].includes(String(a.kind)) && str(a.label) && str(a.name) && str(a.designation) && inlinePng(a.src) && num(a.w, 1, 20000) && num(a.h, 1, 20000) && num(a.opacity, 0, 1)

export function download(name: string, bytes: Uint8Array | string | Blob, type: string) {
  const blob = bytes instanceof Blob ? bytes : new Blob([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], { type })
  const URLValue = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = URLValue; anchor.download = name
  document.body.append(anchor); anchor.click(); anchor.remove()
  setTimeout(() => URL.revokeObjectURL(URLValue), 3000)
}

export function saveProject(name: string, sources: Sources, sheet: Sheet, assets: Asset[]) {
  const usedSources = new Set(sheet.pages.flatMap(page => page.source ? [page.source] : []))
  const src = Object.values(sources).filter(source => usedSources.has(source.id)).map(source => ({ id: source.id, name: source.name, pdf: encodeBytes(source.bytes) }))
  const data = JSON.stringify({ type: 'mou-studio-project', version: 1, name, sources: src, sheet, assets })
  if (data.length > projectLimit) throw new Error('The editable project exceeds the 450 MB file limit.')
  download(`${name.replace(/\.pdf$/i, '')}.mouproject`, data, 'application/json')
}

function validPage(page: unknown): page is Page {
  return isObject(page) && str(page.id) && optional(page.source, str) && num(page.index, 0, 99999) && Number.isInteger(page.index) && num(page.w, 1, 20000) && num(page.h, 1, 20000) && [0, 90, 180, 270].includes(Number(page.rotation)) && typeof page.rotation === 'number' && optional(page.reviewed, isBool) && Array.isArray(page.items) && page.items.length <= 5000 && page.items.every(validItem) && unique(page.items)
}

export async function readProject(file: File) {
  if (file.size > projectLimit) throw new Error('This project exceeds the 450 MB browser limit.')
  const data: unknown = JSON.parse(await file.text())
  if (!isObject(data) || data.type !== 'mou-studio-project' || data.version !== 1 || typeof data.name !== 'string' || !str(data.name, 500) || !isObject(data.sheet) || !Array.isArray(data.sources) || data.sources.length > 500 || !Array.isArray(data.assets) || data.assets.length > 300 || !data.assets.every(validAsset)) throw new Error('This is not a supported PDF Editor project.')
  const { pages, audit } = data.sheet
  if (!Array.isArray(pages) || !pages.length || pages.length > 3000 || !pages.every(validPage) || !unique(pages) || !Array.isArray(audit) || audit.length > 500 || !audit.every(a => isObject(a) && str(a.id) && str(a.label, 500) && isBool(a.done))) throw new Error('The project contains invalid page or audit data.')
  const sources: Sources = Object.create(null)
  const dimensions = new Map<string, Page[]>()
  try {
    for (const source of data.sources) {
      if (!isObject(source) || typeof source.id !== 'string' || !str(source.id) || sources[source.id] || typeof source.name !== 'string' || !str(source.name, 500) || typeof source.pdf !== 'string') throw new Error('The project contains an invalid PDF source.')
      const opened = await openPdf(decodeBytes(source.pdf), source.name, source.id)
      sources[source.id] = opened.source
      dimensions.set(source.id, opened.pages)
    }
    for (const page of pages) if (page.source) {
      const referenced = dimensions.get(page.source)?.[page.index]
      if (!referenced || referenced.w !== page.w || referenced.h !== page.h) throw new Error('The project references an invalid PDF page.')
    }
    return { name: data.name, sources, sheet: { pages, audit } as Sheet, assets: data.assets }
  } catch (error) {
    await Promise.all(Object.values(sources).map(s => s.doc.loadingTask.destroy().catch(() => {})))
    throw error
  }
}

type Saved = { assets: Asset[]; presets: Preset[]; dark: boolean }
function deviceDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('mou-studio', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('settings')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
async function device(action: (store: IDBObjectStore) => IDBRequest, mode: IDBTransactionMode) {
  const db = await deviceDb()
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction('settings', mode)
      const request = action(tx.objectStore('settings'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = tx.onerror = () => reject(tx.error)
    })
  } finally { db.close() }
}
export async function loadDevice(): Promise<Saved | undefined> {
  const result = await device(store => store.get('local'), 'readonly')
  if (!isObject(result)) return undefined
  return { assets: Array.isArray(result.assets) ? result.assets.filter(validAsset) : [], presets: Array.isArray(result.presets) ? result.presets.filter(validPreset) : [], dark: result.dark === true }
}
export const saveDevice = (data: Saved) => device(store => store.put(data, 'local'), 'readwrite')
export const eraseDevice = () => new Promise<void>((resolve, reject) => {
  const request = indexedDB.deleteDatabase('mou-studio')
  request.onsuccess = () => resolve(); request.onerror = () => reject(request.error)
  request.onblocked = () => reject(new Error('Close other PDF Editor tabs and try again.'))
})
