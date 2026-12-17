import { useMemo, useState } from 'react'
import { isCategoryOpen, money, windowLabel } from '../lib/format'
import { Stepper, VegMark } from './ui'

/**
 * Menu with category pills, search, veg filter, stock & lunch-time handling.
 * cart = { [menu_item_id]: qty }
 */
export default function MenuBrowser({ categories, items, cart, setQty, sym = '₹', showImages = true, compact = false }) {
  const [q, setQ] = useState('')
  const [vegOnly, setVegOnly] = useState(false)
  const [activeCat, setActiveCat] = useState(null)

  const cats = useMemo(() => categories.filter((c) => c.is_active), [categories])
  const sections = useMemo(() => {
    const term = q.trim().toLowerCase()
    return cats
      .map((c) => ({
        cat: c,
        open: isCategoryOpen(c),
        items: items.filter((i) =>
          i.category_id === c.id && i.is_active &&
          (!vegOnly || i.is_veg) &&
          (!term || i.name.toLowerCase().includes(term) || (i.description || '').toLowerCase().includes(term))),
      }))
      .filter((s) => s.items.length > 0)
  }, [cats, items, q, vegOnly])

  const jump = (id) => {
    setActiveCat(id)
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div>
      <div className="cat-bar">
        <div className="search-wrap row">
          <input className="input" placeholder="Search food or drinks…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className={`btn btn-sm ${vegOnly ? 'btn-primary' : ''}`} onClick={() => setVegOnly((v) => !v)}>
            <VegMark veg /> Veg
          </button>
        </div>
        <div className="cat-scroll">
          {cats.map((c) => (
            <button key={c.id} type="button" className={`cat-pill ${activeCat === c.id ? 'active' : ''}`} onClick={() => jump(c.id)}>
              {c.icon} {c.name}
            </button>
          ))}
        </div>
      </div>

      {sections.length === 0 && <p className="center muted pad">No items found.</p>}

      {sections.map(({ cat, open, items: list }) => (
        <section key={cat.id} id={`cat-${cat.id}`} className="menu-section">
          <h3>{cat.icon} {cat.name}</h3>
          {windowLabel(cat) && (
            <div className="window">{open ? '🕛 Available now' : '⏰ Available only'} · {windowLabel(cat)}</div>
          )}
          {list.map((it) => {
            const qty = cart[it.id] || 0
            const disabled = !it.in_stock || !open
            return (
              <div key={it.id} className={`item ${disabled ? 'oos' : ''}`}>
                <div className="item-main">
                  <VegMark veg={it.is_veg} />
                  <div className="item-name">{it.name}</div>
                  <div className="item-price">{money(it.price, sym)}</div>
                  {!compact && it.description && <div className="item-desc">{it.description}</div>}
                </div>
                <div className="item-side">
                  {showImages && it.image_url && <img className="item-img" src={it.image_url} alt="" loading="lazy" />}
                  {!it.in_stock ? (
                    <span className="oos-tag">Out of stock</span>
                  ) : !open ? (
                    <span className="oos-tag" style={{ color: '#8a5a0f' }}>Not now</span>
                  ) : qty > 0 ? (
                    <Stepper qty={qty} onChange={(n) => setQty(it.id, n)} />
                  ) : (
                    <button type="button" className="add-btn" disabled={disabled} onClick={() => setQty(it.id, 1)}>ADD</button>
                  )}
                </div>
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
