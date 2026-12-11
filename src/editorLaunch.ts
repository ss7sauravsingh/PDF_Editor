export const editorLaunches = {
  merge: { url: './merge-pdf/', title: 'Merge PDF', description: 'Choose two or more PDFs, then review the page order before downloading.', button: 'Choose PDFs' },
  extract: { url: './split-pdf/', title: 'Split & Extract Pages', description: 'Choose a PDF to extract pages or download page groups as separate files.', button: 'Choose PDF' },
  remove: { url: './remove-pdf-pages/', title: 'Remove Pages', description: 'Choose a PDF and mark the pages to remove.', button: 'Choose PDF' },
  reorder: { url: './reorder-pdf-pages/', title: 'Reorder Pages', description: 'Choose a PDF and arrange its pages in a new order.', button: 'Choose PDF' },
  photos: { url: './images-to-pdf/', title: 'Images to PDF', description: 'Choose JPG, PNG, or WebP images to combine into one PDF.', button: 'Choose images' },
}

export type EditorLaunch = keyof typeof editorLaunches

export function editorUrl(launch: EditorLaunch | 'editor') {
  return launch === 'editor' ? './edit-pdf/' : editorLaunches[launch].url
}

export function getEditorLaunch(search: string, pageTool?: string): EditorLaunch | undefined {
  const launch = pageTool ?? new URLSearchParams(search).get('tool')
  return launch && Object.hasOwn(editorLaunches, launch) ? launch as EditorLaunch : undefined
}
