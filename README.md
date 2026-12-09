# PDF Editor

PDF Editor edits, stamps and signs business PDFs in the browser. PDF bytes and images stay on the device. The original upload is read-only and exports go to new files. Uploaded signatures are image marks and require the user's authorization.

## Run locally

Use Node.js 24 and a current browser.

```bash
npm install
npm run dev
npm run test
npm run build
npm run preview
npx playwright install chromium
npm run test:e2e
```

The browser tests exercise the production build under `/PDF_Editor/`. Set `VERIFY_POPPLER=1` to add independent text extraction and pixel verification with `pdftotext` and `pdftoppm`. With `PDF_TEXT_PYTHON` set to a Python executable with `pypdf`, text verification uses that instead of `pdftotext`. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an existing Chromium installation. Test documents are generated from scratch.

## Use the editor

- On the PDF Ninjaa homepage, choose **Edit PDF** to open the full editor, or select a tool to go straight to its file picker. Tools marked **Coming soon** are planned.
- Drop a PDF onto the application or choose **Open PDF**.
- Choose **Merge PDF** to combine whole files. Add PDFs together or one at a time, check their previews, and drag files or use the arrows to set the order. Select **Merge and download** to save the result on your device. To organize individual pages in the editor, open the merged PDF there.
- Choose **Split & Extract Pages** to select pages from previews or by page number, define custom ranges, or divide the file every fixed number of pages. Tap a thumbnail to read the full page, zoom in, or jump to another page. The tool downloads one PDF or packages multiple PDFs in a ZIP. The editor also supports selected pages and custom groups under **Download PDF**.
- Choose **Images to PDF** to turn JPG, PNG, or WebP files into an editable PDF with one image per page.
- Choose **Compress PDF** to reduce file size with lossless or image compression. **PDF to JPG** exports one image or a ZIP for selected pages. **PDF to Text** extracts selectable text as UTF-8.
- Choose **Protect PDF** to require a password with AES-256 encryption. **Unlock PDF** uses the current PDF password. These tools create new files on your device.
- Use **Word to PDF**, **Excel to PDF**, **PowerPoint to PDF**, or **HTML to PDF** in a current Chrome or Edge release. The converters load an 80 MB LibreOffice WebAssembly engine on first use. Documents stay in the browser. The HTML tool uses saved files and embedded assets.
- Scroll in the PDF workspace to read from one page to the next. Use the page-view button in the bottom bar to switch to single-page view.
- Choose a tool, then click or drag on a page. Select an element to adjust its properties. Double-click text to edit it. Shift-click to select multiple elements. The Pages sidebar offers rotation, reordering, page insertion, duplication and extraction through selected-page export.
- Choose **Find** in the toolbar to search a PDF's text. For a fillable PDF, choose **Fill form** to update its text fields, checkboxes and choices. Select **Apply changes** to preview the updated form. Undo and Redo also work for form changes.
- Open **Shapes** to choose a shape and set its fill, border color, or opacity, then click or drag on the page. Use **Add comment**, click a page, and save the note. Select a comment marker to edit it. Standard PDF export keeps the notes as clickable annotations.
- Use **Image** on the toolbar and choose **Image** for ordinary images and stamps, or **Signature** to upload or draw an authorized signature. Select a placed object or group to preview and apply copies across pages. Open **Signing presets** from **Help and shortcuts** to create or reuse a signing block.
- After placing a signature, use **Copy signature to all pages** in Properties to repeat it at the same relative position. Undo removes the copies in one step.
- Use **Replace Text** on extracted text or drag over a manually selected region. Visual replacement and whiteout hide existing content on the page. Choose **Permanent replacement** in the Replace Text dialog when the underlying content must be removed from the exported file.
- Save an editable `.mouproject` using the Save icon below the page list or via Settings. Project files may contain original unredacted PDFs and sensitive image assets. Preset JSON files can also include sensitive images.
- Review annotations are excluded from exports by default. Settings can opt into device storage for signatures and presets. New regular images are stored for the current session unless included in an editable project or a preset.

## PDF export behavior

Standard export preserves original page content and searchable text. A full export with the original page order keeps supported form fields interactive, including changes made with **Fill form**. Assembled and extracted PDFs flatten supported form appearances. XFA and scripted form behavior are outside the form filler's scope.

Visual replacement estimates font size and position from extracted text. Text in scanned files requires manual region selection. Text matching is approximate for unusual fonts and rotated text within a page. Standard export embeds DejaVu font subsets for supported searchable text styles. Complex scripts such as Hindi, unsupported characters and styles that require browser shaping are painted as high-resolution overlays using locally bundled fonts.

Permanent replacements and redactions from older projects force sanitized export for affected pages. This creates a fresh PDF from a single composited image per page. Original streams, original image objects, text, attachments, metadata and form data are not copied. Search, comments added in the editor, and other interactive PDF features are lost. Review the marked areas and the resulting PDF before distributing it. Editing an already executed agreement requires prior authorization. Its original certificate-based signatures cannot remain valid in an edited export.

Large PDFs and raster exports are subject to browser memory and canvas limits. Try a lower DPI or export a page subset for exceptionally large pages. The selectable custom font names use locally bundled fonts with system fallback where appropriate.

## GitHub Pages

The build emits a static `dist/` directory with relative URLs, the PDF worker and supporting PDF assets. No Node.js process is required to serve `dist/` after building. Push to GitHub, select **Settings → Pages → Build and deployment → GitHub Actions**, then run the **Build and deploy PDF Editor** workflow or push to `main`. Pages support for a private repository depends on the GitHub plan. Confirm the published site's visibility fits your organization before sharing it.

The build prepares the pinned [LibreOffice WebAssembly engine](https://github.com/eze-paz/libreoffice-wasm/tree/v0.2.0), verifies its checksums, and serves it from the application's own origin. Run `npm run prepare:office` before using the document converters with the dev server.
