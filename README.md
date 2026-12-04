# MoU Studio

MoU Studio edits, reviews, stamps and signs business PDFs in the browser. PDF bytes and images stay on the device. The original upload is read-only and exports go to new files. Uploaded signatures are image marks and require the user's authorization.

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

- Drop a PDF onto the application or choose **Open PDF**. **Try a sample PDF** opens a generated document for practice.
- Choose a tool, then click or drag on a page. Select an element to adjust its properties. Double-click text to edit it. Shift-click to select multiple elements. The Pages sidebar offers rotation, reordering, page insertion, duplication and extraction through selected-page export.
- Upload or draw an authorized signature in **Signature library**. Stamps have their own library. Select a placed object or group to preview and apply copies across pages. Open **Signing presets** through Settings or the welcome screen to create or reuse a signing block.
- Use **Replace Text** on extracted text or drag over a manually selected region. Visual replacement and whiteout hide existing content on the page. Use permanent replacement or redaction when the underlying content must be removed from the exported file.
- Save an editable `.mouproject` using the Save icon below the page list or via Settings. Project files may contain original unredacted PDFs and sensitive image assets. Preset JSON files can also include sensitive images.
- Audit notes and review marks are excluded from exports by default. Quick Fill profiles are session-only. Settings can opt into device storage for reusable signature and stamp assets and presets.

## PDF export behavior

Standard export preserves original page content and searchable text. A full export with the original page order keeps supported form fields and their existing values. Assembled and extracted PDFs flatten supported form appearances. The editor displays form appearances. Interactive form filling and XFA editing are outside its scope.

Visual replacement estimates font size and position from extracted text. Text in scanned files requires manual region selection. Text matching is approximate for unusual fonts and rotated text within a page. Standard export embeds DejaVu font subsets for supported searchable text styles. Complex scripts such as Hindi, unsupported characters and styles that require browser shaping are painted as high-resolution overlays using locally bundled fonts.

Permanent redaction forces sanitized export for affected pages. It creates a fresh PDF from a single composited image per page. Original streams, original image objects, text, attachments, metadata and form data are not copied. Search and interactive PDF features are lost. Review the marked areas and the resulting PDF before distributing it. Editing an already executed agreement requires prior authorization. Its original certificate-based signatures cannot remain valid in an edited export.

Large PDFs and raster exports are subject to browser memory and canvas limits. Try a lower DPI or export a page subset for exceptionally large pages. The selectable custom font names use locally bundled fonts with system fallback where appropriate.

## GitHub Pages

The build emits a static `dist/` directory with relative URLs, the PDF worker and supporting PDF assets. No Node.js process is required to serve `dist/` after building. Push to GitHub, select **Settings → Pages → Build and deployment → GitHub Actions**, then run the **Build and deploy MoU Studio** workflow or push to `main`. Pages support for a private repository depends on the GitHub plan. Confirm the published site's visibility fits your organization before sharing it.
