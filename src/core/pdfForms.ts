import {
  AnnotationFlags, PDFCheckBox, PDFDict, PDFDocument, PDFDropdown, PDFHexString, PDFName, PDFOptionList, PDFRadioGroup, PDFString, PDFTextField,
  type PDFField, type PDFFont, type PDFForm,
} from 'pdf-lib'
import 'regenerator-runtime/runtime.js'
import devanagariFont from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff?url'
import sansFont from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url'

export type FormValue = string | boolean | string[]
export type FormEdits = ReadonlyMap<string, FormValue>
type FormFieldInfo = { id: string; label: string }
export type FormField = FormFieldInfo & (
  | { kind: 'text'; value: string; multiline: boolean; maxLength?: number }
  | { kind: 'check'; value: boolean }
  | { kind: 'choice'; value: string[]; options: string[]; multiple: boolean; editable: boolean }
)

function formFor(doc: PDFDocument) {
  const dictionary = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict)
  if (dictionary?.has(PDFName.of('XFA'))) throw new Error('This PDF uses an XFA form, which cannot be filled here.')
  return dictionary ? doc.getForm() : undefined
}

function describeField(field: PDFField): FormField | undefined {
  const hidden = AnnotationFlags.Invisible | AnnotationFlags.Hidden | AnnotationFlags.NoView
  if (field.isReadOnly() || !field.acroField.getWidgets().some(widget => (widget.getFlags() & hidden) === 0)) return
  const id = field.ref.toString()
  const alternate = field.acroField.dict.get(PDFName.of('TU'))
  const label = ((alternate instanceof PDFString || alternate instanceof PDFHexString) && alternate.decodeText().trim())
    || field.getName().trim() || 'Unnamed field'
  if (field instanceof PDFTextField && !field.isPassword() && !field.isFileSelector() && !field.isRichFormatted()) {
    return { id, label, kind: 'text', value: field.getText() ?? '', multiline: field.isMultiline(), maxLength: field.getMaxLength() }
  }
  if (field instanceof PDFCheckBox) return { id, label, kind: 'check', value: field.isChecked() }
  if (field instanceof PDFRadioGroup) {
    const selected = field.getSelected()
    return { id, label, kind: 'choice', value: selected === undefined ? [] : [selected], options: field.getOptions(), multiple: false, editable: false }
  }
  if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
    return { id, label, kind: 'choice', value: field.getSelected(), options: field.getOptions(), multiple: field.isMultiselect(), editable: field instanceof PDFDropdown && field.isEditable() && !field.isMultiselect() }
  }
}

export async function readFormFields(bytes: Uint8Array): Promise<FormField[]> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false })
  return (formFor(doc)?.getFields() ?? []).flatMap(field => {
    const entry = describeField(field)
    return entry ? [entry] : []
  })
}

function appearanceFonts(doc: PDFDocument, form: PDFForm) {
  const standard = form.getDefaultFont()
  const available = new Map<PDFFont, Set<number>>([[standard, new Set(standard.getCharacterSet())]])
  const loaded = new Map<string, PDFFont>()
  let fontkitReady = false
  async function load(url: string) {
    const cached = loaded.get(url)
    if (cached) return cached
    if (!fontkitReady) {
      doc.registerFontkit((await import('@pdf-lib/fontkit')).default)
      fontkitReady = true
    }
    const response = await fetch(url)
    if (!response.ok) throw new Error('A form font could not be loaded. Refresh the editor and try again.')
    const font = await doc.embedFont(await response.arrayBuffer(), { subset: true })
    loaded.set(url, font)
    available.set(font, new Set(font.getCharacterSet()))
    return font
  }
  return async (text: string, label: string) => {
    const characters = [...text.replace(/[\r\n\t]/g, '')].map(char => char.codePointAt(0)!)
    const supports = (font: PDFFont) => characters.every(char => available.get(font)!.has(char))
    if (supports(standard)) return standard
    const font = await load(/\p{Script=Devanagari}/u.test(text) ? devanagariFont : sansFont)
    if (supports(font)) return font
    throw new Error(`The field “${label}” contains characters this form filler cannot display.`)
  }
}

export async function applyFormEdits(bytes: Uint8Array, edits: FormEdits) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false })
  const form = formFor(doc)
  if (!form) throw new Error('This PDF contains no fillable form.')
  const fields = new Map(form.getFields().map(field => [field.ref.toString(), field]))
  const fontFor = appearanceFonts(doc, form)
  for (const [id, value] of edits) {
    const field = fields.get(id)
    const info = field && describeField(field)
    if (!info) throw new Error('A form field is no longer editable.')
    if (info.kind === 'text' && field instanceof PDFTextField && typeof value === 'string') {
      const font = await fontFor(value, info.label)
      field.setText(value)
      field.defaultUpdateAppearances(font)
    } else if (info.kind === 'check' && field instanceof PDFCheckBox && typeof value === 'boolean') {
      if (value) field.check()
      else field.uncheck()
      field.defaultUpdateAppearances()
    } else if (info.kind === 'choice' && Array.isArray(value) && (info.multiple || value.length <= 1) && (info.editable || value.every(option => info.options.includes(option)))) {
      if (field instanceof PDFRadioGroup) {
        if (value.length) field.select(value[0])
        else field.clear()
        field.defaultUpdateAppearances()
      } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
        const display = field instanceof PDFOptionList ? info.options.join(' ') : value.join(' ')
        const font = await fontFor(display, info.label)
        if (value.length) field.select(value)
        else field.clear()
        field.defaultUpdateAppearances(font)
      }
    } else throw new Error(`Choose a supported value for “${info.label}”.`)
  }
  return doc.save({ updateFieldAppearances: false })
}
