import { cp } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  esbuild: { jsx: 'automatic' },
  plugins: [{
    name: 'pdfjs-support-files',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url === '/LICENSE.txt') request.url = '/LICENSE'
        next()
      })
    },
    async writeBundle({ dir }) {
      await Promise.all(['cmaps', 'standard_fonts', 'wasm', 'iccs'].map((folder) =>
        cp(fileURLToPath(new URL(`./node_modules/pdfjs-dist/${folder}`, import.meta.url)),
          `${dir}/pdfjs/${folder}`, { recursive: true }),
      ))
      await cp('LICENSE', `${dir}/LICENSE.txt`)
      await cp('node_modules/pdfjs-dist/LICENSE', `${dir}/PDFJS-LICENSE.txt`)
      await cp('node_modules/pdf-lib/LICENSE.md', `${dir}/PDF-LIB-LICENSE.txt`)
      await cp('node_modules/react/LICENSE', `${dir}/REACT-LICENSE.txt`)
      await cp('node_modules/signature_pad/LICENSE', `${dir}/SIGNATURE-PAD-LICENSE.txt`)
      await cp('node_modules/@libpdf/core/LICENSE.md', `${dir}/LIBPDF-LICENSE.txt`)
      await cp('node_modules/pkijs/LICENSE', `${dir}/PKIJS-LICENSE.txt`)
      await cp('node_modules/asn1js/LICENSE', `${dir}/ASN1JS-LICENSE.txt`)
      await cp('node_modules/pdfjs-dist/LICENSE', `${dir}/LIBPDF-FONTBOX-LICENSE.txt`)
      await cp('node_modules/@tanstack/react-virtual/LICENSE', `${dir}/TANSTACK-REACT-VIRTUAL-LICENSE.txt`)
      await cp('node_modules/@tanstack/virtual-core/LICENSE', `${dir}/TANSTACK-VIRTUAL-CORE-LICENSE.txt`)
    },
  }],
})
