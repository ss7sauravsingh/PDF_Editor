import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { utilities } from './src/utilities/catalog'
import { toolGuides } from './src/site/toolGuides'
import { siteMetadata } from './scripts/site-metadata'

const { 'compress-pdf': compressPdf, ...otherUtilities } = utilities

const pages = {
  '': 'Your PDFs stay on your device.',
  'edit-pdf': toolGuides['edit-pdf'].title,
  about: 'About PDF Ninjaa',
  privacy: 'Privacy at PDF Ninjaa',
  'merge-pdf': toolGuides['merge-pdf'].title,
  'split-pdf': toolGuides['split-pdf'].title,
  'remove-pdf-pages': toolGuides['remove-pdf-pages'].title,
  'reorder-pdf-pages': toolGuides['reorder-pdf-pages'].title,
  'compress-pdf': compressPdf.title,
  'images-to-pdf': toolGuides['images-to-pdf'].title,
  ...Object.fromEntries(Object.entries(otherUtilities).map(([slug, tool]) => [slug, tool.title])),
}

const site = siteMetadata(pages)

export default defineConfig({
  base: './',
  plugins: [
    { name: 'dev-react-refresh-policy', apply: 'serve', transformIndexHtml: html => html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]+>/, '') },
    react(),
    site.plugin,
    viteStaticCopy({ targets: [
      ...['cmaps', 'standard_fonts', 'wasm', 'iccs'].map(folder => ({ src: `node_modules/pdfjs-dist/${folder}`, dest: 'pdf-resources' })),
      ...['@fontsource-variable/inter', '@fontsource-variable/roboto', '@fontsource-variable/noto-sans', '@fontsource-variable/noto-serif', '@fontsource/noto-sans-devanagari', 'dejavu-fonts-ttf'].map(p => ({ src: `node_modules/${p}/LICENSE`, dest: 'font-licenses', rename: { stripBase: true, base: p.split('/').at(-1)! + '.txt' } })),
    ] }),
  ],
  build: {
    // Font subsetting loads only during standard exports that need it.
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      input: { ...site.inputs, signRedirect: 'sign-pdf/index.html', jpgRedirect: 'jpg-to-pdf/index.html', reportProblem: 'report-problem/index.html' },
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (id.includes('/node_modules/lucide-react/')) return 'icons'
          if (id.includes('/node_modules/pdfjs-dist/')) return 'pdf-renderer'
          if (/\/node_modules\/(?:pdf-lib|@pdf-lib\/(?:standard-fonts|upng)|pako)\//.test(id)) return 'pdf-writer'
        },
      },
    },
  },
})
