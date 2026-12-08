export class SigningCertificateError extends Error {}

export async function signPdf(bytes, certificate, password) {
  const { PDF, P12Signer } = await import('@libpdf/core')
  const document = await PDF.load(bytes)
  const keyBytes = new Uint8Array(await certificate.arrayBuffer())
  try {
    let signer
    try {
      signer = await P12Signer.create(keyBytes, password, { buildChain: false })
    } catch {
      throw new SigningCertificateError('Could not open the certificate. Check the password and choose a .p12 or .pfx file that contains the private key.')
    }
    const signed = await document.sign({ signer, level: 'B-B', digestAlgorithm: 'SHA-256' })
    return signed.bytes
  } finally {
    keyBytes.fill(0)
  }
}
