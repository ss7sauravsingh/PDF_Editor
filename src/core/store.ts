import { create } from 'zustand'
import type { Item, Page, Sheet, Tool } from './model'

type EditorState = {
  sheet: Sheet; past: Sheet[]; future: Sheet[]; checkpoint: Sheet; active: string; selected: string[]; tool: Tool;
  load: (sheet: Sheet) => void; change: (fn: (sheet: Sheet) => Sheet, collapse?: boolean) => void;
  editPage: (id: string, fn: (page: Page) => Page, collapse?: boolean) => void;
  patch: (id: string, changes: Partial<Item>, collapse?: boolean) => void;
  undo: () => void; redo: () => void; savePoint: () => void;
}
const EMPTY = { pages: [], audit: [] }

export const useEditor = create<EditorState>((set, get) => ({
  sheet: EMPTY, past: [], future: [], checkpoint: EMPTY, active: '', selected: [], tool: 'select',
  load: sheet => set({ sheet, checkpoint: sheet, active: sheet.pages[0]?.id ?? '', selected: [], tool: 'select', past: [], future: [] }),
  change: (fn, collapse = false) => set(state => {
    const sheet = fn(state.sheet)
    if (sheet === state.sheet) return state
    return { sheet, past: collapse && state.past.length && state.sheet !== state.checkpoint ? state.past : [...state.past.slice(-79), state.sheet], future: [], active: sheet.pages.some(p => p.id === state.active) ? state.active : sheet.pages[0]?.id ?? '' }
  }),
  editPage: (id, fn, collapse) => get().change(s => ({ ...s, pages: s.pages.map(p => p.id === id ? fn(p) : p) }), collapse),
  patch: (id, changes, collapse) => get().editPage(get().active, p => ({ ...p, items: p.items.map(i => i.id === id ? { ...i, ...changes } : i) }), collapse),
  undo: () => set(s => {
    const sheet = s.past.at(-1)
    if (!sheet) return s
    return { sheet, past: s.past.slice(0, -1), future: [s.sheet, ...s.future], selected: [], active: sheet.pages.some(p => p.id === s.active) ? s.active : sheet.pages[0]?.id ?? '' }
  }),
  redo: () => set(s => {
    const [sheet, ...future] = s.future
    if (!sheet) return s
    return { sheet, past: [...s.past, s.sheet], future, selected: [], active: sheet.pages.some(p => p.id === s.active) ? s.active : sheet.pages[0]?.id ?? '' }
  }),
  savePoint: () => set(s => ({ checkpoint: s.sheet })),
}))
