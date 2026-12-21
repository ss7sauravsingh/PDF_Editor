import { arrayAsString, decodePDFRawStream, PDFArray, PDFDocument, PDFName, PDFRawStream, type PDFPage } from 'pdf-lib'
import { openPdf, textHits, type Source, type TextHit } from './pdf'

const unsupported = 'This page’s layout cannot move the text below automatically.'
const textOperators = new Set(['BT', 'ET', 'Tf', 'Tj', 'TJ', 'Tc', 'Tw', 'Tz', 'Ts', 'TL', 'Tr', 'T*'])
const stateOperators = new Set(['q', 'Q', 'g', 'G', 'rg', 'RG', 'k', 'K', 'cs', 'CS', 'sc', 'SC', 'BMC', 'EMC'])
const number = /^[-+]?(?:\d+\.?\d*|\.\d+)$/

function contentOf(page: PDFPage) {
  const contents = page.node.Contents()
  const streams = contents instanceof PDFArray
    ? Array.from({ length: contents.size() }, (_, index) => contents.lookup(index))
    : [contents]
  return streams.map(stream => {
    if (!(stream instanceof PDFRawStream)) throw new Error(unsupported)
    return arrayAsString(decodePDFRawStream(stream).decode())
  }).join('\n')
}

function setContent(page: PDFPage, content: string) {
  const context = page.doc.context
  const bytes = Uint8Array.from(content, character => character.charCodeAt(0))
  page.node.set(PDFName.of('Contents'), context.register(context.flateStream(bytes)))
}

type Token = { value: string; start: number; end: number }

function* tokens(content: string): Generator<Token> {
  const syntax = /[\x00\t\n\f\r ]+|%[^\r\n]*|<[0-9a-fA-F\x00\t\n\f\r ]*>|\[|\]|\/[^\s()[\]<>/%]+|[^\s()[\]<>/%]+/y
  for (let start = 0; start < content.length;) {
    if (content[start] === '(') {
      let depth = 1
      let end = start + 1
      for (; end < content.length && depth; end++) {
        const character = content[end]
        if (character === '\\') end++
        else if (character === '(') depth++
        else if (character === ')') depth--
      }
      if (depth) throw new Error(unsupported)
      yield { value: '()', start, end }
      start = end
      continue
    }
    syntax.lastIndex = start
    const match = syntax.exec(content)
    if (!match) throw new Error(unsupported)
    const value = match[0]
    const end = syntax.lastIndex
    if (!/^[\x00\t\n\f\r %]/.test(value)) yield { value, start, end }
    start = end
  }
}

function shiftContent(content: string, cutoff: number, delta: number) {
  const edits: Array<Token> = []
  const operands: Token[] = []
  let inText = false
  let positionKnown = false
  let lineY = 0
  let verticalScale = 1
  let shift = 0
  let leading = 0
  const leadingStack: number[] = []
  const displacement = (y: number) => y < cutoff ? delta : 0
  for (const token of tokens(content)) {
    const { value } = token
    if (number.test(value) || /^[/(<\[\]]/.test(value)) {
      operands.push(token)
      continue
    }
    if (!stateOperators.has(value) && !textOperators.has(value) && !['Tm', 'Td', 'TD'].includes(value)) throw new Error(unsupported)
    if (value === 'q') leadingStack.push(leading)
    else if (value === 'Q') leading = leadingStack.pop() ?? 0
    else if (value === 'TL') leading = Number(operands.at(-1)?.value)
    else if (value === 'BT') {
      inText = true
      positionKnown = false
      lineY = shift = 0
      verticalScale = 1
    } else if (value === 'ET') {
      inText = false
    } else if (value === 'Tm' || value === 'Td' || value === 'TD') {
      const args = operands.map(operand => Number(operand.value))
      if (!inText || args.some(arg => !Number.isFinite(arg))) throw new Error(unsupported)
      const operand = operands.at(-1)
      if (value === 'Tm' && operand && args.length === 6 && args[1] === 0 && args[2] === 0 && args[0] > 0 && args[3] > 0) {
        verticalScale = args[3]
        lineY = args[5]
        shift = displacement(lineY)
        if (shift) edits.push({ ...operand, value: (lineY - shift).toFixed(5) })
      } else if ((value === 'Td' || value === 'TD') && operand && args.length === 2) {
        lineY += args[1] * verticalScale
        const nextShift = displacement(lineY)
        if (value === 'TD') leading = -args[1]
        if (nextShift !== shift) {
          const dy = (args[1] + (shift - nextShift) / verticalScale).toFixed(5)
          // TD also changes the leading. Preserve it when moving the baseline.
          if (value === 'TD') edits.push({ start: operands[0].start, end: token.end, value: `${-args[1]} TL ${args[0]} ${dy} Td` })
          else edits.push({ ...operand, value: dy })
        }
        shift = nextShift
      } else throw new Error(unsupported)
      positionKnown = true
    } else if ((value === 'Tj' || value === 'TJ') && (!inText || !positionKnown)) {
      throw new Error(unsupported)
    } else if (value === 'T*' && positionKnown) {
      lineY -= leading * verticalScale
      const nextShift = displacement(lineY)
      if (nextShift !== shift) edits.push({ ...token, value: `0 ${(-leading + (shift - nextShift) / verticalScale).toFixed(5)} Td` })
      shift = nextShift
    } else if (value === 'Tr' && Number(operands.at(-1)?.value) >= 4) {
      throw new Error(unsupported)
    }
    operands.length = 0
  }
  if (!edits.length) throw new Error(unsupported)
  let result = '', end = 0
  for (const edit of edits) {
    result += content.slice(end, edit.start) + edit.value
    end = edit.end
  }
  return result + content.slice(end)
}

export async function movePdfTextBelow(source: Source, index: number, cutoff: number, distance: number, hits: TextHit[]) {
  const proxy = await source.doc.getPage(index + 1)
  const viewport = proxy.getViewport({ scale: 1, rotation: 0 })
  const input = await PDFDocument.load(source.bytes, { updateMetadata: false })
  const original = input.getPage(index)
  if (original.node.Annots()?.size()) throw new Error(unsupported)
  const newContent = shiftContent(contentOf(original), viewport.convertToPdfPoint(0, cutoff)[1], distance / proxy.userUnit)
  const output = await PDFDocument.create()
  const [copy] = await output.copyPages(input, [index])
  output.addPage(copy)
  setContent(copy, newContent)
  const { source: layout } = await openPdf(await output.save(), source.name)
  try {
    const moved = await textHits(await layout.doc.getPage(1))
    if (moved.length !== hits.length || hits.some((before, index) => {
      const after = moved[index]
      const y = before.y + (before.y + before.baseline >= cutoff ? distance : 0)
      return before.text !== after.text || Math.abs(before.x - after.x) > .1 ||
        Math.abs(after.y - y) > .1 || Math.abs(before.size - after.size) > .01
    })) throw new Error(unsupported)
    return layout
  } catch (error) {
    await layout.doc.loadingTask.destroy().catch(() => {})
    throw error
  }
}

export async function applyPageTextLayout(page: PDFPage, layout: Source) {
  const doc = await PDFDocument.load(layout.bytes, { updateMetadata: false })
  setContent(page, contentOf(doc.getPage(0)))
}
