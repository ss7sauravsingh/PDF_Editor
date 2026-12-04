import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteStaticCopy } from 'vite-plugin-static-copy'

export default defineConfig({
  base: './',
  plugins: [
    { name: 'dev-react-refresh-policy', apply: 'serve', transformIndexHtml: html => html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]+>/, '') },
    react(),
    viteStaticCopy({ targets: [
      ...['cmaps', 'standard_fonts', 'wasm', 'iccs'].map(folder => ({ src: `node_modules/pdfjs-dist/${folder}`, dest: 'pdf-resources' })),
      ...['@fontsource-variable/inter', '@fontsource-variable/roboto', '@fontsource-variable/noto-sans', '@fontsource-variable/noto-serif', '@fontsource/noto-sans-devanagari', 'dejavu-fonts-ttf'].map(p => ({ src: `node_modules/${p}/LICENSE`, dest: 'font-licenses', rename: { stripBase: true, base: p.split('/').at(-1)! + '.txt' } })),
    ] }),
  ],
  build: {
    // Font subsetting loads only during standard exports that need it.
    chunkSizeWarningLimit: 750,
    rollupOptions: { output: { manualChunks: { 'pdf-renderer': ['pdfjs-dist'], 'pdf-writer': ['pdf-lib'] } } },
  },
})
