export const utilities = {
  'compress-pdf': { title: 'Compress PDF', description: 'Reduce the size of a PDF while keeping its text searchable.', accept: '.pdf,application/pdf', action: 'Compress PDF' },
  'pdf-to-jpg': { title: 'PDF to JPG', description: 'Save all or selected PDF pages as JPG images.', accept: '.pdf,application/pdf', action: 'Convert to JPG' },
  'pdf-to-text': { title: 'PDF to Text', description: 'Extract selectable text from all or selected PDF pages.', accept: '.pdf,application/pdf', action: 'Extract text' },
  'protect-pdf': { title: 'Protect PDF', description: 'Require a password to open a PDF using AES-256 encryption.', accept: '.pdf,application/pdf', action: 'Protect PDF' },
  'unlock-pdf': { title: 'Unlock PDF', description: 'Use the current password to save an unlocked copy.', accept: '.pdf,application/pdf', action: 'Unlock PDF' },
} as const

export type Utility = keyof typeof utilities
