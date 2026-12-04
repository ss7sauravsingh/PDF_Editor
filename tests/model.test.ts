import { describe, expect, it } from 'vitest'
import { fromView, pageSize, toView } from '../src/core/coordinates'
import { dateText, itemAt, newSheet, parsePages } from '../src/core/model'
import { linesFor } from '../src/core/paint'
import { useEditor } from '../src/core/store'

describe('page coordinates', () => {
  it.each([0, 90, 180, 270])('round-trips at %s degrees on a rectangular page', rotation => {
    const dims = pageSize(700, 460, rotation)
    const original = { x: 68, y: 173 }
    const displayed = toView(original, 700, 460, rotation)
    expect(displayed.x).toBeLessThan(dims.w)
    expect(displayed.y).toBeLessThan(dims.h)
    expect(fromView(displayed, 700, 460, rotation)).toEqual(original)
  })
  it('validates and deduplicates page ranges', () => {
    expect(parsePages('1, 3, 5–8, 3', 20)).toEqual([0, 2, 4, 5, 6, 7])
    expect(() => parsePages('3-1', 20)).toThrow()
    expect(() => parsePages('0, 21', 20)).toThrow()
  })
  it('formats local calendar dates and wraps complex Unicode without splitting graphemes', () => {
    expect(dateText(new Date(2026, 11, 4), 'DD MMM YYYY')).toBe('04 Dec 2026')
    expect(dateText(new Date(2026, 11, 4), 'YYYY-MM-DD')).toBe('2026-12-04')
    expect(linesFor('कि ₹', 1, s => [...new Intl.Segmenter().segment(s)].length)).toEqual(['कि', '₹'])
  })
})

it('keeps at least fifty undo steps and retains page identity', () => {
  const page = { id: 'a', index: 0, w: 600, h: 800, rotation: 0, items: [] }
  useEditor.getState().load(newSheet([page]))
  for (let n = 0; n < 60; n++) useEditor.getState().editPage('a', p => ({ ...p, items: [...p.items, itemAt('text', { x: n, y: n })] }))
  for (let n = 0; n < 50; n++) useEditor.getState().undo()
  expect(useEditor.getState().sheet.pages[0]).toMatchObject({ id: 'a' })
  expect(useEditor.getState().sheet.pages[0].items).toHaveLength(10)
  useEditor.getState().redo()
  expect(useEditor.getState().sheet.pages[0].items).toHaveLength(11)
})
