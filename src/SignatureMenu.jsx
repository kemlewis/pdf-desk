import { useRef } from 'react'
import { Icon } from './Icon'

export function SignatureMenu({ signatures, disabled, placeDisabled, onPlace, onEdit, onDelete }) {
  const panel = useRef(null)
  function position(event) {
    const menu = panel.current
    const { left, bottom } = event.currentTarget.getBoundingClientRect()
    menu.style.left = `${Math.max(8, Math.min(left - 85, window.innerWidth - 308))}px`
    menu.style.top = `${bottom + 4}px`
  }
  return <>
    <button type="button" className="command signature-menu-trigger" aria-label="Saved signatures" title="Saved signatures"
      popoverTarget="saved-signatures" disabled={disabled} onClick={position}><Icon name="down" size={15} /></button>
    <div ref={panel} id="saved-signatures" popover="auto" className="signature-menu" aria-label="Saved signatures">
      <strong>Saved signatures</strong>
      {signatures.length === 0 ? <p>No saved signatures.</p> : <ul>{signatures.map((signature) => (
        <li key={signature.id}>
          <button className="saved-signature" type="button" disabled={placeDisabled}
            onClick={() => { panel.current.hidePopover(); onPlace(signature) }}>
            <img src={signature.png} alt="" /><span>{signature.label}</span>
          </button>
          <button className="small-icon" type="button" title="Edit saved signature" aria-label={`Edit ${signature.label}`}
            onClick={() => { panel.current.hidePopover(); onEdit(signature) }}><Icon name="text" size={15} /></button>
          <button className="small-icon" type="button" title="Delete saved signature" aria-label={`Delete ${signature.label}`}
            onClick={() => onDelete(signature.id)}><Icon name="trash" size={15} /></button>
        </li>
      ))}</ul>}
    </div>
  </>
}
