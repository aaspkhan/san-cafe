import { useEffect } from 'react'
import { STATUS } from '../lib/format'

export function VegMark({ veg }) {
  return <span className={`vegmark ${veg ? '' : 'non'}`} title={veg ? 'Veg' : 'Non-veg'} />
}

export function Stepper({ qty, onChange, max = 50 }) {
  return (
    <span className="stepper">
      <button type="button" aria-label="Less" onClick={() => onChange(qty - 1)}>−</button>
      <span>{qty}</span>
      <button type="button" aria-label="More" onClick={() => onChange(Math.min(max, qty + 1))}>+</button>
    </span>
  )
}

export function StatusBadge({ status }) {
  const s = STATUS[status] || { short: status, cls: '' }
  return <span className={`badge ${s.cls}`}>{s.short}</span>
}

export function Spinner() { return <div className="spinner" /> }

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
        <div className="sheet-head">
          <h3>{title}</h3>
          {onClose && <button className="x-btn" onClick={onClose} aria-label="Close">×</button>}
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  )
}

export function Switch({ checked, onChange, disabled }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" />
    </label>
  )
}
