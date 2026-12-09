# PDF Desk

PDF Desk is a free, open-source PDF editor that runs in your browser. Merge PDFs by appending files, or insert a PDF after the current page. Reorder pages with drag and drop or the move buttons. The React workspace includes a collapsible thumbnail pane, page navigation, grid views from 1 × 1 to 4 × 4, and fit or percentage zoom. The title bar can undo and redo up to 100 edits per document session.

The document viewer scrolls continuously and renders nearby pages as needed. Turn on **Page turns** in the bottom bar to flip pages or grids with the wheel, trackpad, Page Up/Page Down keys, or a swipe. Sustained scrolling keeps turning pages. Set **Page turn sensitivity** under **View → View settings**, where you can also select **Pagination** for button-based navigation.

### Add text and signatures

Choose **Annotate → Add text**, click the page, and type directly into the text box. The top toolbar controls font, size, bold, italic, text color, alignment, spacing, dimensions, fill, and border. Click away or choose **Save text** to keep your edits. Click existing text to edit it on the page.

Type or draw a visible signature, or choose a PNG, JPEG, or WebP image. After placement, select it to drag it, nudge it with the arrow keys, or resize it by dragging an edge or corner. Hold Shift during resizing to keep its proportions. Delete it from the ribbon or with Delete or Backspace. Check **Save for reuse on this device** to add it to the saved-signature menu beside **Add signature**. The menu previews the saved signatures and lets you place, edit, or remove them. **Export** creates the PDF in your browser and embeds visible signatures as images.

### Add sticky-note comments

Choose **Annotate → Add comment**, click where you want the note, and choose **Save comment** after typing. Click a saved note in the workspace to edit, move, or delete it. **Export** saves the notes as standard PDF annotations that compatible readers such as Acrobat can open in their comments panels.

### Sign and export with a certificate

In **Annotate**, choose **Sign and export**, select a PKCS#12 certificate bundle (`.p12` or `.pfx`) containing your private key, and enter its password if it has one. PDF Desk uses [LibPDF](https://github.com/LibPDF-js/core) to apply a **PAdES B-B** signature to the exported PDF. The certificate and password are used for this operation in the browser and stay out of reload recovery. If you need to add another approval signature, reopen the original signed PDF and sign without editing it.

### Verify digital signatures

Choose **Annotate → Verify signatures** to check the original PDF for the selected page. PDF Desk uses PKI.js to verify supported detached CMS and PAdES signatures, show the signer and issuer, and report whether the file has later updates after the signed revision. You can supply trusted CA certificates in PEM or DER format to check the signer’s certificate chain at the current date. Verification runs locally without the browser’s trust store, revocation lookups, or timestamp validation. The selected trust certificates stay in memory until you close the verifier.

### Work with page groups

Click a page and Shift-click another to select an inclusive range in the thumbnails or the main view. Ctrl-click or Command-click toggles one page in the selection. You can also check pages or groups in the thumbnail pane. Choose **Group** to combine the selected pages at the first selected position. Drag a thumbnail or use **Move earlier** and **Move later** to reorder individual pages inside a group. Drag a group header or use the group move buttons to move the whole group as a block. Groups contain pages only. Choose **Ungroup** to return the active group to individual pages. The downloaded PDF follows the workspace order.

Choose **Organize → Select pages** and enter workspace page numbers and ranges, such as **2, 8, 20–25**, to replace the current selection. Choose **Inverse selection** to swap selected and unselected pages. To save a subset, select the pages, open the arrow beside **Export**, and choose **Download selected pages only**. The new PDF follows the workspace order and leaves the open document intact.

### Bookmarks

Export preserves bookmark trees from the original PDFs, including nested entries and destinations. Bookmarks that point to pages go to those same pages after merging, inserting, or reordering. If you delete a bookmark's destination page, its entry stays in the tree without the page link.

Links on PDF pages also follow their destinations when those pages are moved. Relative website links in bookmarks and on pages retain their source document's base URL.

[Open PDF Desk](https://kemlewis.github.io/pdf-desk/)

## Privacy

The static host serves the application and its PDF libraries. PDF editing and export run locally, and the app makes no document uploads. By default, the browser saves a recovery copy of the workspace so reloading the same tab restores its files, edits, and undo history. Turn off **Keep a local recovery copy** under **View → View settings** to clear this tab's saved copy. Clearing PDF Desk's site data removes local recovery copies.

## Run locally

Use Node.js 22.14+ on the 22.x release line, or Node.js 24+.

```sh
npm ci
npm run dev
```

For a production build, run `npm run build` and `npm run preview`. The `dist/` directory can be served by a static HTTP server, including from a repository subpath.

## Deploy to GitHub Pages

1. Push this project to the `main` branch of a public GitHub repository.
2. In the repository, open **Settings → Pages** and choose **GitHub Actions** as the build and deployment source.
3. Open **Actions → Deploy to GitHub Pages** and run the workflow on `main`. Future pushes to `main` deploy automatically. The workflow run and the Pages settings show the published URL.

See [GitHub's custom Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## Editing limits

- This editor works with unencrypted PDFs.
- Added text uses built-in Helvetica, Times, or Courier where possible. PDF Desk embeds subsets of Noto Sans, Noto Sans JP, and Noto Emoji for supported fallback characters, using regular-weight outlines and monochrome emoji. The fonts are served with the app and loaded only when needed. Text stays selectable and searchable in the export. A character beyond the bundled font coverage produces a message with its Unicode code point.
- Page reordering, merging, and deletion copy the remaining pages into a new PDF. Interactive forms may be affected. Edits can invalidate signatures.

## License

The project code is [MIT licensed](LICENSE). It uses [React](https://github.com/facebook/react) (MIT) for the interface, [PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0) for rendering, and [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) for editing. The production build includes their license notices.

The bundled Noto fonts use the SIL Open Font License 1.1. [Sources and font notices](public/fonts/SOURCES.txt)
