import { editorLaunches } from '../editorLaunch'

export const toolGuides = {
  'edit-pdf': {
    title: 'Free Online PDF Editor',
    intro: 'Add text, sign, and fill PDF forms in your browser. Your files stay on your device.',
    howTo: 'How to edit a PDF online',
    steps: [
      'Choose Open PDF or drop your file into the editor.',
      'Use Add Text, Image, or Comment to make changes. Open the Pages panel to remove, rotate, or reorder pages.',
      'Choose Download PDF to save a copy. You can export the entire document or just the pages you need.',
    ],
    questions: [
      { title: 'How do I sign a PDF?', answer: 'Open Image and choose an image of your signature. Place it on the page and adjust its size. To reuse it on other pages, select it and choose Apply to pages. This adds a visible signature image.' },
      { title: 'Will my PDF be uploaded?', answer: 'The editor opens, changes, and exports files in your browser. You can use it without an account, and the PDF stays on your device.' },
    ],
    related: [],
  },
  'sign-pdf': {
    title: editorLaunches.sign.title,
    intro: editorLaunches.sign.description,
    howTo: 'How to sign a PDF in your browser',
    steps: [
      'Choose the PDF you want to sign. The Image library opens in Signature mode.',
      'Choose a PNG, JPEG, or WebP signature image, or draw with your mouse, trackpad, or finger. Save the signature in the library.',
      'Select Place and click or tap the signature line in your PDF. Resize it as needed, then choose Download PDF to save a signed copy.',
    ],
    questions: [
      { title: 'Can I sign every page of a PDF?', answer: 'Place and select the signature first. Use Copy signature to all pages to repeat it across the document, or Apply to pages to choose specific pages and preview the placement.' },
      { title: 'What kind of signature does this add?', answer: 'PDF Ninjaa adds a visible signature image. If the recipient requires a certificate-based digital signature, use the signing method they specify.' },
    ],
    related: ['edit-pdf'],
  },
  'merge-pdf': {
    title: 'Merge PDF',
    intro: 'Combine two or more PDFs into one file for free. Preview and arrange them before you download.',
    howTo: 'How to merge PDF files online',
    steps: [
      'Choose two or more PDFs or drop them into the tool.',
      'Use the previews to identify your files. Drag them or use the arrows to set the order.',
      'Name the output and choose Merge and download.',
    ],
    questions: [
      { title: 'Can I keep the pages in a specific order?', answer: 'Yes. Each file keeps its own page order and is added to the combined PDF in the order you set. To combine only certain pages, extract those pages before you merge.' },
      { title: 'Are my files uploaded when I merge them?', answer: 'Combining files happens in your browser. This is useful when putting private documents such as invoices and receipts into one PDF.' },
    ],
    related: ['split-pdf', 'compress-pdf'],
  },
  'split-pdf': {
    title: 'Split PDF',
    intro: 'Extract selected pages or divide a PDF into separate files. Preview pages before you save them.',
    howTo: 'How to split a PDF or extract pages',
    steps: [
      'Open a PDF and check the page previews. Enlarge a preview when you need to read it.',
      'Select individual pages, enter separate ranges, or split the file at regular page intervals.',
      'Download a PDF for one group or a ZIP containing the separate PDFs for multiple groups.',
    ],
    questions: [
      { title: 'Can I extract pages that are out of sequence?', answer: 'Yes. Choose Extract pages and select the previews you need or enter page numbers and ranges such as 1, 3, and 5–8.' },
      { title: 'How can I save separate chapters from one PDF?', answer: 'Choose custom page ranges, then enter the first and last page for each chapter. Each range becomes a separate PDF in your download.' },
    ],
    related: ['merge-pdf', 'edit-pdf'],
  },
  'compress-pdf': {
    title: 'Compress PDF',
    intro: 'Reduce PDF file size in your browser while keeping searchable text. Choose how strongly to compress images.',
    howTo: 'How to reduce PDF file size online',
    steps: [
      'Choose the PDF you want to make smaller.',
      'Select Preserve quality, Balanced, or Smaller file. Use Balanced for a first pass on image-heavy files.',
      'Choose Compress PDF, then check the before-and-after size and download your file.',
    ],
    questions: [
      { title: 'Will compressing a PDF change image quality?', answer: 'Preserve quality leaves image quality intact. Balanced and Smaller file can reduce the quality of eligible images to save space. Use Preserve quality when fine image details matter.' },
      { title: 'Why did my PDF stay the same size?', answer: 'Some PDFs are already optimized. If the selected settings cannot make your file smaller, the original remains available to download.' },
    ],
    related: ['merge-pdf', 'split-pdf'],
  },
} as const

export type GuideTool = keyof typeof toolGuides
