import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Plugin } from 'vite'
import { SiteFooter } from '../src/site/Chrome'
import { ToolGuide } from '../src/site/ToolGuide'
import { toolGuides, type GuideTool } from '../src/site/toolGuides'

const origin = 'https://pdfninjaa.com'
const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

export function siteMetadata(headings: Record<string, string>) {
  const pages = Object.entries(headings).map(([slug, heading]) => {
    const path = slug ? `${slug}/` : ''
    return { slug, heading, file: `${path}index.html`, url: `${origin}/${path}` }
  })
  const inputs = Object.fromEntries(pages.map(page => [page.slug || 'home', page.file]))

  const plugin: Plugin = {
    name: 'site-metadata',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        if (context.path === '/report-problem/index.html') {
          return html.replace('<!-- site-footer -->', renderToStaticMarkup(createElement(SiteFooter, { page: 'report' })))
        }
        const page = pages.find(entry => context.path === `/${entry.file}`)
        if (!page) return html
        const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1]
        const title = html.match(/<title>([^<]+)<\/title>/)?.[1]
        if (!title || !description) throw new Error(`Missing search metadata for ${page.file}`)

        const schema = !page.slug ? { '@type': 'WebSite', name: 'PDF Ninjaa' }
          : page.slug === 'about' || page.slug === 'privacy' ? undefined
            : { '@type': 'WebApplication', name: page.heading, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any modern browser', offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' } }
        const image = `${origin}/editor-preview.webp`
        const meta = `    <link rel="canonical" href="${page.url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="PDF Ninjaa" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${page.url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:alt" content="PDF Ninjaa editor displaying a sample agreement" />
    <meta name="twitter:card" content="summary_large_image" />
    ${schema ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...schema, url: page.url })}</script>` : ''}
    ${!page.slug || page.slug === 'privacy' ? '<script type="module" src="/src/site/analytics.ts"></script>' : ''}`

        const directory = page.slug ? '<p><a href="../#pdf-tools">All PDF tools</a></p>' : `
          <h2 id="pdf-tools">PDF tools</h2>
          <ul>${pages.filter(entry => entry.slug).map(entry => `<li><a href="./${entry.slug}/">${escapeHtml(entry.heading)}</a></li>`).join('')}</ul>`
        const guide = Object.hasOwn(toolGuides, page.slug)
          ? renderToStaticMarkup(createElement(ToolGuide, { tool: page.slug as GuideTool }))
          : ''
        const footer = renderToStaticMarkup(createElement(SiteFooter, {
          page: !page.slug ? 'home' : page.slug === 'about' || page.slug === 'privacy' ? page.slug : 'tool',
          compact: page.slug === 'edit-pdf' || page.slug === 'jpg-to-pdf',
        }))
        const shell = `<main style="max-width:72rem;margin:3rem auto;padding:0 1rem">
          <h1>${escapeHtml(page.heading)}</h1><p>${description}</p>
          ${guide}
          ${directory}
          <noscript><p>Enable JavaScript to use the browser-based PDF tools.</p></noscript>
        </main>`
        return html
          .replace('  </head>', `${meta}\n  </head>`)
          .replace('<div id="root"></div>', `<div id="root">${shell}${footer}</div>`)
          .replace('<!-- site-footer -->', footer)
      },
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n` })
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(page => `  <url><loc>${page.url}</loc></url>`).join('\n')}\n</urlset>\n` })
    },
  }
  return { plugin, inputs }
}
