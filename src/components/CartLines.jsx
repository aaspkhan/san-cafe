import { isCategoryOpen, money } from '../lib/format'
import { Stepper, VegMark } from './ui'

// cart map -> array of lines with any problem (out of stock etc.)
export function buildLines(cart, items, categories) {
  const byId = Object.fromEntries(items.map((i) => [i.id, i]))
  const catById = Object.fromEntries(categories.map((c) => [c.id, c]))
  return Object.entries(cart)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => {
      const it = byId[id]
      if (!it) return { id, name: 'Removed item', price: 0, qty, problem: 'No longer on the menu' }
      const cat = catById[it.category_id]
      let problem = ''
      if (!it.is_active) problem = 'No longer on the menu'
      else if (!it.in_stock) problem = 'Out of stock — please remove'
      else if (cat && !isCategoryOpen(cat)) problem = 'Not available at this time'
      return { id, name: it.name, price: Number(it.price), qty, is_veg: it.is_veg, problem }
    })
}

export function cartTotal(lines) {
  return lines.reduce((s, l) => s + l.price * l.qty, 0)
}

export function toPayload(cart) {
  return Object.entries(cart).filter(([, q]) => q > 0).map(([menu_item_id, qty]) => ({ menu_item_id, qty }))
}

export default function CartLines({ lines, setQty, sym = '₹' }) {
  if (!lines.length) return <p className="muted center">No items added yet.</p>
  return (
    <div>
      {lines.map((l) => (
        <div key={l.id} className="line" style={{ alignItems: 'flex-start', padding: '10px 0', borderBottom: '1px dashed var(--line)' }}>
          <div style={{ paddingTop: 3 }}><VegMark veg={l.is_veg !== false} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="bold">{l.name}</div>
            <div className="small muted">{money(l.price, sym)} × {l.qty} = <b style={{ color: 'var(--ink)' }}>{money(l.price * l.qty, sym)}</b></div>
            {l.problem && <div className="error-text">{l.problem}</div>}
          </div>
          <Stepper qty={l.qty} onChange={(n) => setQty(l.id, n)} />
        </div>
      ))}
    </div>
  )
}
