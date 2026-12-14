import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer, type Plugin, type ViteDevServer } from 'vite'
import { SiteFooter } from '../src/site/Chrome'

const origin = 'https://pdfninjaa.com'
const siteName = 'PDF Ninjaa'
const shareImage = `${origin}/pdf-ninjaa-editor-preview-v2.jpg`
const shareImageAlt = 'PDF Ninjaa’s editor showing a sample agreement in the black and yellow interface'

export function siteMetadata(headings: Record<string, string>) {
  const pages = Object.entries(headings).map(([slug, heading]) => {
    const path = slug ? `${slug}/` : ''
    return { slug, heading, file: `${path}index.html`, url: `${origin}/${path}` }
  })
  const inputs = Object.fromEntries(pages.map(page => [page.slug || 'home', page.file]))

  let server: Promise<ViteDevServer> | undefined

  const plugin: Plugin = {
    name: 'site-metadata',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      async handler(html, context) {
        if (context.path === '/report-problem/index.html') {
          return html.replace('<!-- site-footer -->', renderToStaticMarkup(createElement(SiteFooter, { page: 'report' })))
        }
        const page = pages.find(entry => context.path === `/${entry.file}`)
        if (!page) return html
        const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1]
        const title = html.match(/<title>([^<]+)<\/title>/)?.[1]
        if (!title || !description) throw new Error(`Missing search metadata for ${page.file}`)

        const schema = !page.slug ? { '@type': 'WebSite', name: siteName, alternateName: new URL(origin).hostname }
          : page.slug === 'about' || page.slug === 'privacy' ? undefined
            : { '@type': 'WebApplication', name: page.heading, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any modern browser', offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' } }
        const meta = `    <link rel="canonical" href="${page.url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${siteName}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${page.url}" />
    <meta property="og:image" content="${shareImage}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${shareImageAlt}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${shareImage}" />
    <meta name="twitter:image:alt" content="${shareImageAlt}" />
    ${schema ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...schema, url: page.url })}</script>` : ''}
    ${!page.slug || page.slug === 'privacy' ? '<script type="module" src="/src/site/analytics.ts"></script>' : ''}`

        const document = html.replace('  </head>', `${meta}\n  </head>`)
        if (page.slug === 'privacy') {
          const footer = renderToStaticMarkup(createElement(SiteFooter, { page: 'privacy' }))
          return document.replace('<!-- site-footer -->', footer)
        }
        // Resolve browser asset imports with Vite while rendering the initial view in Node.
        server ??= createServer({
          configFile: false,
          appType: 'custom',
          optimizeDeps: { noDiscovery: true },
          server: { middlewareMode: true, ws: false, watch: null },
        })
        const { renderPage } = await (await server).ssrLoadModule('/scripts/render-page.ts') as typeof import('./render-page')
        const view = renderPage(page.slug)
        return document.replace('<div id="root"></div>', () =>
          `<div id="root" data-prerendered>${view}</div><noscript><p>Enable JavaScript to use the browser-based PDF tools.</p></noscript>`)
      },
    },
    async closeBundle() {
      if (server) await (await server).close()
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n` })
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(page => `  <url><loc>${page.url}</loc></url>`).join('\n')}\n</urlset>\n` })
    },
  }
  return { plugin, inputs }
}
