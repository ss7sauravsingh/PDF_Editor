import type { Box, Point } from './model'

export const normalizeRotation = (deg: number) => ((deg % 360) + 360) % 360
export const pageSize = (w: number, h: number, rotation: number) => normalizeRotation(rotation) % 180 ? { w: h, h: w } : { w, h }

// Editing coordinates are crop-relative points with top-left origin at rotation zero.
export function toView(p: Point, w: number, h: number, rotation: number): Point {
  switch (normalizeRotation(rotation)) {
    case 90: return { x: h - p.y, y: p.x }
    case 180: return { x: w - p.x, y: h - p.y }
    case 270: return { x: p.y, y: w - p.x }
    default: return p
  }
}
export function fromView(p: Point, w: number, h: number, rotation: number): Point {
  const size = pageSize(w, h, rotation)
  return toView(p, size.w, size.h, -rotation)
}
export function rotateBox(box: Box, w: number, h: number, rotation: number): Box {
  const a = toView(box, w, h, rotation)
  const b = toView({ x: box.x + box.w, y: box.y + box.h }, w, h, rotation)
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}
export function rotatedPoint(point: Point, angle: number): Point {
  const radians = angle * Math.PI / 180
  return { x: point.x * Math.cos(radians) - point.y * Math.sin(radians), y: point.x * Math.sin(radians) + point.y * Math.cos(radians) }
}
