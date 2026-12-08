import assert from 'node:assert/strict'
import test from 'node:test'
import { PDFDocument } from 'pdf-lib'
import { signPdf, SigningCertificateError } from '../src/sign-pdf.js'

test('an invalid certificate is rejected and its working bytes are cleared', async () => {
  const document = await PDFDocument.create()
  document.addPage()
  const pdf = await document.save()
  const invalid = Uint8Array.from([14, 19, 71])
  const certificate = { arrayBuffer: async () => invalid.buffer }

  await assert.rejects(() => signPdf(pdf, certificate, ''), SigningCertificateError)
  assert.deepEqual(invalid, new Uint8Array(3))
})
