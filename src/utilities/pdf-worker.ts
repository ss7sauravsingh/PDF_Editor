import { configure, decrypt, encrypt, inspect, run } from '@arshad-shah/qpdf-wasm'
import wasmUrl from '@arshad-shah/qpdf-wasm/qpdf.wasm?url'

export type PdfJob = {
  bytes: Uint8Array<ArrayBuffer>
  action: 'compress-pdf' | 'protect-pdf' | 'unlock-pdf'
  quality: 'lossless' | 'balanced' | 'small'
  password: string
}

configure({ wasmUrl: new URL(wasmUrl, self.location.href) })

async function verifyRecoveredPdf(input: Uint8Array, output: Uint8Array) {
  const { exitCode, stdout } = await run(['--suppress-recovery', '--check', '--show-npages', 'output.pdf'], { 'output.pdf': output })
  if (exitCode !== 0) return false

  const outputPages = stdout.trim().split('\n').at(-1)
  const inputCount = await run(['--show-npages', 'input.pdf'], { 'input.pdf': input })
  const inputPages = inputCount.stdout.trim()
  return (inputCount.exitCode === 0 || inputCount.exitCode === 3) && /^[1-9]\d*$/.test(inputPages) && outputPages === inputPages
}

async function processJob({ bytes, action, quality, password }: PdfJob) {
  if (action === 'protect-pdf') {
    const ownerPassword = Array.from(crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2, '0')).join('')
    return (await encrypt(bytes, { userPassword: password, ownerPassword })).bytes
  }
  if (action === 'unlock-pdf') {
    if (!(await inspect(bytes)).encrypted) throw new Error('This PDF is already unlocked.')
    return (await decrypt(bytes, password)).bytes
  }
  const images = quality === 'lossless' ? [] : [
    '--optimize-images', `--jpeg-quality=${quality === 'balanced' ? 82 : 58}`, '--oi-min-width=64', '--oi-min-height=64',
  ]
  const { exitCode, stderr, files: { 'output.pdf': output } } = await run(
    ['--object-streams=generate', '--recompress-flate', '--compression-level=9', ...images, 'input.pdf', 'output.pdf'],
    { 'input.pdf': bytes },
  )
  if (output?.length && (exitCode === 0 || (exitCode === 3 && await verifyRecoveredPdf(bytes, output)))) return output
  if (/password|encrypted/i.test(stderr)) throw new Error('This PDF is protected. Open an unlocked copy to compress it.')
  throw new Error('This PDF could not be compressed safely. Try a readable copy.')
}

self.onmessage = async ({ data }: MessageEvent<PdfJob>) => {
  try {
    const output = new Uint8Array(await processJob(data))
    self.postMessage({ output }, { transfer: [output.buffer] })
  } catch (error) {
    const wrongPassword = (error as { code?: string })?.code === 'WRONG_PASSWORD'
    const message = wrongPassword
      ? data.action === 'unlock-pdf' ? 'That password did not open this PDF.' : 'This PDF already requires a password. Open an unlocked copy first.'
      : error instanceof Error && !('code' in error) ? error.message : 'This PDF could not be processed. Check that the file opens in a PDF reader.'
    self.postMessage({ error: message })
  }
}
