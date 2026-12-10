export const editorLaunches = {
  sign: { url: './sign-pdf/', title: 'Sign PDF Online', description: 'Draw or add your signature for free. Your PDF and signature stay in your browser.', button: 'Choose PDF' },
  merge: { url: './merge-pdf/', title: 'Merge PDF', description: 'Choose two or more PDFs, then review the page order before downloading.', button: 'Choose PDFs' },
  extract: { url: './split-pdf/', title: 'Split & Extract Pages', description: 'Choose a PDF to extract pages or download page groups as separate files.', button: 'Choose PDF' },
  remove: { url: './edit-pdf/?tool=remove', title: 'Remove Pages', description: 'Open a PDF, then use the options next to a page in the Pages sidebar to delete it.', button: 'Open PDF' },
  reorder: { url: './edit-pdf/?tool=reorder', title: 'Reorder Pages', description: 'Open a PDF, then drag page thumbnails or use the move options in the Pages sidebar.', button: 'Open PDF' },
  photos: { url: './jpg-to-pdf/', title: 'JPG to PDF', description: 'Choose JPG, PNG, or WebP images to combine into one PDF.', button: 'Choose images' },
}

export type EditorLaunch = keyof typeof editorLaunches

export function editorUrl(launch: EditorLaunch | 'editor') {
  return launch === 'editor' ? './edit-pdf/' : editorLaunches[launch].url
}

export function getEditorLaunch(search: string, pageTool?: string): EditorLaunch | undefined {
  const launch = pageTool ?? new URLSearchParams(search).get('tool')
  return launch && Object.hasOwn(editorLaunches, launch) ? launch as EditorLaunch : undefined
}
