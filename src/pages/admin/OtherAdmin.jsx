import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { supabase, cleanError } from '../../lib/supabase'
import { useToast } from '../../lib/toast'
import { useAuth, ROLE_LABEL } from '../../lib/auth'
import { useSettings } from '../../lib/settings'
import { useBills } from '../../lib/useBills'
import { money, todayIST } from '../../lib/format'
import { BillModal, BillTable } from '../Cashier'
import { Switch } from '../../components/ui'

export const siteUrl = () => (import.meta.env.VITE_PUBLIC_SITE_URL || window.location.origin).replace(/\/$/, '')

/* ---------------- Tables & QR codes ---------------- */
export function TablesAdmin() {
  const toast = useToast()
  const { settings } = useSettings()
  const [tables, setTables] = useState([])
  const [qrs, setQrs] = useState({})

  const load = async () => {
    const { data } = await supabase.from('cafe_tables').select('*').order('id')
    setTables(data || [])
  }
  useEffect(() => { load() }, [])

  useEffect(() => {
    let alive = true
    Promise.all(tables.map(async (t) => [t.id, await QRCode.toDataURL(`${siteUrl()}/t/${t.id}`, { width: 600, margin: 1, color: { dark: '#15291d', light: '#ffffff' } })]))
      .then((pairs) => alive && setQrs(Object.fromEntries(pairs)))
    return () => { alive = false }
  }, [tables])

  const add = async () => {
    const next = (tables.at(-1)?.id || 0) + 1
    const { error } = await supabase.from('cafe_tables').insert({ id: next, label: `Table ${next}` })
    if (error) toast(cleanError(error), 'error'); else { toast(`Table ${next} added`, 'success'); load() }
  }
  const toggle = async (t, v) => {
    const { error } = await supabase.from('cafe_tables').update({ is_active: v }).eq('id', t.id)
    if (error) toast(cleanError(error), 'error'); else load()
  }
  const remove = async (t) => {
    if (!window.confirm(`Remove Table ${t.id}?`)) return
    const { error } = await supabase.from('cafe_tables').delete().eq('id', t.id)
    if (error) toast('This table has old orders, so it can’t be deleted. Turn it off instead.', 'error'); else load()
  }

  const download = (t) => {
    const a = document.createElement('a')
    a.href = qrs[t.id]; a.download = `san-cafe-table-${t.id}-qr.png`; a.click()
  }

  const isLocal = /localhost|127\.0\.0\.1/.test(siteUrl())

  return (
    <>
      <div className="row row-wrap no-print" style={{ marginBottom: 14 }}>
        <span className="small muted">QR link: <b>{siteUrl()}/t/&lt;table&gt;</b></span>
        <span className="spacer" />
        <button className="btn" onClick={add}>＋ Add table</button>
        <button className="btn btn-primary" onClick={() => window.print()}>🖨️ Print all QR codes</button>
      </div>
      {isLocal && (
        <div className="card pad small no-print" style={{ background: 'var(--amber-100)', marginBottom: 14 }}>
          ⚠️ You are on <b>localhost</b>. Phones can’t open these QR codes. Deploy the site (or set <code>VITE_PUBLIC_SITE_URL</code>) before printing.
        </div>
      )}
      <div className="print-area">
        <div className="qr-grid">
          {tables.filter((t) => t.is_active).map((t) => (
            <div key={t.id} className="qr-card">
              <div className="brand">{settings.cafe_name}</div>
              {qrs[t.id] ? <img src={qrs[t.id]} alt={`QR for table ${t.id}`} /> : <div style={{ height: 196 }} />}
              <div className="tno">TABLE {t.id}</div>
              <div className="hint">📱 Scan to see the menu & order</div>
              <div className="row no-print" style={{ justifyContent: 'center', marginTop: 10 }}>
                <button className="btn btn-sm" onClick={() => download(t)}>⬇ PNG</button>
                <a className="btn btn-sm" href={`/t/${t.id}`} target="_blank" rel="noreferrer">Open ↗</a>
              </div>
            </div>
          ))}
        </div>
      </div>
      <h3 className="no-print" style={{ margin: '26px 0 10px' }}>All tables</h3>
      <div className="tbl-wrap no-print">
        <table className="tbl">
          <thead><tr><th>Table</th><th>Active</th><th /></tr></thead>
          <tbody>
            {tables.map((t) => (
              <tr key={t.id}>
                <td className="bold">Table {t.id}</td>
                <td><Switch checked={t.is_active} onChange={(v) => toggle(t, v)} /></td>
                <td><button className="btn btn-sm btn-danger" onClick={() => remove(t)}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/* ---------------- Staff & roles ---------------- */
export function StaffAdmin() {
  const toast = useToast()
  const { user } = useAuth()
  const [list, setList] = useState([])
  const load = async () => {
    const { data } = await supabase.from('profiles').select('*').order('created_at')
    setList(data || [])
  }
  useEffect(() => { load() }, [])

  const update = async (p, row) => {
    if (p.id === user.id && row.role && row.role !== 'admin') {
      if (!window.confirm('You are removing your own admin access. Continue?')) return
    }
    const { error } = await supabase.from('profiles').update(row).eq('id', p.id)
    if (error) toast(cleanError(error), 'error'); else { toast('Saved', 'success'); load() }
  }

  return (
    <>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td>
                  <input className="input" style={{ maxWidth: 220 }} defaultValue={p.full_name || ''}
                    onBlur={(e) => e.target.value !== (p.full_name || '') && update(p, { full_name: e.target.value })} />
                </td>
                <td>{p.email}{p.id === user.id && <span className="badge" style={{ marginLeft: 6 }}>You</span>}</td>
                <td>
                  <select className="select" style={{ width: 160 }} value={p.role} onChange={(e) => update(p, { role: e.target.value })}>
                    {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/* ---------------- Sales report ---------------- */
export function SalesAdmin() {
  const { settings } = useSettings()
  const sym = settings.currency_symbol
  const [from, setFrom] = useState(todayIST())
  const [to, setTo] = useState(todayIST())
  const { bills } = useBills(from, to)
  const [open, setOpen] = useState(null)

  const paid = bills.filter((b) => b.payment_status === 'paid')
  const sum = (arr) => arr.reduce((s, b) => s + Number(b.total), 0)
  const top = useMemo(() => {
    const m = {}
    paid.forEach((b) => (b.items || []).forEach((i) => {
      m[i.name] = m[i.name] || { name: i.name, qty: 0, amount: 0 }
      m[i.name].qty += Number(i.qty); m[i.name].amount += Number(i.amount)
    }))
    return Object.values(m).sort((a, b) => b.qty - a.qty).slice(0, 10)
  }, [paid])

  const quick = (days) => {
    const d = new Date(); d.setDate(d.getDate() - days)
    setFrom(d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })); setTo(todayIST())
  }

  return (
    <>
      <div className="row row-wrap" style={{ marginBottom: 14 }}>
        <input className="input" style={{ width: 170 }} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <span>to</span>
        <input className="input" style={{ width: 170 }} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <button className="btn btn-sm" onClick={() => quick(0)}>Today</button>
        <button className="btn btn-sm" onClick={() => quick(6)}>Last 7 days</button>
        <button className="btn btn-sm" onClick={() => quick(29)}>Last 30 days</button>
      </div>
      <div className="stats">
        <div className="card stat"><div className="k">Sales (paid)</div><div className="v">{money(sum(paid), sym)}</div></div>
        <div className="card stat"><div className="k">Bills</div><div className="v">{paid.length}</div></div>
        <div className="card stat"><div className="k">Average bill</div><div className="v">{money(paid.length ? Math.round(sum(paid) / paid.length) : 0, sym)}</div></div>
        <div className="card stat"><div className="k">Unpaid</div><div className="v" style={{ color: 'var(--red)' }}>{money(sum(bills.filter((b) => b.payment_status !== 'paid')), sym)}</div></div>
      </div>
      <div className="grid-2">
        <div><h3 style={{ marginBottom: 10 }}>Bills</h3><BillTable bills={bills} sym={sym} onOpen={setOpen} /></div>
        <div className="card pad">
          <h3 style={{ marginBottom: 10 }}>Top selling items</h3>
          {!top.length && <div className="muted small">No sales in this period.</div>}
          {top.map((t, i) => (
            <div key={t.name} className="line">
              <span className="qty">{i + 1}.</span><span>{t.name}</span>
              <span className="amt"><span className="muted small">{t.qty} sold · </span>{money(t.amount, sym)}</span>
            </div>
          ))}
        </div>
      </div>
      {open && <BillModal bill={open} settings={settings} onClose={() => setOpen(null)} onPaid={setOpen} />}
    </>
  )
}

/* ---------------- Cafe settings ---------------- */
export function SettingsAdmin() {
  const toast = useToast()
  const { settings, reload } = useSettings()
  const [f, setF] = useState(settings)
  const [busy, setBusy] = useState(false)
  useEffect(() => setF(settings), [settings])
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.from('cafe_settings').update({
      cafe_name: f.cafe_name, tagline: f.tagline, address: f.address, phone: f.phone, gstin: '',
      tax_percent: 0, /* no GST on bills */ currency_symbol: f.currency_symbol || '₹', bill_footer: f.bill_footer,
      updated_at: new Date().toISOString(),
    }).eq('id', 1)
    setBusy(false)
    if (error) return toast(cleanError(error), 'error')
    toast('Settings saved', 'success'); reload()
  }

  return (
    <form className="card pad" style={{ maxWidth: 640 }} onSubmit={save}>
      <div className="field"><label className="label">Cafe name</label><input className="input" value={f.cafe_name} onChange={set('cafe_name')} /></div>
      <div className="field"><label className="label">Tagline</label><input className="input" value={f.tagline || ''} onChange={set('tagline')} /></div>
      <div className="field"><label className="label">Address</label><input className="input" value={f.address || ''} onChange={set('address')} /></div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="field" style={{ flex: 1 }}><label className="label">Phone</label><input className="input" value={f.phone || ''} onChange={set('phone')} /></div>
      </div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="field" style={{ width: 120 }}><label className="label">Currency</label><input className="input" value={f.currency_symbol} onChange={set('currency_symbol')} /></div>
      </div>
      <div className="field"><label className="label">Message at bottom of bill</label><input className="input" value={f.bill_footer || ''} onChange={set('bill_footer')} /></div>
      <button className="btn btn-primary btn-lg" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
    </form>
  )
}
