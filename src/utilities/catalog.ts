export const utilities = {
  'compress-pdf': { title: 'Compress PDF', description: 'Reduce the size of a PDF while keeping its text searchable.', accept: '.pdf,application/pdf', action: 'Compress PDF' },
  'pdf-to-jpg': { title: 'PDF to JPG', description: 'Save all or selected PDF pages as JPG images.', accept: '.pdf,application/pdf', action: 'Convert to JPG' },
  'pdf-to-text': { title: 'PDF to Text', description: 'Extract selectable text from all or selected PDF pages.', accept: '.pdf,application/pdf', action: 'Extract text' },
  'protect-pdf': { title: 'Protect PDF', description: 'Require a password to open a PDF using AES-256 encryption.', accept: '.pdf,application/pdf', action: 'Protect PDF' },
  'unlock-pdf': { title: 'Unlock PDF', description: 'Use the current password to save an unlocked copy.', accept: '.pdf,application/pdf', action: 'Unlock PDF' },
  'word-to-pdf': { title: 'Word to PDF', description: 'Convert a local Word document to PDF.', accept: '.doc,.docx,.odt,.rtf', action: 'Convert to PDF' },
  'excel-to-pdf': { title: 'Excel to PDF', description: 'Convert a local spreadsheet to PDF.', accept: '.xls,.xlsx,.ods', action: 'Convert to PDF' },
  'powerpoint-to-pdf': { title: 'PowerPoint to PDF', description: 'Convert a local slide deck to PDF.', accept: '.ppt,.pptx,.odp', action: 'Convert to PDF' },
  'html-to-pdf': { title: 'HTML to PDF', description: 'Convert a saved HTML document to PDF.', accept: '.html,.htm', action: 'Convert to PDF' },
} as const

export type Utility = keyof typeof utilities
export type OfficeTool = Extract<Utility, 'word-to-pdf' | 'excel-to-pdf' | 'powerpoint-to-pdf' | 'html-to-pdf'>
export const isOfficeTool = (tool: Utility): tool is OfficeTool => tool === 'word-to-pdf' || tool === 'excel-to-pdf' || tool === 'powerpoint-to-pdf' || tool === 'html-to-pdf'
