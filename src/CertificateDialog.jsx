import { useRef, useState } from 'react'
import { Icon } from './Icon'

export function CertificateDialog({ dialogRef, onSign }) {
  const [signing, setSigning] = useState(false)
  const [error, setError] = useState('')
  const certificate = useRef(null)
  const password = useRef(null)
  const pending = useRef(false)

  async function submit(event) {
    event.preventDefault()
    if (pending.current) return
    const file = certificate.current.files[0]
    if (!file?.size || !/\.(p12|pfx)$/i.test(file.name)) {
      setError('Choose a .p12 or .pfx certificate file.')
      certificate.current.focus()
      return
    }
    const secret = password.current.value
    password.current.value = ''
    pending.current = true
    setSigning(true)
    setError('')
    try {
      const message = await onSign(file, secret)
      if (message) {
        setError(message)
      } else {
        dialogRef.current.close()
      }
    } finally {
      pending.current = false
      setSigning(false)
    }
  }

  return (
    <dialog ref={dialogRef} aria-labelledby="certificate-heading"
      onCancel={(event) => { if (pending.current) event.preventDefault() }}
      onClose={() => {
        certificate.current.value = ''
        password.current.value = ''
        setError('')
      }}
      onDragOver={(event) => {
        event.stopPropagation()
        if (pending.current || event.target !== certificate.current) event.preventDefault()
      }}
      onDrop={(event) => {
        event.stopPropagation()
        if (pending.current || event.target !== certificate.current) event.preventDefault()
      }}>
      <form onSubmit={submit} autoComplete="off">
        <div className="dialog-heading">
          <h2 id="certificate-heading">Sign and export</h2>
          <button className="small-icon" type="button" aria-label="Close signing dialog" disabled={signing}
            onClick={() => dialogRef.current.close()}><Icon name="close" /></button>
        </div>
        <p>Apply a PAdES digital signature to the PDF you export. The certificate and password are used in this browser for this export only.</p>
        <label htmlFor="signing-certificate">Certificate (.p12 or .pfx)</label>
        <input ref={certificate} id="signing-certificate" type="file" accept=".p12,.pfx,application/x-pkcs12" required disabled={signing} />
        <label htmlFor="signing-password">Certificate password</label>
        <input ref={password} id="signing-password" type="password" autoComplete="off" disabled={signing}
          aria-describedby="certificate-password-help" />
        <p id="certificate-password-help" className="dialog-hint">Leave blank if your certificate has no password.</p>
        {error && <p className="error" role="alert">{error}</p>}
        {signing && <p role="status">Signing the PDF…</p>}
        <div className="dialog-actions">
          <button className="button neutral" type="button" disabled={signing} onClick={() => dialogRef.current.close()}>Cancel</button>
          <button className="button primary" type="submit" disabled={signing}>Sign and export</button>
        </div>
      </form>
    </dialog>
  )
}
