import { canFillShape, itemAt, type Box, type Item, type Point, type ShapeKind, type ShapeStyle } from './model'

export function createShape(kind: ShapeKind, point: Point, style: ShapeStyle, region?: Box, points?: Point[]) {
  const small = kind === 'check' || kind === 'cross'
  const box = region ?? { ...point, w: small ? 22 : 96, h: small ? 22 : 54 }
  // Leave room for arrowheads when drawing a nearly horizontal or vertical arrow.
  const pad = kind === 'arrow' && region ? 6 : 0
  const area = { x: box.x - pad, y: box.y - pad, w: box.w + 2 * pad, h: box.h + 2 * pad }
  const trace = points && (kind === 'line' || kind === 'arrow')
    ? points.map(({ x, y }) => ({ x: (x - area.x) / area.w, y: (y - area.y) / area.h }))
    : undefined
  return itemAt(kind, area, { ...area, ...style, points: trace })
}

function polygon(sides: number, inner = 1): Point[] {
  const vertices = sides * (inner === 1 ? 1 : 2)
  return Array.from({ length: vertices }, (_, index) => {
    const angle = index * 2 * Math.PI / vertices - Math.PI / 2
    const radius = index % 2 ? inner : 1
    return { x: .5 + .5 * radius * Math.cos(angle), y: .5 + .5 * radius * Math.sin(angle) }
  })
}

const pentagon = polygon(5)
const star = polygon(5, .43)
const check = [{ x: .12, y: .55 }, { x: .4, y: .83 }, { x: .88, y: .17 }]
const diagonal = [{ x: .1, y: .1 }, { x: .9, y: .9 }]
const polyline = [{ x: .04, y: .9 }, { x: .34, y: .47 }, { x: .61, y: .47 }, { x: .96, y: .08 }]

export function paintShape(ctx: CanvasRenderingContext2D, item: Item, kind: ShapeKind) {
  const { w, h } = item
  const lineWidth = Math.min(kind === 'check' || kind === 'cross' ? 3 : 2, w * .75, h * .75)
  const inset = lineWidth / 2
  const x = (value: number) => inset + value * (w - lineWidth)
  const y = (value: number) => inset + value * (h - lineWidth)
  const path = (points: Point[]) => points.forEach((point, index) => {
    if (index) ctx.lineTo(x(point.x), y(point.y))
    else ctx.moveTo(x(point.x), y(point.y))
  })
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (kind === 'rectangle') ctx.rect(inset, inset, w - lineWidth, h - lineWidth)
  else if (kind === 'ellipse') ctx.ellipse(w / 2, h / 2, (w - lineWidth) / 2, (h - lineWidth) / 2, 0, 0, 2 * Math.PI)
  else if (kind === 'cloud') {
    ctx.moveTo(x(.21), y(.86))
    ctx.bezierCurveTo(x(-.05), y(.89), x(-.05), y(.48), x(.2), y(.47))
    ctx.bezierCurveTo(x(.17), y(.18), x(.46), y(.06), x(.57), y(.32))
    ctx.bezierCurveTo(x(.73), y(.12), x(.93), y(.31), x(.89), y(.48))
    ctx.bezierCurveTo(x(1.06), y(.53), x(1.02), y(.86), x(.82), y(.86))
  } else if (kind === 'pentagon') path(pentagon)
  else if (kind === 'star') path(star)
  else if (kind === 'check') path(check)
  else if (kind === 'polyline') path(polyline)
  else {
    const points = item.points?.length ? item.points : kind === 'arrow' ? [{ x: .1, y: .85 }, { x: .9, y: .15 }] : diagonal
    path(points)
    if (kind === 'cross') { ctx.moveTo(x(.9), y(.1)); ctx.lineTo(x(.1), y(.9)) }
    if (kind === 'arrow' && points.length > 1) {
      const from = points[0], tip = points[points.length - 1]
      const angle = Math.atan2(y(tip.y) - y(from.y), x(tip.x) - x(from.x))
      const length = Math.min(12, Math.hypot(x(tip.x) - x(from.x), y(tip.y) - y(from.y)) * .35)
      for (const tilt of [-.48, .48]) {
        ctx.moveTo(x(tip.x), y(tip.y))
        ctx.lineTo(x(tip.x) - length * Math.cos(angle + tilt), y(tip.y) - length * Math.sin(angle + tilt))
      }
    }
  }
  if (canFillShape(kind)) {
    ctx.closePath()
    if (item.background) { ctx.fillStyle = item.background; ctx.fill() }
  }
  if (item.stroke !== false) ctx.stroke()
}
