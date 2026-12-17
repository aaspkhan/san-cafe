import { useState } from 'react'
import { supabase, cleanError } from '../../lib/supabase'
import { useToast } from '../../lib/toast'
import { money, windowLabel } from '../../lib/format'
import { Modal, Switch, VegMark } from '../../components/ui'

const EMPTY_ITEM = { name: '', category_id: '', price: '', description: '', is_veg: true, image_url: '', in_stock: true, is_active: true, sort_order: 0 }
const EMPTY_CAT = { name: '', icon: '🍽️', sort_order: 0, is_active: true, available_from: '', available_to: '' }

function ItemForm({ initial, categories, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState({ ...EMPTY_ITEM, category_id: categories[0]?.id || '', ...initial })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }))

  const save = async (e) => {
    e.preventDefault()
    if (!f.name.trim() || f.price === '' || !f.category_id) return toast('Name, price and category are required', 'error')
    setBusy(true)
    const row = {
      name: f.name.trim(), category_id: f.category_id, price: Number(f.price), description: f.description || '',
      is_veg: f.is_veg, image_url: f.image_url?.trim() || null, in_stock: f.in_stock, is_active: f.is_active,
      sort_order: Number(f.sort_order) || 0,
    }
    const { error } = f.id
      ? await supabase.from('menu_items').update(row).eq('id', f.id)
      : await supabase.from('menu_items').insert(row)
    setBusy(false)
    if (error) return toast(cleanError(error), 'error')
    toast(f.id ? 'Item updated' : 'Item added', 'success')
    onSaved(); onClose()
  }

  return (
    <Modal title={f.id ? 'Edit item' : 'Add new item'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="field"><label className="label">Item name *</label><input className="input" value={f.name} onChange={set('name')} autoFocus /></div>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="field" style={{ flex: 1 }}>
            <label className="label">Category *</label>
            <select className="select" value={f.category_id} onChange={set('category_id')}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </div>
          <div className="field" style={{ width: 130 }}><label className="label">Price (₹) *</label><input className="input" type="number" min="0" step="0.5" value={f.price} onChange={set('price')} /></div>
        </div>
        <div className="field"><label className="label">Description</label><textarea className="textarea" value={f.description} onChange={set('description')} /></div>
        <div className="field"><label className="label">Photo URL (optional)</label><input className="input" placeholder="https://…" value={f.image_url || ''} onChange={set('image_url')} /></div>
        <div className="row row-wrap" style={{ gap: 18, marginBottom: 14 }}>
          <div className="seg">
            <button type="button" className={f.is_veg ? 'active' : ''} onClick={() => set('is_veg')(true)}><VegMark veg /> Veg</button>
            <button type="button" className={!f.is_veg ? 'active' : ''} onClick={() => set('is_veg')(false)}><VegMark veg={false} /> Non-veg</button>
          </div>
          <label className="row small"><Switch checked={f.in_stock} onChange={set('in_stock')} /> In stock</label>
          <label className="row small"><Switch checked={f.is_active} onChange={set('is_active')} /> Show on menu</label>
        </div>
        <div className="field" style={{ width: 160 }}><label className="label">Sort order</label><input className="input" type="number" value={f.sort_order} onChange={set('sort_order')} /></div>
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Saving…' : 'Save item'}</button>
      </form>
    </Modal>
  )
}

export function MenuAdmin({ categories, items, reload }) {
  const toast = useToast()
  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')
  const [form, setForm] = useState(null)

  const catName = Object.fromEntries(categories.map((c) => [c.id, `${c.icon} ${c.name}`]))
  const term = q.trim().toLowerCase()
  const catOrder = Object.fromEntries(categories.map((c, i) => [c.id, i]))
  const list = items
    .filter((i) => (cat === 'all' || i.category_id === cat) && (!term || i.name.toLowerCase().includes(term)))
    .sort((a, b) => (catOrder[a.category_id] ?? 99) - (catOrder[b.category_id] ?? 99) || a.sort_order - b.sort_order || a.name.localeCompare(b.name))

  const patch = async (it, row) => {
    const { error } = await supabase.from('menu_items').update(row).eq('id', it.id)
    if (error) toast(cleanError(error), 'error'); else reload()
  }
  const del = async (it) => {
    if (!window.confirm(`Delete "${it.name}"? (Old bills keep the name.)`)) return
    const { error } = await supabase.from('menu_items').delete().eq('id', it.id)
    if (error) toast(cleanError(error), 'error'); else { toast('Deleted'); reload() }
  }

  return (
    <>
      <div className="row row-wrap" style={{ marginBottom: 14 }}>
        <select className="select" style={{ width: 220 }} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories ({items.length})</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
        </select>
        <input className="input" style={{ width: 220 }} placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="spacer" />
        <button className="btn btn-primary" disabled={!categories.length} onClick={() => setForm({ category_id: cat !== 'all' ? cat : categories[0]?.id })}>＋ Add item</button>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Item</th><th>Category</th><th>Price</th><th>In stock</th><th>On menu</th><th /></tr></thead>
          <tbody>
            {list.map((it) => (
              <tr key={it.id} style={{ opacity: it.is_active ? 1 : 0.55 }}>
                <td><div className="row"><VegMark veg={it.is_veg} /><b>{it.name}</b></div><div className="tiny muted">{it.description}</div></td>
                <td>{catName[it.category_id]}</td>
                <td className="bold">{money(it.price)}</td>
                <td><Switch checked={it.in_stock} onChange={(v) => patch(it, { in_stock: v })} /></td>
                <td><Switch checked={it.is_active} onChange={(v) => patch(it, { is_active: v })} /></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn btn-sm" onClick={() => setForm(it)}>Edit</button>{' '}
                  <button className="btn btn-sm btn-danger" onClick={() => del(it)}>Delete</button>
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={6} className="center muted">No items</td></tr>}
          </tbody>
        </table>
      </div>
      {form && <ItemForm initial={form} categories={categories} onClose={() => setForm(null)} onSaved={reload} />}
    </>
  )
}

function CategoryForm({ initial, onClose, onSaved }) {
  const toast = useToast()
  const [f, setF] = useState({ ...EMPTY_CAT, ...initial, available_from: initial.available_from?.slice(0, 5) || '', available_to: initial.available_to?.slice(0, 5) || '' })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }))

  const save = async (e) => {
    e.preventDefault()
    if (!f.name.trim()) return toast('Name is required', 'error')
    if (!!f.available_from !== !!f.available_to) return toast('Give both "from" and "to" times, or leave both empty', 'error')
    setBusy(true)
    const row = {
      name: f.name.trim(), icon: f.icon || '🍽️', sort_order: Number(f.sort_order) || 0, is_active: f.is_active,
      available_from: f.available_from || null, available_to: f.available_to || null,
    }
    const { error } = f.id ? await supabase.from('categories').update(row).eq('id', f.id) : await supabase.from('categories').insert(row)
    setBusy(false)
    if (error) return toast(cleanError(error), 'error')
    toast('Saved', 'success'); onSaved(); onClose()
  }

  return (
    <Modal title={f.id ? 'Edit category' : 'Add category'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <div className="field" style={{ width: 90 }}><label className="label">Icon</label><input className="input" value={f.icon} onChange={set('icon')} /></div>
          <div className="field" style={{ flex: 1 }}><label className="label">Name *</label><input className="input" value={f.name} onChange={set('name')} autoFocus /></div>
        </div>
        <div className="label">Available only between (optional, e.g. lunch 12:00 – 16:00)</div>
        <div className="row" style={{ marginBottom: 14 }}>
          <input className="input" type="time" value={f.available_from} onChange={set('available_from')} />
          <span>to</span>
          <input className="input" type="time" value={f.available_to} onChange={set('available_to')} />
          <button type="button" className="btn btn-sm" onClick={() => setF((x) => ({ ...x, available_from: '', available_to: '' }))}>All day</button>
        </div>
        <div className="row" style={{ marginBottom: 14 }}>
          <div className="field" style={{ width: 140, margin: 0 }}><label className="label">Sort order</label><input className="input" type="number" value={f.sort_order} onChange={set('sort_order')} /></div>
          <label className="row small" style={{ marginTop: 20 }}><Switch checked={f.is_active} onChange={set('is_active')} /> Show on menu</label>
        </div>
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Saving…' : 'Save category'}</button>
      </form>
    </Modal>
  )
}

export function CategoriesAdmin({ categories, items, reload }) {
  const toast = useToast()
  const [form, setForm] = useState(null)
  const del = async (c) => {
    if (items.some((i) => i.category_id === c.id)) return toast('Move or delete the items in this category first', 'error')
    if (!window.confirm(`Delete category "${c.name}"?`)) return
    const { error } = await supabase.from('categories').delete().eq('id', c.id)
    if (error) toast(cleanError(error), 'error'); else { toast('Deleted'); reload() }
  }
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}>
        <span className="muted small">Categories show on the menu in “sort order”.</span>
        <span className="spacer" />
        <button className="btn btn-primary" onClick={() => setForm({ sort_order: categories.length + 1 })}>＋ Add category</button>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Order</th><th>Category</th><th>Items</th><th>Timing</th><th>On menu</th><th /></tr></thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id} style={{ opacity: c.is_active ? 1 : 0.55 }}>
                <td>{c.sort_order}</td>
                <td className="bold">{c.icon} {c.name}</td>
                <td>{items.filter((i) => i.category_id === c.id).length}</td>
                <td>{windowLabel(c) || <span className="muted">All day</span>}</td>
                <td>{c.is_active ? <span className="badge badge-green">Yes</span> : <span className="badge">Hidden</span>}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn btn-sm" onClick={() => setForm(c)}>Edit</button>{' '}
                  <button className="btn btn-sm btn-danger" onClick={() => del(c)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {form && <CategoryForm initial={form} onClose={() => setForm(null)} onSaved={reload} />}
    </>
  )
}
