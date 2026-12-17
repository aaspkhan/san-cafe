import { useCallback, useEffect, useMemo, useState } from 'react'
import { rpc, supabase } from '../lib/supabase'
import { useSettings } from '../lib/settings'
import { useMenu } from '../lib/useMenu'
import { useToast } from '../lib/toast'
import { orderTotal, sessionTotal, useLiveSessions } from '../lib/useLiveSessions'
import { useBills } from '../lib/useBills'
import { fmtDateTime, fmtTime, minsAgo, money, todayIST } from '../lib/format'
import BillReceipt from '../components/BillReceipt'
import EditOrderModal from '../components/EditOrderModal'
import { Modal, Spinner, StatusBadge } from '../components/ui'

export function BillModal({ bill, settings, onClose, onPaid }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const pay = async (method) => {
    setBusy(true)
    try {
      await rpc('mark_bill_paid', { p_bill_id: bill.id, p_method: method })
      toast(`${bill.bill_no} paid by ${method.toUpperCase()}`, 'success')
      onPaid?.({ ...bill, payment_status: 'paid', payment_method: method })
    } catch (e) { toast(e.message, 'error') }
    setBusy(false)
  }
  return (
    <Modal
      title={`Bill ${bill.bill_no}`}
      onClose={onClose}
      footer={
        <div className="row row-wrap no-print">
          <button className="btn" onClick={() => window.print()}>🖨️ Print</button>
          <span className="spacer" />
          {bill.payment_status !== 'paid' ? (
            <>
              <span className="small muted">Paid by:</span>
              <button className="btn btn-primary" disabled={busy} onClick={() => pay('cash')}>💵 Cash</button>
              <button className="btn btn-primary" disabled={busy} onClick={() => pay('upi')}>📱 UPI</button>
              <button className="btn btn-primary" disabled={busy} onClick={() => pay('card')}>💳 Card</button>
            </>
          ) : <span className="badge badge-green">Paid · {bill.payment_method}</span>}
        </div>
      }
    >
      <div className="print-area"><BillReceipt bill={bill} settings={settings} /></div>
    </Modal>
  )
}

function GenerateModal({ session, settings, onClose, onDone }) {
  const toast = useToast()
  const sym = settings.currency_symbol
  const [discount, setDiscount] = useState('')
  const [busy, setBusy] = useState(false)

  const summary = useMemo(() => {
    const m = {}
    session.orders.filter((o) => o.status !== 'cancelled').forEach((o) => o.order_items.forEach((i) => {
      const k = i.item_name + '|' + i.unit_price
      m[k] = m[k] || { name: i.item_name, price: Number(i.unit_price), qty: 0 }
      m[k].qty += i.qty
    }))
    return Object.values(m).sort((a, b) => a.name.localeCompare(b.name))
  }, [session])

  const sub = summary.reduce((s, i) => s + i.price * i.qty, 0)
  const disc = Math.min(Math.max(Number(discount) || 0, 0), sub)
  const total = Math.round(sub - disc)
  const notServed = session.orders.filter((o) => ['pending', 'preparing', 'ready'].includes(o.status)).length

  const go = async () => {
    setBusy(true)
    try {
      const bill = await rpc('generate_bill', { p_session_id: session.id, p_discount: disc })
      toast(`Bill ${bill.bill_no} generated`, 'success')
      onDone(bill)
    } catch (e) { toast(e.message, 'error') }
    setBusy(false)
  }

  return (
    <Modal
      title={`Table ${session.table_id} · ${session.customer_name}`}
      onClose={onClose}
      footer={
        <button className="btn btn-primary btn-lg btn-block" disabled={busy || summary.length === 0} onClick={go}>
          {busy ? 'Generating…' : `✓ Mark delivered & generate bill · ${money(total, sym)}`}
        </button>
      }
    >
      {notServed > 0 && (
        <div className="card pad small" style={{ background: 'var(--amber-100)', marginBottom: 12 }}>
          {notServed} order{notServed > 1 ? 's are' : ' is'} not marked served yet. Generating the bill will mark everything as delivered.
        </div>
      )}
      {summary.map((i) => (
        <div key={i.name + i.price} className="line">
          <span className="qty">{i.qty}×</span><span>{i.name}</span>
          <span className="amt">{money(i.price * i.qty, sym)}</span>
        </div>
      ))}
      <div className="field" style={{ marginTop: 14 }}>
        <label className="label">Discount ({sym}, optional)</label>
        <input className="input" type="number" min="0" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
      </div>
      <div className="totals">
        <div className="r"><span>Subtotal</span><span>{money(sub, sym)}</span></div>
        {disc > 0 && <div className="r"><span>Discount</span><span>-{money(disc, sym)}</span></div>}
        <div className="r grand"><span>Total</span><span>{money(total, sym)}</span></div>
      </div>
    </Modal>
  )
}

export default function Cashier() {
  const { settings } = useSettings()
  const sym = settings.currency_symbol
  const toast = useToast()
  const { sessions, loading, reload } = useLiveSessions()
  const { categories, items } = useMenu()
  const today = todayIST()
  const { bills: todayBills, reload: reloadBills } = useBills(today, today)
  const [view, setView] = useState('tables')
  const [unpaid, setUnpaid] = useState([])
  const [billing, setBilling] = useState(null)
  const [showBill, setShowBill] = useState(null)
  const [editing, setEditing] = useState(null)

  const loadUnpaid = useCallback(async () => {
    const { data } = await supabase.from('bills').select('*').eq('payment_status', 'unpaid').order('created_at', { ascending: false })
    setUnpaid(data || [])
  }, [])
  useEffect(() => { loadUnpaid() }, [loadUnpaid, todayBills])

  const active = sessions
    .filter((s) => s.orders.some((o) => o.status !== 'cancelled'))
    .sort((a, b) => a.table_id - b.table_id || new Date(a.created_at) - new Date(b.created_at))

  const served = async (o) => {
    try { await rpc('set_order_status', { p_order_id: o.id, p_status: 'served' }); reload() }
    catch (e) { toast(e.message, 'error') }
  }

  const cancelSession = async (s) => {
    if (!window.confirm(`Cancel ALL orders of ${s.customer_name} (Table ${s.table_id})? No bill will be made.`)) return
    try { await rpc('cancel_session', { p_session_id: s.id }); toast('Cancelled'); reload() }
    catch (e) { toast(e.message, 'error') }
  }

  if (loading) return <Spinner />

  const paidToday = todayBills.filter((b) => b.payment_status === 'paid')
  const sumBy = (m) => paidToday.filter((b) => !m || b.payment_method === m).reduce((s, b) => s + Number(b.total), 0)

  return (
    <>
      <div className="page-title">
        <h1>Cashier</h1>
        <div className="seg">
          <button className={view === 'tables' ? 'active' : ''} onClick={() => setView('tables')}>Running tables ({active.length})</button>
          <button className={view === 'unpaid' ? 'active' : ''} onClick={() => setView('unpaid')}>Unpaid bills ({unpaid.length})</button>
          <button className={view === 'today' ? 'active' : ''} onClick={() => setView('today')}>Today's bills</button>
        </div>
      </div>

      <div className="stats">
        <div className="card stat"><div className="k">Collected today</div><div className="v">{money(sumBy(), sym)}</div></div>
        <div className="card stat"><div className="k">Cash</div><div className="v">{money(sumBy('cash'), sym)}</div></div>
        <div className="card stat"><div className="k">UPI</div><div className="v">{money(sumBy('upi'), sym)}</div></div>
        <div className="card stat"><div className="k">Card</div><div className="v">{money(sumBy('card'), sym)}</div></div>
      </div>

      {view === 'tables' && (
        active.length === 0 ? <div className="empty">No running tables. New orders will appear here automatically.</div> : (
          <div className="cards-grid">
            {active.map((s) => (
              <div key={s.id} className="card">
                <div className="k-head" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
                  <span className="k-table">T{s.table_id}</span>
                  <div>
                    <div className="bold">{s.customer_name}</div>
                    <div className="tiny muted">{s.source === 'qr' ? '📱 QR' : '🧑‍🍳 Staff'} · since {fmtTime(s.created_at)} · {minsAgo(s.created_at)}</div>
                  </div>
                  <span className="spacer" />
                  <b style={{ fontSize: 18 }}>{money(sessionTotal(s), sym)}</b>
                </div>
                <div className="pad" style={{ paddingTop: 8 }}>
                  {s.orders.map((o) => (
                    <div key={o.id} style={{ padding: '8px 0', borderBottom: '1px dashed var(--line)', opacity: o.status === 'cancelled' ? 0.5 : 1 }}>
                      <div className="row">
                        <span className="bold small">#{o.order_no}</span>
                        <StatusBadge status={o.status} />
                        <span className="spacer" />
                        <span className="small">{money(orderTotal(o), sym)}</span>
                      </div>
                      <div className="small muted" style={{ marginTop: 3 }}>
                        {o.order_items.map((i) => `${i.qty}× ${i.item_name}`).join(', ')}
                      </div>
                      {!['served', 'cancelled'].includes(o.status) && (
                        <div className="row" style={{ marginTop: 6 }}>
                          <button className="btn btn-sm" onClick={() => setEditing({ ...o, table_id: s.table_id, customer: s.customer_name })}>✏️ Edit</button>
                          <button className="btn btn-sm" onClick={() => served(o)}>✓ Mark delivered</button>
                        </div>
                      )}
                    </div>
                  ))}
                  <button className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={() => setBilling(s)}>🧾 Generate bill</button>
                  <button className="btn btn-ghost btn-sm btn-block" style={{ marginTop: 4, color: 'var(--red)' }} onClick={() => cancelSession(s)}>Cancel this table's orders</button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {(view === 'unpaid' || view === 'today') && (
        <BillTable bills={view === 'unpaid' ? unpaid : todayBills} sym={sym} onOpen={setShowBill} />
      )}

      {billing && (
        <GenerateModal
          session={billing}
          settings={settings}
          onClose={() => setBilling(null)}
          onDone={(bill) => { setBilling(null); setShowBill(bill); reload(); reloadBills() }}
        />
      )}
      {showBill && (
        <BillModal
          bill={showBill}
          settings={settings}
          onClose={() => setShowBill(null)}
          onPaid={(b) => { setShowBill(b); reloadBills() }}
        />
      )}
      {editing && (
        <EditOrderModal
          order={editing}
          tableId={editing.table_id}
          customer={editing.customer}
          categories={categories}
          items={items}
          sym={sym}
          onClose={() => setEditing(null)}
          onSaved={reload}
        />
      )}
    </>
  )
}

export function BillTable({ bills, sym, onOpen }) {
  if (!bills.length) return <div className="empty">No bills.</div>
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr><th>Bill</th><th>Time</th><th>Table</th><th>Customer</th><th>Total</th><th>Status</th><th /></tr>
        </thead>
        <tbody>
          {bills.map((b) => (
            <tr key={b.id}>
              <td className="bold">{b.bill_no}</td>
              <td>{fmtDateTime(b.created_at)}</td>
              <td>T{b.table_id}</td>
              <td>{b.customer_name}</td>
              <td className="bold">{money(b.total, sym)}</td>
              <td>{b.payment_status === 'paid'
                ? <span className="badge badge-green">Paid · {b.payment_method}</span>
                : <span className="badge badge-red">Unpaid</span>}</td>
              <td><button className="btn btn-sm" onClick={() => onOpen(b)}>Open</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
