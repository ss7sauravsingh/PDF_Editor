import { createHash } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const tag = 'v0.2.0'
const project = 'eze-paz/libreoffice-wasm'
const release = `https://github.com/${project}/releases/download/${tag}`
const raw = `https://raw.githubusercontent.com/${project}/${tag}`
const cache = process.env.PDF_NINJAA_OFFICE_CACHE || `node_modules/.cache/pdfninjaa-office/${tag}`
const output = `public/office-runtime/${tag}`
const assets = {
  'soffice.js.gz': 'edac977a054d0368bcb888dde14dd0316dd7b3239b893f1477996d8f44ea1fb6',
  'soffice.wasm.gz': 'e1c64d5c9b6064165c5db990f4ec7906c33808dab7e1e54a77e1f77d7f4b91d4',
  'soffice.data.gz': '853808776c063a5a9d3268edeef8b935c2e8642cb1b39f69136b1c75f72876eb',
  'soffice.data.js.metadata.gz': '3fd87295c32661396afe619810b604761520c1c56061f7a90d1690546c587c30',
}
const source = {
  'engine.html': 'fa9a8c2e3f26ecb815a337f0960cc9b188831bf6a8f2ffda7d67abc1e0012450',
  'coop.js': 'a7ed1badf4b3d5bf7d2c4117e097d0aaa724e0f26cf6f216fe5e9fae9f110a2b',
  LICENSE: '5dbbc09136fa6cbb2b010dbdac08ad6a75c042eeb33fde81dfe82bb3eb819c46',
  'licenses/LibreOffice-LICENSE.txt': '0a56584865fa7fb441cbb230810445d2f5a14fc29be7860c4943f4e3be5d254e',
  'licenses/LibreOffice-NOTICE.txt': '8d34210ebbfaee4ba258ef7b30c3044170f356ab82c8259c81b53860bcdeef7b',
}
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

async function fetchVerified(base, path, expected) {
  const target = join(cache, path.split('/').at(-1))
  const saved = await readFile(target).catch(() => undefined)
  if (saved && digest(saved) === expected) return saved
  let error
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`${base}/${path}`, { signal: AbortSignal.timeout(120_000) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const bytes = Buffer.from(await response.arrayBuffer())
      if (digest(bytes) !== expected) throw new Error('SHA-256 did not match')
      await writeFile(target, bytes)
      return bytes
    } catch (failure) { error = failure }
  }
  throw new Error(`Could not prepare the Office runtime file ${path}.`, { cause: error })
}

function secureEngine(bytes) {
  const registry = '<?xml version="1.0"?><oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item></oor:items>'
  const html = bytes.toString('utf8')
    .replace("parent.postMessage(msg, '*',", 'parent.postMessage(msg, location.origin,')
    .replace("window.addEventListener('message', (e) => {", "window.addEventListener('message', async (e) => {")
    .replace("const d = e.data;\n    if (!d", "if (e.source !== parent || e.origin !== location.origin) return;\n    const d = e.data;\n    if (!d")
    .replace('    window.Module = {', `
    const decompress = async (file) => {
      const response = await fetch(BIN + file + '.bin?v=' + V);
      if (!response.ok || !response.body) throw new Error('Could not load ' + file);
      return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    };
    let packages;
    try { packages = await Promise.all([decompress('soffice.wasm'), decompress('soffice.data')]); }
    catch (error) { finish(-1, error.message); return; }
    window.Module = {
      wasmBinary: packages.shift(),
      getPreloadedPackage: () => packages.shift(),`)
    .replace("FS.mkdirTree('/tmp/in'); FS.mkdirTree('/tmp/out');",
      `FS.mkdirTree('/tmp/in'); FS.mkdirTree('/tmp/out'); FS.mkdirTree('/tmp/profile/user'); FS.writeFile('/tmp/profile/user/registrymodifications.xcu', ${JSON.stringify(registry)});`)
  const inline = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  if (!inline?.includes('registrymodifications.xcu') || !inline.includes('e.origin !== location.origin') || !inline.includes('getPreloadedPackage')) {
    throw new Error('Office engine settings could not be applied.')
  }
  const hash = createHash('sha256').update(inline).digest('base64')
  const csp = `default-src 'none'; script-src 'self' blob: 'unsafe-eval' 'sha256-${hash}'; connect-src 'self' blob:; frame-src 'self' about: blob:; style-src 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' blob: data:; form-action 'none'; base-uri 'none'`
  return html.replace('<meta charset="UTF-8">', `<meta charset="UTF-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`)
}

await mkdir(cache, { recursive: true })
await mkdir(join(output, 'bin'), { recursive: true })
await mkdir(join(output, 'licenses'), { recursive: true })
for (const [name, sha] of Object.entries(assets)) {
  const bytes = await fetchVerified(release, name, sha)
  const unpacked = join(output, 'bin', name.slice(0, -3))
  if (name === 'soffice.wasm.gz' || name === 'soffice.data.gz') {
    await writeFile(`${unpacked}.bin`, bytes)
    await rm(unpacked, { force: true })
    await rm(join(output, 'bin', name), { force: true })
  } else {
    await writeFile(unpacked, gunzipSync(bytes))
  }
}
for (const [name, sha] of Object.entries(source)) {
  const bytes = await fetchVerified(raw, name, sha)
  await writeFile(join(output, name), name === 'engine.html' ? secureEngine(bytes) : bytes)
}
console.log(`Prepared the local Office conversion engine (${tag}).`)
