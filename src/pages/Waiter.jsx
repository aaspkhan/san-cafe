import { useEffect, useMemo, useState } from 'react'
import { rpc, supabase } from '../lib/supabase'
import { useSettings } from '../lib/settings'
import { useMenu } from '../lib/useMenu'
import { useToast } from '../lib/toast'
import { orderTotal, useLiveSessions } from '../lib/useLiveSessions'
import { fmtTime, minsAgo, money } from '../lib/format'
import MenuBrowser from '../components/MenuBrowser'
import CartLines, { buildLines, cartTotal, toPayload } from '../components/CartLines'
import EditOrderModal from '../components/EditOrderModal'
import { Spinner, StatusBadge } from '../components/ui'

export default function Waiter() {
  const { settings } = useSettings()
  const sym = settings.currency_symbol
  const toast = useToast()
  const { categories, items, loading } = useMenu()
  const { sessions, reload } = useLiveSessions()

  const [tables, setTables] = useState([])
  const [view, setView] = useState('new')
  const [tableId, setTableId] = useState(null)
  const [target, setTarget] = useState('new') // 'new' or a session id
  const [name, setName] = useState('')
  const [cart, setCart] = useState({})
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    supabase.from('cafe_tables').select('*').eq('is_active', true).order('id').then(({ data }) => setTables(data || []))
  }, [])

  const byTable = useMemo(() => {
    const m = {}
    sessions.forEach((s) => {
      if (!s.orders.some((o) => o.status !== 'cancelled')) return
      ;(m[s.table_id] ||= []).push(s)
    })
    return m
  }, [sessions])

  const lines = useMemo(() => buildLines(cart, items, categories), [cart, items, categories])
  const total = cartTotal(lines)
  const setQty = (id, q) => setCart((c) => { const n = { ...c }; if (q <= 0) delete n[id]; else n[id] = q; return n })

  const pickTable = (id) => {
    setTableId(id)
    const open = byTable[id] || []
    setTarget(open.length === 1 ? open[0].id : 'new')
  }

  const send = async () => {
    if (!tableId) return toast('Choose a table first', 'error')
    setBusy(true)
    try {
      const r = await rpc('staff_place_order', {
        p_table_id: tableId,
        p_customer_name: name,
        p_items: toPayload(cart),
        p_note: note,
        p_session_id: target === 'new' ? null : target,
      })
      toast(`Order #${r.order_no} sent to kitchen · Table ${tableId}`, 'success')
      setCart({}); setNote(''); setName(''); setTableId(null); setTarget('new')
      reload()
    } catch (e) { toast(e.message, 'error') }
    setBusy(false)
  }

  const markServed = async (o) => {
    try { await rpc('set_order_status', { p_order_id: o.id, p_status: 'served' }); reload() }
    catch (e) { toast(e.message, 'error') }
  }

  if (loading) return <Spinner />

  const running = sessions.flatMap((s) => s.orders
    .filter((o) => ['pending', 'preparing', 'ready'].includes(o.status))
    .map((o) => ({ ...o, table_id: s.table_id, session: s })))
    .sort((a, b) => a.table_id - b.table_id)

  const openOnTable = tableId ? (byTable[tableId] || []) : []

  return (
    <>
      <div className="page-title">
        <h1>Take Order</h1>
        <div className="seg">
          <button className={view === 'new' ? 'active' : ''} onClick={() => setView('new')}>New order</button>
          <button className={view === 'running' ? 'active' : ''} onClick={() => setView('running')}>Running orders ({running.length})</button>
        </div>
      </div>

      {view === 'new' && (
        <div className="grid-2">
          <div>
            <div className="card pad" style={{ marginBottom: 16 }}>
              <div className="label">1. Choose table</div>
              <div className="table-grid">
                {tables.map((t) => {
                  const busyT = (byTable[t.id] || []).length
                  return (
                    <button key={t.id} className={`t-btn ${tableId === t.id ? 'sel' : busyT ? 'busy' : ''}`} onClick={() => pickTable(t.id)}>
                      <div className="n">{t.id}</div>
                      <div className="s">{busyT ? `${busyT} open bill${busyT > 1 ? 's' : ''}` : 'Free'}</div>
                    </button>
                  )
                })}
              </div>

              {tableId && (
                <div style={{ marginTop: 16 }}>
                  <div className="label">2. Customer</div>
                  <div className="row row-wrap">
                    {openOnTable.map((s) => (
                      <button key={s.id} className={`btn btn-sm ${target === s.id ? 'btn-primary' : ''}`} onClick={() => setTarget(s.id)}>
                        Add to {s.customer_name}'s bill
                      </button>
                    ))}
                    <button className={`btn btn-sm ${target === 'new' ? 'btn-primary' : ''}`} onClick={() => setTarget('new')}>＋ New customer</button>
                  </div>
                  {target === 'new' && (
                    <input className="input" style={{ marginTop: 10 }} maxLength={40} placeholder="Customer name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
                  )}
                </div>
              )}
            </div>

            <div className="card">
              <div className="pad" style={{ paddingBottom: 0 }}><div className="label">3. Add items</div></div>
              <MenuBrowser categories={categories} items={items} cart={cart} setQty={setQty} sym={sym} showImages={false} compact />
            </div>
          </div>

          <div className="sticky-side">
            <div className="card pad" id="order-panel">
              <div className="row" style={{ marginBottom: 8 }}>
                <h3>Order</h3>
                <span className="spacer" />
                {tableId ? <span className="badge badge-amber">Table {tableId}</span> : <span className="badge">No table</span>}
              </div>
              <CartLines lines={lines} setQty={setQty} sym={sym} />
              <div className="field" style={{ marginTop: 12 }}>
                <label className="label">Note for kitchen</label>
                <textarea className="textarea" maxLength={300} placeholder="e.g. less spicy" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <div className="totals"><div className="r grand"><span>Total</span><span>{money(total, sym)}</span></div></div>
              <button className="btn btn-primary btn-lg btn-block" disabled={busy || !tableId || lines.length === 0 || lines.some((l) => l.problem)} onClick={send}>
                {busy ? 'Sending…' : '🍳 Send to Kitchen'}
              </button>
              {lines.length > 0 && <button className="btn btn-ghost btn-block btn-sm" style={{ marginTop: 6 }} onClick={() => setCart({})}>Clear</button>}
            </div>
          </div>
          {lines.length > 0 && (
            <button className="cart-bar mobile-only" onClick={() => document.getElementById('order-panel')?.scrollIntoView({ behavior: 'smooth' })}>
              <div>
                <div className="count">{lines.reduce((s, l) => s + l.qty, 0)} items{tableId ? ` · Table ${tableId}` : ''}</div>
                <div className="total">{money(total, sym)}</div>
              </div>
              <span className="go">Review →</span>
            </button>
          )}
        </div>
      )}

      {view === 'running' && (
        running.length === 0
          ? <div className="empty">No running orders right now.</div>
          : (
            <div className="cards-grid">
              {running.map((o) => (
                <div key={o.id} className={`k-card ${o.status}`}>
                  <div className="k-head">
                    <span className="k-table">T{o.table_id}</span>
                    <div>
                      <div className="bold">{o.session.customer_name}</div>
                      <div className="tiny muted">#{o.order_no} · {fmtTime(o.created_at)} · {minsAgo(o.created_at)}</div>
                    </div>
                    <span className="spacer" />
                    <StatusBadge status={o.status} />
                  </div>
                  <div className="k-items">
                    {o.order_items.map((i) => (
                      <div key={i.id} className="line"><span className="qty">{i.qty}×</span><span>{i.item_name}</span></div>
                    ))}
                  </div>
                  {o.note && <div className="k-note">📝 {o.note}</div>}
                  <div className="k-actions">
                    <span className="bold" style={{ alignSelf: 'center' }}>{money(orderTotal(o), sym)}</span>
                    <button className="btn btn-sm" onClick={() => setEditing(o)}>✏️ Edit</button>
                    {o.status === 'ready' && <button className="btn btn-sm btn-primary" onClick={() => markServed(o)}>✓ Served</button>}
                  </div>
                </div>
              ))}
            </div>
          )
      )}

      {editing && (
        <EditOrderModal
          order={editing}
          tableId={editing.table_id}
          customer={editing.session.customer_name}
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
