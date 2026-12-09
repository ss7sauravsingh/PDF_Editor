import { useEffect, useId, useState } from 'react'
import type { FormEdits, FormField, FormValue } from '../core/pdfForms'
import type { Source } from '../core/pdf'
import { Modal } from './Dialogs'
import { field } from './Inspector'

function equalValues(first: FormValue, second: FormValue) {
  return Array.isArray(first) && Array.isArray(second)
    ? first.length === second.length && first.every((value, i) => value === second[i])
    : first === second
}

function FormControl({ entry, value, change }: { entry: FormField; value: FormValue; change: (value: FormValue) => void }) {
  const list = useId()
  if (entry.kind === 'check') {
    return <label className="checkbox"><input type="checkbox" checked={value === true} onChange={e => change(e.target.checked)} /> {entry.label}</label>
  }
  if (entry.kind === 'text') {
    const text = typeof value === 'string' ? value : entry.value
    return field(entry.label, entry.multiline
      ? <textarea rows={3} value={text} maxLength={entry.maxLength} onChange={e => change(e.target.value)} />
      : <input type="text" value={text} maxLength={entry.maxLength} onChange={e => change(e.target.value)} />)
  }

  const selected = Array.isArray(value) ? value : entry.value
  if (entry.editable) {
    return field(entry.label, <><input type="text" list={list} value={selected[0] ?? ''} onChange={e => change(e.target.value ? [e.target.value] : [])} />
      <datalist id={list}>{entry.options.map((option, index) => <option key={index} value={option} />)}</datalist></>)
  }
  const options = [...new Set([...entry.options, ...entry.value])]
  const keys = selected.map(option => String(options.indexOf(option)))
  return field(entry.label, <select aria-label={entry.label} multiple={entry.multiple} value={entry.multiple ? keys : keys[0] ?? 'none'} onChange={e => change(Array.from(e.target.selectedOptions).filter(option => option.value !== 'none').map(option => options[Number(option.value)]))}>
    {!entry.multiple && <option value="none">No selection</option>}
    {options.map((option, index) => <option key={index} value={String(index)}>{option}</option>)}
  </select>)
}

export function FormDialog({ source, close, apply }: { source: Source; close: () => void; apply: (edits: FormEdits) => Promise<void> }) {
  const [fields, setFields] = useState<FormField[]>()
  const [edits, setEdits] = useState(() => new Map<string, FormValue>())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    void import('../core/pdfForms').then(module => module.readFormFields(source.bytes)).then(entries => {
      if (live) setFields(entries)
    }).catch(error => {
      if (live) setError(error instanceof Error ? error.message : 'Form fields could not be read.')
    })
    return () => { live = false }
  }, [source])

  function change(entry: FormField, value: FormValue) {
    setError('')
    setEdits(previous => {
      const next = new Map(previous)
      if (equalValues(entry.value, value)) next.delete(entry.id)
      else next.set(entry.id, value)
      return next
    })
  }

  async function submit() {
    if (!edits.size || busy) return
    setBusy(true)
    setError('')
    try {
      await apply(edits)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The form changes could not be applied.')
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Fill PDF form" description={source.name} close={() => { if (!busy) close() }} wide>
    <form className="dialog-form" onSubmit={e => { e.preventDefault(); void submit() }} aria-busy={busy}>
      {!fields && !error && <p role="status">Reading form fields…</p>}
      {fields?.length === 0 && <p>This PDF has no supported editable fields. Use the Text and Checkmark tools to fill a flat form.</p>}
      {source.signed && Boolean(fields?.length) && <p className="warning">Changing this PDF may invalidate its existing digital signature.</p>}
      {Boolean(fields?.length) && <fieldset className="inspector-fields" disabled={busy}>
        {fields?.map(entry => <FormControl key={entry.id} entry={entry} value={edits.get(entry.id) ?? entry.value} change={value => change(entry, value)} />)}
      </fieldset>}
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="dialog-footer">
        <button type="button" className="secondary" onClick={close} disabled={busy}>Cancel</button>
        <button className="primary" disabled={busy || !edits.size}>{busy ? 'Applying…' : 'Apply changes'}</button>
      </div>
    </form>
  </Modal>
}
