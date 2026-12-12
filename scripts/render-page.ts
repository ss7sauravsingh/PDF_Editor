import { createElement, type ReactElement } from 'react'
import { renderToString } from 'react-dom/server'
import App from '../src/App'
import About from '../src/about/About'
import Home from '../src/home/Home'
import ImagesToPdf from '../src/images/ImagesToPdf'
import Merge from '../src/merge/Merge'
import Reorder from '../src/reorder/Reorder'
import PdfPages from '../src/split/PdfPages'
import UtilityPage from '../src/utilities/UtilityPage'
import { utilities, type Utility } from '../src/utilities/catalog'

function pageView(slug: string): ReactElement {
  switch (slug) {
    case '': return createElement(Home)
    case 'about': return createElement(About)
    case 'edit-pdf': return createElement(App)
    case 'images-to-pdf': return createElement(ImagesToPdf)
    case 'merge-pdf': return createElement(Merge)
    case 'reorder-pdf-pages': return createElement(Reorder)
    case 'split-pdf':
    case 'remove-pdf-pages': return createElement(PdfPages, { tool: slug })
    default:
      if (Object.hasOwn(utilities, slug)) return createElement(UtilityPage, { utility: slug as Utility })
      throw new Error(`No page view for ${slug}`)
  }
}

export function renderPage(slug: string) {
  return renderToString(pageView(slug))
}
