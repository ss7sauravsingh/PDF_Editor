import { utilities, type OfficeTool } from './catalog'

export function officeBrowserSupported() {
  const wasm = WebAssembly as typeof WebAssembly & { Suspending?: unknown; promising?: unknown }
  return typeof wasm.Suspending === 'function' && typeof wasm.promising === 'function' && typeof DecompressionStream === 'function'
}

export function convertOffice(bytes: Uint8Array<ArrayBuffer>, fileName: string, tool: OfficeTool, signal: AbortSignal) {
  signal.throwIfAborted()
  if (!officeBrowserSupported()) throw new Error('Open this converter in an up-to-date Chrome or Edge browser.')
  const extension = fileName.match(/\.[a-z0-9]+$/i)?.[0].toLowerCase()
  if (!extension || !utilities[tool].accept.split(',').includes(extension)) throw new Error('Choose a supported document format.')
  const input = `document${extension}`
  const name = `${fileName.slice(0, -extension.length) || 'document'}.pdf`
  const location = new URL('../office-runtime/v0.2.0/engine.html', document.baseURI)
  return new Promise<{ name: string; blob: Blob }>((resolve, reject) => {
    const frame = document.createElement('iframe')
    const id = crypto.randomUUID()
    frame.src = location.href
    frame.hidden = true
    frame.title = 'Local document conversion engine'
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin')
    const end = () => {
      window.clearTimeout(timer)
      window.removeEventListener('message', receive)
      signal.removeEventListener('abort', abort)
      frame.remove()
    }
    const abort = () => { end(); reject(signal.reason) }
    const timer = window.setTimeout(() => { end(); reject(new Error('Conversion took too long. Try a smaller document.')) }, 300_000)
    function receive(event: MessageEvent) {
      if (event.source !== frame.contentWindow || event.origin !== location.origin) return
      if (event.data?.type === 'lo-ready') {
        frame.contentWindow?.postMessage({
          type: 'lo-run', id,
          args: [
            '-env:UserInstallation=file:///tmp/profile', '--headless', '--norestore', '--nodefault',
            '--convert-to', 'pdf', '--outdir', '/tmp/out', `/tmp/in/${input}`,
          ],
          files: [{ name: input, bytes: bytes.buffer }],
        }, location.origin, [bytes.buffer])
      } else if (event.data?.type === 'lo-done' && event.data.id === id) {
        const output: unknown = event.data.files?.find((file: { name: string }) => file.name === 'document.pdf')?.bytes
        end()
        if (event.data.code < 0) {
          reject(new Error('The document engine could not finish. Reload the page and try again.'))
          return
        }
        if (!(output instanceof ArrayBuffer) || output.byteLength < 5 || new TextDecoder().decode(output.slice(0,5)) !== '%PDF-') {
          reject(new Error('The document could not be converted. Check that it opens and is not password-protected.'))
          return
        }
        resolve({ name, blob: new Blob([output], { type: 'application/pdf' }) })
      }
    }
    signal.addEventListener('abort', abort, { once: true })
    window.addEventListener('message', receive)
    frame.onerror = () => { end(); reject(new Error('The document conversion engine could not load.')) }
    document.body.append(frame)
  })
}
