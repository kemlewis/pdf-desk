import { Icon } from './Icon'
import { textFonts } from './text-layout'

const horizontal = [['left', 'Align left'], ['center', 'Align center'], ['right', 'Align right'], ['justify', 'Justify']]
const vertical = [['top', 'Align top'], ['middle', 'Align middle'], ['bottom', 'Align bottom']]

export function TextToolbar({ draft, editing, onChange, onSave, onCancel, onMove, onDelete }) {
  function toggle(icon, label, pressed, action) {
    return <button key={icon} type="button" className="small-icon" aria-label={label} title={label}
      aria-pressed={pressed} onClick={action}><Icon name={icon} size={16} /></button>
  }
  function measure(label, key, min, max, step = 1) {
    return <label title={label}>{label}<input type="number" aria-label={label} min={min} max={max} step={step}
      value={draft[key]} onChange={(event) => onChange(key, event.target.value)} /></label>
  }
  function color(label, key, fallback) {
    return <input type="color" aria-label={label} title={label} value={draft[key] ?? fallback}
      onChange={(event) => onChange(key, event.target.value)} />
  }
  return (
    <div className="text-format-toolbar" role="group" aria-label="Text formatting">
      <select aria-label="Font" title="Font" value={draft.family} onChange={(event) => onChange('family', event.target.value)}>
        {Object.entries(textFonts).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {measure('Size', 'size', 6, 96)}
      {toggle('bold', 'Bold', draft.bold, () => onChange('bold', !draft.bold))}
      {toggle('italic', 'Italic', draft.italic, () => onChange('italic', !draft.italic))}
      {color('Text color', 'color', '#000000')}
      <div className="text-format-group" role="group" aria-label="Horizontal alignment">
        {horizontal.map(([value, label]) => toggle(`align-${value}`, label, draft.align === value, () => onChange('align', value)))}
      </div>
      <div className="text-format-group" role="group" aria-label="Vertical alignment">
        {vertical.map(([value, label]) => toggle(`align-${value}`, label, draft.vertical === value, () => onChange('vertical', value)))}
      </div>
      {measure('Line spacing', 'lineSpacing', 1, 3, .1)}
      {measure('Width', 'boxWidth', 24, 14400)}
      {measure('Height', 'boxHeight', 18, 14400)}
      <div className="text-format-group" role="group" aria-label="Text box fill and border">
        {toggle('fill', 'Fill', Boolean(draft.fill), () => onChange('fill', draft.fill ? null : '#fff2ad'))}
        {color('Fill color', 'fill', '#fff2ad')}
        {toggle('border', 'Border', Boolean(draft.border), () => onChange('border', draft.border ? null : '#222222'))}
        {color('Border color', 'border', '#222222')}
        {draft.border && measure('Stroke', 'borderWidth', .25, 12, .25)}
      </div>
      {editing && <>
        <button type="button" className="small-icon" title="Move text" aria-label="Move text" onClick={onMove}><Icon name="cursor" size={16} /></button>
        <button type="button" className="small-icon" title="Delete text" aria-label="Delete text" onClick={onDelete}><Icon name="trash" size={16} /></button>
      </>}
      <button type="button" className="small-icon" title="Cancel" aria-label="Cancel text editing" onClick={onCancel}><Icon name="close" size={16} /></button>
      <button type="button" className="button primary" onClick={onSave}>Save text</button>
    </div>
  )
}
