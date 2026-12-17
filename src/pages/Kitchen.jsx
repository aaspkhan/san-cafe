import { useEffect, useMemo, useRef, useState } from 'react'
import { rpc } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useSettings } from '../lib/settings'
import { useMenu } from '../lib/useMenu'
import { useToast } from '../lib/toast'
import { useLiveSessions } from '../lib/useLiveSessions'
import { fmtTime, minsAgo } from '../lib/format'
import { ding, unlockAudio } from '../lib/sound'
import { store } from '../lib/storage'
import { Modal, Spinner, Switch, VegMark } from '../components/ui'

const COLS = [
  { key: 'pending', title: '🆕 New orders' },
  { key: 'preparing', title: '🔥 Preparing' },
  { key: 'ready', title: '🛎️ Ready to serve' },
]

export function StockPanel({ categories, items, canEdit, onChanged }) {
  const toast = useToast()
  const [q, setQ] = useState('')
  const toggle = async (it, v) => {
    try { await rpc('set_item_stock', { p_item_id: it.id, p_in_stock: v }); toast(`${it.name} is now ${v ? 'IN stock' : 'OUT of stock'}`, v ? 'success' : 'info'); onChanged?.() }
    catch (e) { toast(e.message, 'error') }
  }
  const term = q.trim().toLowerCase()
  return (
    <div>
      <input className="input" placeholder="Search item…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />
      {categories.map((c) => {
        const list = items.filter((i) => i.category_id === c.id && i.is_active && (!term || i.name.toLowerCase().includes(term)))
        if (!list.length) return null
        return (
          <div key={c.id} style={{ marginBottom: 14 }}>
            <div className="bold" style={{ margin: '8px 0 2px' }}>{c.icon} {c.name}</div>
            {list.map((it) => (
              <div key={it.id} className="stock-row">
                <VegMark veg={it.is_veg} />
                <span style={{ flex: 1 }}>{it.name}</span>
                <span className={`badge ${it.in_stock ? 'badge-green' : 'badge-red'}`}>{it.in_stock ? 'In stock' : 'Out'}</span>
                <Switch checked={it.in_stock} disabled={!canEdit} onChange={(v) => toggle(it, v)} />
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

export default function Kitchen() {
  const { role } = useAuth()
  const { settings } = useSettings()
  const toast = useToast()
  const { sessions, loading, reload } = useLiveSessions()
  const { categories, items, reload: reloadMenu } = useMenu()
  const [sound, setSound] = useState(() => store.get('san_kitchen_sound') ?? true)
  const [showStock, setShowStock] = useState(false)
  const [, tick] = useState(0)
  const seen = useRef(null)
  const [fresh, setFresh] = useState({})

  const orders = useMemo(() => sessions.flatMap((s) =>
    s.orders.filter((o) => ['pending', 'preparing', 'ready'].includes(o.status))
      .map((o) => ({ ...o, table_id: s.table_id, customer: s.customer_name })))
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at)), [sessions])

  // ding + highlight when a new order arrives
  useEffect(() => {
    if (loading) return
    const ids = orders.map((o) => o.id)
    if (seen.current === null) { seen.current = new Set(ids); return }
    const added = orders.filter((o) => !seen.current.has(o.id) && o.status === 'pending')
    ids.forEach((id) => seen.current.add(id))
    if (added.length) {
      if (sound) ding()
      setFresh((f) => ({ ...f, ...Object.fromEntries(added.map((o) => [o.id, true])) }))
      added.forEach((o) => toast(`New order #${o.order_no} · Table ${o.table_id}`, 'success'))
    }
  }, [orders, loading, sound, toast])

  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t) }, [])
  useEffect(() => { store.set('san_kitchen_sound', sound) }, [sound])

  const setStatus = async (o, status) => {
    if (status === 'cancelled' && !window.confirm(`Cancel order #${o.order_no} for Table ${o.table_id}?`)) return
    try { await rpc('set_order_status', { p_order_id: o.id, p_status: status }); reload() }
    catch (e) { toast(e.message, 'error') }
  }

  if (loading) return <Spinner />

  const outCount = items.filter((i) => i.is_active && !i.in_stock).length
  const canStock = role === 'admin' || role === 'chef'

  return (
    <>
      <div className="page-title">
        <h1>Kitchen</h1>
        <span className="badge badge-green">● Live</span>
        <span className="spacer" />
        <button className="btn btn-sm" onClick={() => { unlockAudio(); setSound((s) => !s); if (!sound) ding() }}>
          {sound ? '🔔 Sound on' : '🔕 Sound off'}
        </button>
        <button className="btn btn-sm btn-amber" onClick={() => setShowStock(true)}>
          📦 Stock {outCount > 0 && `(${outCount} out)`}
        </button>
      </div>

      <div className="board">
        {COLS.map((col) => {
          const list = orders.filter((o) => o.status === col.key)
          return (
            <div key={col.key}>
              <div className="col-head">{col.title} <span className="col-count">{list.length}</span></div>
              {list.length === 0 && <div className="empty">Nothing here</div>}
              {list.map((o) => (
                <div key={o.id} className={`k-card ${o.status} ${fresh[o.id] ? 'fresh' : ''}`} onAnimationEnd={() => setFresh((f) => ({ ...f, [o.id]: false }))}>
                  <div className="k-head">
                    <span className="k-table">T{o.table_id}</span>
                    <div>
                      <div className="bold">{o.customer}</div>
                      <div className="tiny muted">#{o.order_no} · {fmtTime(o.created_at)} · {minsAgo(o.created_at)}</div>
                    </div>
                    <span className="spacer" />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                      <span className="badge">{o.source === 'qr' ? '📱 QR' : '🧑‍🍳 Staff'}</span>
                      {o.is_edited && <span className="badge badge-red">Edited</span>}
                    </div>
                  </div>
                  <div className="k-items">
                    {o.order_items.map((i) => (
                      <div key={i.id} className="line">
                        <VegMark veg={i.is_veg !== false} />
                        <span className="qty">{i.qty}×</span>
                        <span>{i.item_name}</span>
                      </div>
                    ))}
                  </div>
                  {o.note && <div className="k-note">📝 {o.note}</div>}
                  <div className="k-actions">
                    {o.status === 'pending' && (
                      <>
                        <button className="btn btn-danger btn-sm" style={{ flex: 'none' }} onClick={() => setStatus(o, 'cancelled')}>Cancel</button>
                        <button className="btn btn-primary" onClick={() => setStatus(o, 'preparing')}>Start preparing →</button>
                      </>
                    )}
                    {o.status === 'preparing' && (
                      <>
                        <button className="btn btn-sm" style={{ flex: 'none' }} onClick={() => setStatus(o, 'pending')}>← Back</button>
                        <button className="btn btn-primary" onClick={() => setStatus(o, 'ready')}>Mark ready ✓</button>
                      </>
                    )}
                    {o.status === 'ready' && (
                      <>
                        <button className="btn btn-sm" style={{ flex: 'none' }} onClick={() => setStatus(o, 'preparing')}>← Back</button>
                        <button className="btn btn-amber" onClick={() => setStatus(o, 'served')}>Served to table ✓</button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        })}
      </div>

      {showStock && (
        <Modal title="Stock — In / Out" onClose={() => setShowStock(false)}>
          {!canStock && <p className="small muted">Only the chef or admin can change stock.</p>}
          <p className="small muted" style={{ marginTop: 0 }}>Turn off an item when it runs out. Customers see “Out of stock” instantly on their phones.</p>
          <StockPanel categories={categories} items={items} canEdit={canStock} onChanged={reloadMenu} />
        </Modal>
      )}
      <div className="tiny muted" style={{ marginTop: 20 }}>{settings.cafe_name} kitchen display · keep this screen open</div>
    </>
  )
}
