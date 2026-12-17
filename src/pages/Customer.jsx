import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { rpc, supabase } from '../lib/supabase'
import { useSettings } from '../lib/settings'
import { useMenu } from '../lib/useMenu'
import { useToast } from '../lib/toast'
import { store } from '../lib/storage'
import { fmtTime, money, STATUS } from '../lib/format'
import MenuBrowser from '../components/MenuBrowser'
import CartLines, { buildLines, cartTotal, toPayload } from '../components/CartLines'
import BillReceipt from '../components/BillReceipt'
import { Modal, Spinner, StatusBadge, VegMark } from '../components/ui'

const STEPS = [
  { key: 'pending', label: 'Received', icon: '✓' },
  { key: 'preparing', label: 'Preparing', icon: '🔥' },
  { key: 'ready', label: 'Ready', icon: '🛎️' },
  { key: 'served', label: 'Served', icon: '😋' },
]

function Tracker({ status }) {
  const idx = STEPS.findIndex((s) => s.key === status)
  return (
    <div className="tracker">
      {STEPS.map((s, i) => (
        <div key={s.key} className={`step ${i < idx || status === 'served' ? 'done' : ''} ${i === idx && status !== 'served' ? 'current' : ''}`}>
          <div className="ball">{i <= idx ? s.icon : ''}</div>
          {s.label}
        </div>
      ))}
    </div>
  )
}

function Brand({ name }) {
  const isCafe = /cafe$/i.test(name.trim())
  return <div className="brand">{isCafe ? name.trim().slice(0, -4) : name}<span>{isCafe ? 'CAFE' : ''}</span></div>
}

export default function Customer() {
  const { tableId: raw } = useParams()
  const tableId = Number.parseInt(raw, 10)
  const { settings } = useSettings()
  const sym = settings.currency_symbol
  const toast = useToast()
  const { categories, items, loading: menuLoading } = useMenu()

  const tokenKey = `san_session_t${tableId}`
  const cartKey = `san_cart_t${tableId}`

  const [table, setTable] = useState(undefined) // undefined = loading, null = invalid
  const [token, setToken] = useState(() => store.get(tokenKey)?.token || null)
  const [data, setData] = useState(null) // session json
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('menu')
  const [cart, setCart] = useState(() => store.get(cartKey) || {})
  const [note, setNote] = useState('')
  const [cartOpen, setCartOpen] = useState(false)
  const [editing, setEditing] = useState(null) // order being edited
  const savedCart = useRef(null)

  // ---------- load table ----------
  useEffect(() => {
    if (!Number.isFinite(tableId)) { setTable(null); return }
    supabase.from('cafe_tables').select('*').eq('id', tableId).maybeSingle()
      .then(({ data: t }) => setTable(t && t.is_active ? t : null))
  }, [tableId])

  // ---------- load session (polls every 5s) ----------
  const refresh = useCallback(async () => {
    if (!token) return
    try {
      const s = await rpc('get_session', { p_token: token })
      if (!s) { store.del(tokenKey); setToken(null); setData(null); return }
      setData(s)
    } catch { /* offline — keep last data */ }
  }, [token, tokenKey])

  useEffect(() => {
    refresh()
    if (!token) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') refresh() }, 5000)
    return () => clearInterval(t)
  }, [token, refresh])

  useEffect(() => { if (!editing) store.set(cartKey, cart) }, [cart, cartKey, editing])

  // when the cashier generates the bill, jump to "My Orders" so the customer sees it
  const sessionStatus = data?.session?.status
  useEffect(() => {
    if (sessionStatus === 'billed') { setTab('orders'); setEditing(null); setCartOpen(false) }
  }, [sessionStatus])

  const lines = useMemo(() => buildLines(cart, items, categories), [cart, items, categories])
  const total = cartTotal(lines)
  const count = lines.reduce((s, l) => s + l.qty, 0)
  const hasProblem = lines.some((l) => l.problem)

  const setQty = (id, qty) => setCart((c) => {
    const n = { ...c }
    if (qty <= 0) delete n[id]; else n[id] = qty
    return n
  })

  // ---------- actions ----------
  const start = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await rpc('start_session', { p_table_id: tableId, p_customer_name: name })
      store.set(tokenKey, { token: r.token, name: r.customer_name })
      setToken(r.token)
    } catch (err) { toast(err.message, 'error') }
    setBusy(false)
  }

  const send = async () => {
    setBusy(true)
    try {
      if (editing) {
        await rpc('update_order', { p_token: token, p_order_id: editing.id, p_items: toPayload(cart), p_note: note })
        toast(`Order #${editing.order_no} updated ✅`, 'success')
        setEditing(null)
        setCart(savedCart.current || {})
      } else {
        const r = await rpc('place_order', { p_token: token, p_items: toPayload(cart), p_note: note })
        toast(`Order #${r.order_no} sent to kitchen 🎉`, 'success')
        setCart({})
      }
      setNote('')
      setCartOpen(false)
      setTab('orders')
      refresh()
    } catch (err) { toast(err.message, 'error'); refresh() }
    setBusy(false)
  }

  const startEdit = (o) => {
    savedCart.current = cart
    setCart(Object.fromEntries(o.items.filter((i) => i.menu_item_id).map((i) => [i.menu_item_id, i.qty])))
    setNote(o.note || '')
    setEditing(o)
    setTab('menu')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const stopEdit = () => {
    setEditing(null)
    setCart(savedCart.current || {})
    setNote('')
  }

  const cancelOrder = async (o) => {
    if (!window.confirm(`Cancel order #${o.order_no}?`)) return
    try {
      await rpc('cancel_order', { p_token: token, p_order_id: o.id })
      toast('Order cancelled')
      refresh()
    } catch (err) { toast(err.message, 'error'); refresh() }
  }

  const newVisit = () => {
    store.del(tokenKey); store.del(cartKey)
    setToken(null); setData(null); setCart({}); setTab('menu')
  }

  // ---------- render ----------
  if (table === undefined || menuLoading) return <Spinner />

  if (table === null) {
    return (
      <div className="home">
        <div>
          <Brand name={settings.cafe_name} />
          <p>This QR code is not valid.<br />Please ask our staff for help.</p>
        </div>
      </div>
    )
  }

  const session = data?.session
  const orders = data?.orders || []
  const bill = data?.bill
  const activeOrders = orders.filter((o) => o.status !== 'cancelled')
  const runningTotal = activeOrders.reduce((s, o) => s + o.items.reduce((a, i) => a + i.price * i.qty, 0), 0)
  const liveCount = orders.filter((o) => ['pending', 'preparing', 'ready'].includes(o.status)).length

  const hero = (
    <div className="c-hero">
      <div className="row">
        <div>
          <Brand name={settings.cafe_name} />
          <div className="sub">{settings.tagline}</div>
        </div>
        <span className="spacer" />
        <span className="table-chip">🍽️ Table {tableId}</span>
      </div>
      {session && <div className="hello">Hi <b>{session.customer_name}</b> 👋 {session.status === 'open' ? 'What would you like today?' : ''}</div>}
    </div>
  )

  const footer = (
    <div className="c-footer">
      {settings.cafe_name} · {settings.address}<br />
      <a href={`tel:${settings.phone.replace(/\s/g, '')}`}>{settings.phone}</a>
    </div>
  )

  // name screen
  if (!token || !session) {
    return (
      <div className="c-app">
        {hero}
        <div className="name-screen">
          <form className="card name-card" onSubmit={start}>
            <h2 style={{ fontSize: 24 }}>Welcome! 👋</h2>
            <p className="muted" style={{ marginTop: 6 }}>You are at <b>Table {tableId}</b>. Tell us your name and start ordering — no app or login needed.</p>
            <div className="field">
              <label className="label" htmlFor="nm">Your name</label>
              <input id="nm" className="input" autoFocus maxLength={40} placeholder="e.g. Priya" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <button className="btn btn-primary btn-lg btn-block" disabled={busy || name.trim().length < 2}>
              {busy ? 'Please wait…' : 'See the menu →'}
            </button>
          </form>
        </div>
        {footer}
      </div>
    )
  }

  // closed / paid
  if (session.status === 'closed' || session.status === 'cancelled') {
    return (
      <div className="c-app">
        {hero}
        <div className="pad">
          {bill && <div className="print-area" style={{ margin: '18px 0' }}><BillReceipt bill={bill} settings={settings} /></div>}
          <div className="card pad center">
            <h2>{session.status === 'closed' ? 'Thank you! 🙏' : 'This order was closed'}</h2>
            <p className="muted">{session.status === 'closed' ? 'Hope you enjoyed your food. Visit again!' : 'You can start a new order below.'}</p>
            <button className="btn btn-primary btn-lg" onClick={newVisit}>Start a new order</button>
          </div>
        </div>
        {footer}
      </div>
    )
  }

  const isOpen = session.status === 'open'

  return (
    <div className="c-app">
      {hero}

      <div className="tabs">
        <button className={`tab ${tab === 'menu' ? 'active' : ''}`} onClick={() => setTab('menu')}>Menu</button>
        <button className={`tab ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>
          My Orders {orders.length > 0 && `(${activeOrders.length})`}
          {liveCount > 0 && tab !== 'orders' && <span className="dot" />}
        </button>
      </div>

      {tab === 'menu' && (
        <>
          {!isOpen && (
            <div className="card pad" style={{ margin: '14px 16px 0', background: 'var(--amber-100)' }}>
              Your bill is ready. Please check <b>My Orders</b>.
            </div>
          )}
          {editing && (
            <div className="card pad" style={{ margin: '14px 16px 0', background: 'var(--blue-100)', borderColor: '#c7dbf2' }}>
              <div className="row">
                <div><b>Editing order #{editing.order_no}</b><div className="small muted">Add or remove items, then tap “Save changes”.</div></div>
                <span className="spacer" />
                <button className="btn btn-sm" onClick={stopEdit}>Stop editing</button>
              </div>
            </div>
          )}
          {isOpen && <MenuBrowser categories={categories} items={items} cart={cart} setQty={setQty} sym={sym} />}
          {(count > 0 || editing) && isOpen && (
            <button className="cart-bar" onClick={() => setCartOpen(true)}>
              <div>
                <div className="count">{count} item{count === 1 ? '' : 's'}{editing ? ` · editing #${editing.order_no}` : ''}</div>
                <div className="total">{money(total, sym)}</div>
              </div>
              <span className="go">{editing ? 'Review changes' : 'View order'} →</span>
            </button>
          )}
        </>
      )}

      {tab === 'orders' && (
        <div>
          {orders.length === 0 && (
            <div className="empty" style={{ margin: 16 }}>No orders yet. Pick something tasty from the menu! 🍔</div>
          )}

          {bill && (
            <div style={{ margin: 16 }}>
              <div className="card pad center" style={{ marginBottom: 12, background: bill.payment_status === 'paid' ? 'var(--green-100)' : 'var(--amber-100)' }}>
                <b>{bill.payment_status === 'paid' ? 'Payment received. Thank you! 🙏' : 'Your bill is ready — please pay at the counter.'}</b>
              </div>
              <div className="print-area"><BillReceipt bill={bill} settings={settings} /></div>
            </div>
          )}

          {!bill && activeOrders.length > 0 && (
            <div className="card pad row" style={{ margin: '14px 16px 0' }}>
              <span className="muted">Running total</span>
              <span className="spacer" />
              <b style={{ fontSize: 18 }}>{money(runningTotal, sym)}</b>
            </div>
          )}

          {[...orders].reverse().map((o) => (
            <div key={o.id} className="card order-card">
              <div className="order-head">
                <div>
                  <div className="bold">Order #{o.order_no}</div>
                  <div className="tiny muted">{fmtTime(o.created_at)}{o.is_edited ? ' · edited' : ''}{o.source === 'staff' ? ' · taken by staff' : ''}</div>
                </div>
                <span className="spacer" />
                <StatusBadge status={o.status} />
              </div>
              {o.status !== 'cancelled' && <Tracker status={o.status} />}
              <div className="order-lines">
                {o.items.map((i) => (
                  <div key={i.id} className="line">
                    <VegMark veg={i.is_veg !== false} />
                    <span className="qty">{i.qty}×</span>
                    <span>{i.name}</span>
                    <span className="amt">{money(i.price * i.qty, sym)}</span>
                  </div>
                ))}
                {o.note && <div className="small muted" style={{ marginTop: 6 }}>📝 {o.note}</div>}
              </div>
              {o.status === 'pending' && isOpen && (
                <div className="row" style={{ padding: '0 16px 14px' }}>
                  <button className="btn btn-sm" onClick={() => startEdit(o)}>✏️ Edit order</button>
                  <button className="btn btn-sm btn-danger" onClick={() => cancelOrder(o)}>Cancel</button>
                  <span className="spacer" />
                  <span className="tiny muted">You can edit until the kitchen starts</span>
                </div>
              )}
              {o.status !== 'pending' && o.status !== 'cancelled' && (
                <div className="tiny muted" style={{ padding: '0 16px 12px' }}>{STATUS[o.status].label}</div>
              )}
            </div>
          ))}

          {isOpen && activeOrders.length > 0 && (
            <div className="center" style={{ padding: 16 }}>
              <button className="btn btn-amber" onClick={() => setTab('menu')}>＋ Order more</button>
            </div>
          )}
        </div>
      )}

      {footer}

      {cartOpen && (
        <Modal
          title={editing ? `Edit order #${editing.order_no}` : 'Your order'}
          onClose={() => setCartOpen(false)}
          footer={
            <>
              <div className="totals">
                <div className="r grand"><span>Total</span><span>{money(total, sym)}</span></div>
              </div>
              <button className="btn btn-primary btn-lg btn-block" disabled={busy || count === 0 || hasProblem} onClick={send}>
                {busy ? 'Sending…' : editing ? 'Save changes' : '🍳 Send to Kitchen'}
              </button>
              {hasProblem && <div className="error-text center">Please remove the items marked in red.</div>}
            </>
          }
        >
          <div className="small muted" style={{ marginBottom: 6 }}>Table {tableId} · {session.customer_name}</div>
          <CartLines lines={lines} setQty={setQty} sym={sym} />
          <div className="field" style={{ marginTop: 14 }}>
            <label className="label" htmlFor="note">Cooking note (optional)</label>
            <textarea id="note" className="textarea" maxLength={300} placeholder="e.g. less spicy, no onion" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <button className="btn btn-sm" onClick={() => setCartOpen(false)}>＋ Add more items</button>
        </Modal>
      )}
    </div>
  )
}
