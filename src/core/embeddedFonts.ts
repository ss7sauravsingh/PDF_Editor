import type { Item } from './model'

const paths = import.meta.glob('/node_modules/dejavu-fonts-ttf/ttf/DejaVu{Sans,SansMono,Serif}{,-Bold,-Italic,-BoldItalic,-Oblique,-BoldOblique}.ttf', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

export function embeddedFont(item: Item) {
  const font = item.font ?? 'Arial'
  if (!['Arial', 'Helvetica', 'Times New Roman', 'Courier New'].includes(font) || item.letterSpacing || !/^[\u0000-\u024f\u2000-\u206f\u20a0-\u20cf]+$/u.test(item.text ?? '')) return undefined
  const family = font === 'Times New Roman' ? 'Serif' : font === 'Courier New' ? 'SansMono' : 'Sans'
  const italic = item.italic ? family === 'Serif' ? 'Italic' : 'Oblique' : ''
  const style = `${item.bold ? 'Bold' : ''}${italic}`
  const filename = `DejaVu${family}${style ? `-${style}` : ''}.ttf`
  return paths[`/node_modules/dejavu-fonts-ttf/ttf/${filename}`]
}
