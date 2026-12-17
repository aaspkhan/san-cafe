import { useMemo, useState } from 'react'
import { rpc } from '../lib/supabase'
import { useToast } from '../lib/toast'
import { money } from '../lib/format'
import MenuBrowser from './MenuBrowser'
import CartLines, { buildLines, cartTotal, toPayload } from './CartLines'
import { Modal } from './ui'

// Staff: edit any order that is not served yet
export default function EditOrderModal({ order, tableId, customer, categories, items, sym, onClose, onSaved }) {
  const toast = useToast()
  const [cart, setCart] = useState(() =>
    Object.fromEntries((order.order_items || []).filter((i) => i.menu_item_id).map((i) => [i.menu_item_id, i.qty])))
  const [note, setNote] = useState(order.note || '')
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)

  const lines = useMemo(() => buildLines(cart, items, categories), [cart, items, categories])
  const setQty = (id, q) => setCart((c) => { const n = { ...c }; if (q <= 0) delete n[id]; else n[id] = q; return n })

  const save = async () => {
    setBusy(true)
    try {
      await rpc('staff_update_order', { p_order_id: order.id, p_items: toPayload(cart), p_note: note })
      toast(`Order #${order.order_no} updated`, 'success')
      onSaved?.()
      onClose()
    } catch (e) { toast(e.message, 'error') }
    setBusy(false)
  }

  return (
    <Modal
      wide={adding}
      title={`Edit #${order.order_no} · Table ${tableId} · ${customer}`}
      onClose={onClose}
      footer={
        <div className="row">
          <b style={{ fontSize: 18 }}>{money(cartTotal(lines), sym)}</b>
          <span className="spacer" />
          <button className="btn" onClick={onClose}>Close</button>
          <button className="btn btn-primary" disabled={busy || lines.length === 0 || lines.some((l) => l.problem)} onClick={save}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      }
    >
      <div className={adding ? 'grid-2' : ''}>
        {adding && (
          <div className="card" style={{ maxHeight: '60vh', overflow: 'auto' }}>
            <MenuBrowser categories={categories} items={items} cart={cart} setQty={setQty} sym={sym} showImages={false} compact />
          </div>
        )}
        <div>
          <CartLines lines={lines} setQty={setQty} sym={sym} />
          <button className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => setAdding((a) => !a)}>
            {adding ? 'Hide menu' : '＋ Add items'}
          </button>
          <div className="field" style={{ marginTop: 12 }}>
            <label className="label">Note for kitchen</label>
            <textarea className="textarea" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </div>
          {order.status !== 'pending' && <div className="small muted">⚠️ The kitchen has already started this order — tell the chef about the change.</div>}
        </div>
      </div>
    </Modal>
  )
}
