# PDF Desk

PDF Desk is a free, open-source PDF editor that runs in your browser. Open or drop one or more PDFs, preview the pages, and download an edited copy. You can merge files, reorder and rotate pages, delete pages, and place text on a page.

[Open PDF Desk](https://kemlewis.github.io/pdf-desk/)

## Privacy

The static host serves the application and its PDF libraries. PDF files and edits are kept in browser memory, and the download is generated locally. The app makes no document uploads and uses no backend, account, analytics, or third-party CDN. Reloading the page clears the editing session.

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
- Added text uses the built-in Helvetica font and its supported character set.
- Page reordering, merging, and deletion copy the remaining pages into a new PDF. Document-level features such as bookmarks and interactive forms may be lost. Edits can invalidate signatures.

## License

The project code is [MIT licensed](LICENSE). It uses [PDF.js](https://github.com/mozilla/pdf.js) (Apache-2.0) for rendering and [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) for editing. The production build includes their license notices.
