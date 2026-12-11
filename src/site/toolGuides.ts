export const toolGuides = {
  'edit-pdf': {
    title: 'Free Online PDF Editor',
    intro: 'Add text, sign, and fill PDF forms in your browser. Your files stay on your device.',
    summary: 'Editing and signing guide',
    howTo: 'How to edit a PDF online',
    steps: [
      'Choose Open PDF or drop your file into the editor.',
      'Use Add Text, Image, or Comment to make changes. Open the Pages panel to remove, rotate, or reorder pages.',
      'Choose Download PDF to save a copy. You can export the entire document or just the pages you need.',
    ],
    questions: [
      { title: 'How to sign a PDF online', answer: 'Open your PDF, choose Image, then set Image type to Signature. Draw with your mouse or finger, or choose a PNG, JPEG, or WebP image from your device. Save the signature, choose Place, then click or tap the signature line. Use Download PDF to save a signed copy.' },
      { title: 'How do I sign several pages?', answer: 'Select the placed signature and choose Copy signature to all pages. Use Apply to pages to choose specific pages or preview the placement.' },
      { title: 'What kind of signature does the editor add?', answer: 'The editor adds a visible signature image. If your recipient requires a certificate-based digital signature, use the signing method they specify.' },
      { title: 'Will my PDF be uploaded?', answer: 'The editor opens, changes, and exports files in your browser. You can use it without an account, and the PDF stays on your device.' },
    ],
    related: [],
  },
  'merge-pdf': {
    title: 'Merge PDF',
    intro: 'Combine two or more PDFs into one file for free. Preview and arrange them before you download.',
    summary: 'PDF merging guide',
    howTo: 'How to merge PDF files online',
    steps: [
      'Select Choose PDFs or drop two or more PDFs onto the page. Use Add PDFs to include more files.',
      'Check the previews under Files in order. Drag a file or use the up and down arrows to move it. The file at the top comes first in the merged PDF.',
      'Enter an Output file name or keep merged.pdf. Select Merge and download to save your combined PDF.',
    ],
    questions: [
      { title: 'Can I merge only certain pages?', answer: 'Use Split PDF to extract the pages you want first. Then add those PDFs to the merge list. Each file keeps its internal page order.' },
      { title: 'Is there a file size limit?', answer: 'The source PDFs must be 300 MB or less in total. Large PDFs can take longer to merge on devices with less memory.' },
      { title: 'Can I merge a password-protected PDF?', answer: 'If you have permission and know the password, use Unlock PDF to save an unlocked copy first. Add that copy to the merge list.' },
      { title: 'What happens to form fields and digital signatures?', answer: 'Visible form values carry over as read-only content. Certificate-based signatures are invalidated or removed in the merged copy.' },
      { title: 'Are my files uploaded when I merge them?', answer: 'Your browser opens, previews, and merges the PDFs on your device. You can use the tool for free without an account.' },
    ],
    related: ['split-pdf', 'compress-pdf'],
  },
  'split-pdf': {
    title: 'Split PDF',
    intro: 'Extract selected pages or divide a PDF into separate files. Preview pages before you save them.',
    summary: 'PDF splitting guide',
    howTo: 'How to split a PDF or extract pages',
    steps: [
      'Select Choose PDF or drop one PDF onto the page. Open a thumbnail to see a larger preview and zoom in.',
      'Under Split method, choose Extract pages for a selection, Custom ranges for separate sections, or Every N pages for groups of the same size.',
      'Select Download PDF for one file or Download ZIP to save multiple PDFs together.',
    ],
    questions: [
      { title: 'Can I extract pages that are scattered through the PDF?', answer: 'Yes. In Extract pages, use the Page buttons below the thumbnails or enter numbers and ranges such as 1, 3, 5–8. The new PDF keeps the original page order.' },
      { title: 'How do I save chapters as separate PDFs?', answer: 'Choose Custom ranges, enter the From and To page for the first chapter, then use Add range for each additional chapter. Each page can belong to one range.' },
      { title: 'Why did I get a ZIP file?', answer: 'When your split creates multiple PDFs, the tool puts them in one ZIP. Open the ZIP to access each PDF. With Every N pages, the final PDF can have fewer pages.' },
      { title: 'What is the file size limit?', answer: 'You can split one PDF up to 300 MB at a time.' },
      { title: 'Is my PDF uploaded?', answer: 'Your browser opens, previews, and splits the PDF on your device. Your original file stays intact, and no account is needed.' },
    ],
    related: ['merge-pdf', 'edit-pdf'],
  },
  'remove-pdf-pages': {
    title: 'Remove Pages',
    intro: 'Preview and remove unwanted PDF pages, then download a copy with the pages you keep.',
    summary: 'Removing pages guide',
    howTo: 'How to remove pages from a PDF',
    steps: [
      'Select Choose PDF or drop a PDF onto the page. Open any thumbnail to zoom in and check the content.',
      'Use the Page buttons to mark pages for removal, or enter their numbers under Pages to remove. Select a marked page again to keep it.',
      'Check how many pages will remain, then select Download PDF to save a new copy.',
    ],
    questions: [
      { title: 'Can I remove several pages at once?', answer: 'Yes. Mark multiple pages in the gallery, or enter page numbers and ranges such as 2, 5–7. The remaining pages keep their original order.' },
      { title: 'Can I change my selection before downloading?', answer: 'Yes. Select a marked page again to keep it, edit the page numbers, or choose Clear to start your selection over.' },
      { title: 'Why can’t I remove every page?', answer: 'The exported PDF needs at least one page. Unmark a page you want to keep to enable the download.' },
      { title: 'Is my original PDF changed or uploaded?', answer: 'Your browser processes the file on your device. The tool downloads a separate PDF and leaves your original file intact.' },
    ],
    related: ['split-pdf', 'edit-pdf'],
  },
  'reorder-pdf-pages': {
    title: 'Reorder Pages',
    intro: 'Preview and rearrange PDF pages, then download a copy in your new order.',
    summary: 'Reordering pages guide',
    howTo: 'How to reorder pages in a PDF',
    steps: [
      'Select Choose PDF or drop a PDF onto the page. Open any thumbnail for a larger preview.',
      'Drag a page by its handle and drop it on the position you want. For a move across preview groups, enter the Current position and New position under Move a page, then select Move page.',
      'Review the positions in the gallery, then select Download PDF to save the reordered copy.',
    ],
    questions: [
      { title: 'Can I rearrange pages on a phone?', answer: 'Yes. Press and drag the handle on a page card. Scroll normally by swiping outside the handle.' },
      { title: 'How do I move a page from the end to the beginning?', answer: 'In Move a page, enter the page’s current position and enter 1 as the new position. The gallery shows the page in its new place.' },
      { title: 'Can I use a keyboard?', answer: 'Focus a drag handle and use the arrow keys to move that page one position at a time, or use the Move a page fields for any position.' },
      { title: 'What happens to my original PDF?', answer: 'The tool creates a separate PDF in your browser. The original stays intact on your device.' },
      { title: 'What happens to forms and digital signatures?', answer: 'Visible form values carry over as read-only content. Certificate-based signatures are invalidated or removed in the reordered copy.' },
    ],
    related: ['remove-pdf-pages', 'split-pdf'],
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
