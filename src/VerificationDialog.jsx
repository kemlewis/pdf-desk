import { useEffect, useState } from 'react'
import { Icon } from './Icon'

export function VerificationDialog({ dialogRef, file, onClose }) {
  const [roots, setRoots] = useState([])
  const [reading, setReading] = useState(false)
  const [rootError, setRootError] = useState('')
  const [report, setReport] = useState(null)

  useEffect(() => { dialogRef.current.showModal() }, [dialogRef])
  useEffect(() => {
    let current = true
    setReport(null)
    import('./verify-pdf.js').then(({ verifyPdf }) => verifyPdf(file, roots)).then(
      (signatures) => { if (current) setReport({ signatures }) },
      () => { if (current) setReport({ error: 'The PDF signatures could not be read.' }) },
    )
    return () => { current = false }
  }, [file, roots])

  async function chooseRoots(event) {
    const files = [...event.target.files]
    event.target.value = ''
    if (!files.length) return
    setReading(true)
    setRootError('')
    try {
      const { readTrustedCertificates } = await import('./verify-pdf.js')
      setRoots(await readTrustedCertificates(files))
    } catch {
      setRootError('Could not load CA certificates. Choose valid PEM or DER CA certificate files.')
    } finally {
      setReading(false)
    }
  }

  return (
    <dialog ref={dialogRef} onClose={onClose} aria-labelledby="verification-heading">
      <div className="dialog-heading">
        <h2 id="verification-heading">Verify signatures</h2>
        <button className="small-icon" type="button" aria-label="Close verification"
          onClick={() => dialogRef.current.close()}><Icon name="close" /></button>
      </div>
      <p className="dialog-hint">Checking the original file for this page, <strong>{file.name}</strong>.</p>
      <div className="verification-report" aria-live="polite">
        {report?.error && <p className="error">{report.error}</p>}
        {!report && <p>Checking signatures…</p>}
        {report?.signatures?.length === 0 && <p>No digital signature fields found.</p>}
        {report?.signatures?.map(({ name, valid, signer, issuer, laterUpdates, trust, detail }, index) => (
          <section key={index} className="verification-result">
            <h3>{name || `Signature ${index + 1}`}</h3>
            <p className={valid === false ? 'error' : undefined}><strong>{valid ? 'Signature valid' : valid === false ? 'Signature invalid' : 'Verification unavailable'}</strong></p>
            {detail && <p>{detail}</p>}
            {valid && <>
              <dl>
                <dt>Signed by</dt><dd>{signer}</dd>
                <dt>Issued by</dt><dd>{issuer}</dd>
                <dt>Certificate trust</dt><dd>{trust}</dd>
                <dt>Document</dt><dd>{laterUpdates
                  ? 'The signed revision is intact. This file contains later updates, which could include more signatures or edits.'
                  : 'The current PDF matches the signed revision.'}</dd>
              </dl>
            </>}
          </section>
        ))}
      </div>
      {report?.signatures?.some(({ valid }) => valid) && <>
        <label htmlFor="verification-roots">Trusted CA certificates</label>
        <p className="dialog-hint">Use PEM or DER CA certificates you already trust. This check uses today’s date and runs offline, without the browser’s trust store, revocation checks, or timestamp validation.</p>
        <input id="verification-roots" type="file" accept=".pem,.crt,.cer,.der" multiple disabled={reading} onChange={chooseRoots} />
        {rootError && <p className="error" role="alert">{rootError}</p>}
        {roots.length > 0 && <button className="button neutral verification-clear" type="button" disabled={reading}
          onClick={() => { setRoots([]); setRootError('') }}>Clear trusted certificates</button>}
      </>}
    </dialog>
  )
}
