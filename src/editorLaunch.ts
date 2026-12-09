export const editorLaunches = {
  merge: { title: 'Merge PDF', description: 'Choose two or more PDFs, then review the page order before downloading.', button: 'Choose PDFs' },
  extract: { title: 'Split & Extract Pages', description: 'Choose a PDF to extract pages or download page groups as separate files.', button: 'Choose PDF' },
  remove: { title: 'Remove Pages', description: 'Open a PDF, then use the options next to a page in the Pages sidebar to delete it.', button: 'Open PDF' },
  reorder: { title: 'Reorder Pages', description: 'Open a PDF, then drag page thumbnails or use the move options in the Pages sidebar.', button: 'Open PDF' },
  photos: { title: 'JPG to PDF', description: 'Choose JPG, PNG, or WebP images to combine into one PDF.', button: 'Choose images' },
}

export type EditorLaunch = keyof typeof editorLaunches

export function editorUrl(launch: EditorLaunch | 'editor') {
  return launch === 'editor' ? './edit-pdf/' : `./edit-pdf/?tool=${launch}`
}

export function getEditorLaunch(search: string): EditorLaunch | undefined {
  const launch = new URLSearchParams(search).get('tool')
  return launch && Object.hasOwn(editorLaunches, launch) ? launch as EditorLaunch : undefined
}
