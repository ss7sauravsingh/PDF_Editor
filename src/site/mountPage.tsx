import type { ReactElement } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'

export function mountPage(page: ReactElement, hydrate = true) {
  const root = document.getElementById('root')!
  if (hydrate && root.hasAttribute('data-prerendered')) hydrateRoot(root, page)
  else createRoot(root).render(page)
}
