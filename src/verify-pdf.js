import { fromBER, ObjectIdentifier, OctetString, Sequence } from 'asn1js'
import { Certificate, CertificateChainValidationEngine, ContentInfo, SignedData } from 'pkijs'
import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFSignature } from 'pdf-lib'

const decode = new TextDecoder('latin1')
const dataOid = '1.2.840.113549.1.7.1'
const essV1 = '1.2.840.113549.1.9.16.2.12'
const essV2 = '1.2.840.113549.1.9.16.2.47'
const hashes = {
  '1.3.14.3.2.26': 'SHA-1',
  '2.16.840.1.101.3.4.2.1': 'SHA-256',
  '2.16.840.1.101.3.4.2.2': 'SHA-384',
  '2.16.840.1.101.3.4.2.3': 'SHA-512',
}
const detachedFormats = new Set(['/adbe.pkcs7.detached', '/ETSI.CAdES.detached'])

function signedFields(document) {
  if (!document.catalog.AcroForm()) return []
  return document.getForm().getFields().flatMap((field) => {
    if (!(field instanceof PDFSignature)) return []
    const signature = field.acroField.V()
    return signature instanceof PDFDict ? [{ name: field.getName(), signature }] : []
  })
}

function getEntry(signature, name) {
  return signature.lookup(PDFName.of(name))
}

function signatureRange(signature) {
  const array = getEntry(signature, 'ByteRange')
  if (!(array instanceof PDFArray) || array.size() !== 4) return []
  return array.asArray().map((entry) => entry instanceof PDFNumber ? entry.asNumber() : NaN)
}

function equalBytes(left, right) {
  return left.length === right.length && left.every((byte, index) => byte === right[index])
}

async function signedRevision(bytes, field, format, contents) {
  const range = signatureRange(field.signature)
  const [start, prefixEnd, suffixStart, suffixSize] = range
  const end = suffixStart + suffixSize
  if (!range.every(Number.isSafeInteger) || start !== 0 || prefixEnd <= 0 ||
      suffixStart <= prefixEnd || suffixSize <= 0 || end > bytes.length) return null
  // The gap must be the direct hex Contents value, with every other byte in the revision covered.
  const key = decode.decode(bytes.subarray(Math.max(0, prefixEnd - 128), prefixEnd))
  const gap = decode.decode(bytes.subarray(prefixEnd, suffixStart))
  if (!/\/Contents[\x00\t\n\f\r ]*$/.test(key) || !/^<[0-9a-fA-F\x00\t\n\f\r ]+>$/.test(gap) ||
      !equalBytes(PDFHexString.of(gap.slice(1, -1).replace(/[\x00\t\n\f\r ]/g, '')).asBytes(), contents)) return null

  let last = end
  while (last && [0, 9, 10, 12, 13, 32].includes(bytes[last - 1])) last--
  if (decode.decode(bytes.subarray(last - 5, last)) !== '%%EOF') return null

  if (end < bytes.length) {
    const document = await PDFDocument.load(bytes.subarray(0, end), { updateMetadata: false })
    const original = signedFields(document).find(({ name }) => name === field.name)
    const originalRange = original && signatureRange(original.signature)
    if (originalRange?.length !== range.length || !originalRange.every((value, index) => value === range[index]) ||
        getEntry(original.signature, 'SubFilter')?.toString() !== format) return null
    const originalContents = getEntry(original.signature, 'Contents')
    if (!(originalContents instanceof PDFHexString) || !equalBytes(originalContents.asBytes(), contents)) return null
  }
  const data = new Uint8Array(prefixEnd + suffixSize)
  data.set(bytes.subarray(0, prefixEnd))
  data.set(bytes.subarray(suffixStart, end), prefixEnd)
  return { data: data.buffer, laterUpdates: end < bytes.length }
}

function children(value) {
  return value instanceof Sequence ? value.valueBlock.value : []
}

async function certificateMatches(attributes, certificate, required) {
  const binding = attributes.filter(({ type }) => type === essV1 || type === essV2)
  if (!binding.length) return !required
  // Check the signed certificate fingerprint, including the default SHA-256 in ESSCertIDv2.
  for (const { type, values } of binding) {
    const [id] = children(children(values[0])[0])
    const [first, second] = children(id)
    const explicitAlgorithm = first instanceof Sequence
    const [oid] = children(first)
    const hash = type === essV1 ? 'SHA-1' : explicitAlgorithm
      ? hashes[oid instanceof ObjectIdentifier ? oid.valueBlock.toString() : ''] : 'SHA-256'
    const fingerprint = explicitAlgorithm ? second : first
    if (values.length !== 1 || !hash || !(fingerprint instanceof OctetString)) return false
    const digest = await crypto.subtle.digest(hash, certificate.toSchema().toBER(false))
    if (!equalBytes(new Uint8Array(digest), new Uint8Array(fingerprint.getValue()))) return false
  }
  return true
}

function certName(name) {
  const commonName = name.typesAndValues.find(({ type }) => type === '2.5.4.3')
  return commonName?.value.valueBlock.value || name.typesAndValues
    .map(({ value }) => value.valueBlock.value).filter((value) => typeof value === 'string').join(', ') || 'Name unavailable'
}

async function certificateTrust(signer, certificates, roots) {
  const now = new Date()
  if (signer.notBefore.value > now || signer.notAfter.value < now) return 'Signer certificate is outside its validity period.'
  if (!roots.length) return 'No trusted CA certificates supplied.'
  try {
    const chain = new CertificateChainValidationEngine({
      certs: [...certificates.filter((cert) => cert instanceof Certificate && cert !== signer), signer],
      trustedCerts: roots,
      checkDate: now,
    })
    if ((await chain.verify({ passedWhenNotRevValues: true })).result) return 'Trusted by a supplied CA.'
  } catch {
    // Trust stays unestablished if this certificate path cannot be evaluated.
  }
  return 'No valid certificate chain to a supplied CA.'
}

async function verifyField(bytes, field, roots) {
  const { name, signature } = field
  const format = getEntry(signature, 'SubFilter')?.toString()
  if (!detachedFormats.has(format)) return { name, detail: 'This digital signature format is unsupported.' }
  const contents = getEntry(signature, 'Contents')
  if (!(contents instanceof PDFHexString)) return { name, detail: 'The signature contents are missing or unsupported.' }
  const raw = contents.asBytes()
  const revision = await signedRevision(bytes, field, format, raw)
  if (!revision) return { name, detail: 'The signed byte range could not be matched to a complete PDF revision.' }

  const cms = fromBER(raw)
  if (cms.offset < 0 || raw.subarray(cms.offset).some((byte) => byte !== 0)) {
    return { name, detail: 'The signature data is malformed.' }
  }
  const envelope = new ContentInfo({ schema: cms.result })
  if (envelope.contentType !== ContentInfo.SIGNED_DATA) return { name, detail: 'The signature data is unsupported.' }
  const signed = new SignedData({ schema: envelope.content })
  const { eContent, eContentType } = signed.encapContentInfo
  if (eContent || eContentType !== dataOid || signed.signerInfos.length !== 1) {
    return { name, detail: 'This signature does not contain a supported detached signer.' }
  }
  const info = signed.signerInfos[0]
  if (!hashes[info.digestAlgorithm.algorithmId]) return { name, detail: 'This signature digest algorithm is unsupported.' }
  const attributes = info.signedAttrs?.attributes ?? []
  if (attributes.length) {
    const types = attributes.filter(({ type }) => type === '1.2.840.113549.1.9.3')
    const digests = attributes.filter(({ type }) => type === '1.2.840.113549.1.9.4')
    const type = types[0]?.values[0]
    if (types.length !== 1 || types[0].values.length !== 1 || !(type instanceof ObjectIdentifier) ||
        type.valueBlock.toString() !== dataOid || digests.length !== 1 || digests[0].values.length !== 1 ||
        !(digests[0].values[0] instanceof OctetString)) return { name, detail: 'The signed attributes are malformed.' }
  }
  let verified
  try {
    verified = await signed.verify({ signer: 0, data: revision.data, extendedMode: true })
  } catch (error) {
    if (error.signerCertificate && error.message.includes("Message digest doesn't match")) {
      return { name, valid: false, detail: 'The signed bytes have changed or the signature data is damaged.' }
    }
    return { name, detail: 'The browser could not verify the signature or its signing algorithm.' }
  }
  const signer = verified.signerCertificate
  if (!verified.signatureVerified) return { name, valid: false, detail: 'The signature did not match the signed revision.' }
  if (!await certificateMatches(attributes, signer, format === '/ETSI.CAdES.detached')) {
    return { name, valid: false, detail: 'The signing certificate did not match the certificate bound to the signature.' }
  }
  return {
    name, valid: true, laterUpdates: revision.laterUpdates, signer: certName(signer.subject), issuer: certName(signer.issuer),
    trust: await certificateTrust(signer, signed.certificates ?? [], roots),
  }
}

export async function verifyPdf(file, roots = []) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const document = await PDFDocument.load(bytes, { updateMetadata: false })
  const results = []
  for (const field of signedFields(document)) {
    try {
      results.push(await verifyField(bytes, field, roots))
    } catch {
      results.push({ name: field.name, detail: 'The signature or its PDF revision could not be read.' })
    }
  }
  return results
}

export async function readTrustedCertificates(files) {
  const roots = []
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const pem = [...decode.decode(bytes).matchAll(/-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g)]
    const certificates = pem.length
      ? pem.map(([, body]) => Uint8Array.from(atob(body), (char) => char.charCodeAt(0)))
      : [bytes]
    for (const encoded of certificates) {
      const certificate = Certificate.fromBER(encoded)
      if (certificate.extensions?.some(({ extnID, parsedValue }) => extnID === '2.5.29.19' && parsedValue?.cA)) {
        roots.push(certificate)
      }
    }
  }
  if (!roots.length) throw new Error('Choose a PEM or DER file containing a CA certificate.')
  return roots
}
