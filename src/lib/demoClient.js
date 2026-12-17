// =====================================================================
//  DEMO MODE — a fake, in-browser stand-in for Supabase.
//  Used automatically when VITE_SUPABASE_URL / KEY are not set, so the
//  UI can be previewed without a database. Data lives in localStorage
//  (key "san-demo-db"), so open tabs (customer + staff) share it.
//  Delete this file's usage once Supabase is connected — nothing else changes.
// =====================================================================

const KEY = 'san-demo-db'
const now = () => new Date().toISOString()
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

function seed() {
  const cats = [
    ['Burgers', '🍔'], ['Pizza', '🍕'], ['Mojitos', '🍹'], ['Rice & Noodles', '🍜'], ['Biryani (Lunch)', '🍛'],
  ].map(([name, icon], i) => ({
    id: uid(), name, icon, sort_order: i + 1, is_active: true,
    available_from: null, available_to: null, created_at: now(),
  }))
  const raw = [
    [0, 'Classic Veg Burger', 'Crispy veg patty, lettuce, tomato & house mayo', 99, true],
    [0, 'Paneer Tikka Burger', 'Tandoori paneer, onions & mint mayo', 129, true],
    [0, 'Crispy Chicken Burger', 'Golden fried chicken, slaw & spicy mayo', 139, false],
    [0, 'Spicy Zinger Burger', 'Hot & crunchy chicken fillet with jalapeños', 159, false],
    [1, 'Margherita Pizza', 'Tomato sauce, mozzarella & basil', 199, true],
    [1, 'Farmhouse Veg Pizza', 'Capsicum, onion, tomato, mushroom & corn', 249, true],
    [1, 'BBQ Chicken Pizza', 'Smoky BBQ chicken & onions', 289, false],
    [2, 'Classic Mint Mojito', 'Fresh mint, lime & soda', 99, true],
    [2, 'Blue Curacao Mojito', 'Blue curacao, lime & mint', 119, true],
    [2, 'Watermelon Mojito', 'Fresh watermelon, mint & lime', 119, true],
    [3, 'Veg Fried Rice', 'Wok tossed rice with fresh vegetables', 139, true],
    [3, 'Chicken Fried Rice', 'Fried rice with chicken & spring onion', 169, false],
    [3, 'Chicken Schezwan Noodles', 'Spicy schezwan noodles with chicken', 179, false],
    [4, 'Veg Biryani', 'Dum biryani with vegetables, raita & salna', 159, true],
    [4, 'Chicken Biryani', 'Dum chicken biryani, raita & salna', 199, false],
    [4, 'Mutton Biryani', 'Tender mutton dum biryani, raita & salna', 279, false],
  ]
  const items = raw.map(([c, name, description, price, is_veg], i) => ({
    id: uid(), category_id: cats[c].id, name, description, price, is_veg, image_url: null,
    in_stock: true, is_active: true, sort_order: i, created_at: now(), updated_at: now(),
  }))
  const tables = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, label: `Table ${i + 1}`, is_active: true }))
  const profiles = ['admin', 'chef', 'waiter', 'cashier'].map((role) => ({
    id: 'demo-' + role, email: `${role}@demo.cafe`, full_name: `Demo ${role[0].toUpperCase() + role.slice(1)}`, role, created_at: now(),
  }))

  // one sample open table so Kitchen / Cashier screens are not empty
  const s = { id: uid(), table_id: 3, customer_name: 'Ravi', access_token: uid(), source: 'qr', status: 'open', created_by: null, created_at: now(), closed_at: null }
  const o = { id: uid(), order_no: 1, session_id: s.id, table_id: 3, customer_name: 'Ravi', status: 'pending', note: 'Less spicy please', source: 'qr', is_edited: false, created_by: null, created_at: now(), updated_at: now() }
  const ois = [items[2], items[8]].map((m, i) => ({ id: uid(), order_id: o.id, menu_item_id: m.id, item_name: m.name, unit_price: m.price, qty: i + 1, is_veg: m.is_veg, created_at: now() }))

  return {
    seq: { order: 1, bill: 0 },
    cafe_settings: [{
      id: 1, cafe_name: 'SAN CAFE', tagline: 'Burgers · Pizza · Mojitos · Biryani',
      address: 'Indira Nagar, Neyveli, Tamil Nadu', phone: '+91 98765 43210', gstin: '',
      tax_percent: 0, currency_symbol: '₹', bill_footer: 'Thank you! Visit again 🙏', updated_at: now(),
    }],
    categories: cats, menu_items: items, cafe_tables: tables, profiles,
    table_sessions: [s], orders: [o], order_items: ois, bills: [],
  }
}

let db
function load() {
  try { db = JSON.parse(localStorage.getItem(KEY)) } catch { db = null }
  if (!db || !db.menu_items) { db = seed(); save(false) }
}
function save(notify = true) {
  localStorage.setItem(KEY, JSON.stringify(db))
  if (notify) emit()
}
load()

// ---------- fake realtime ----------
const listeners = new Set()
function emit() { setTimeout(() => listeners.forEach((fn) => { try { fn() } catch { /* ignore */ } }), 0) }
window.addEventListener('storage', (e) => { if (e.key === KEY) { load(); emit() } })

function channel() {
  const fns = []
  const ch = {
    on(_type, _filter, fn) { fns.push(fn); return ch },
    subscribe() { fns.forEach((f) => listeners.add(f)); return ch },
    _fns: fns,
  }
  return ch
}
function removeChannel(ch) { ch?._fns?.forEach((f) => listeners.delete(f)) }

// ---------- query builder ----------
const clone = (x) => JSON.parse(JSON.stringify(x))

function withRelations(table, rows) {
  if (table !== 'table_sessions') return rows
  return rows.map((s) => ({
    ...s,
    orders: db.orders.filter((o) => o.session_id === s.id).map((o) => ({
      ...o, order_items: db.order_items.filter((i) => i.order_id === o.id),
    })),
  }))
}

function query(table) {
  const st = { op: 'select', filters: [], orders: [], payload: null, single: null }
  const b = {
    select() { return b },
    insert(p) { st.op = 'insert'; st.payload = p; return b },
    update(p) { st.op = 'update'; st.payload = p; return b },
    upsert(p) { st.op = 'insert'; st.payload = p; return b },
    delete() { st.op = 'delete'; return b },
    eq(c, v) { st.filters.push((r) => String(r[c]) === String(v)); return b },
    neq(c, v) { st.filters.push((r) => String(r[c]) !== String(v)); return b },
    in(c, vs) { st.filters.push((r) => vs.map(String).includes(String(r[c]))); return b },
    gte(c, v) { st.filters.push((r) => r[c] >= v); return b },
    gt(c, v) { st.filters.push((r) => r[c] > v); return b },
    lte(c, v) { st.filters.push((r) => r[c] <= v); return b },
    lt(c, v) { st.filters.push((r) => r[c] < v); return b },
    order(c, o = {}) { st.orders.push([c, o.ascending !== false]); return b },
    limit() { return b },
    maybeSingle() { st.single = 'maybe'; return b },
    single() { st.single = 'one'; return b },
    then(res, rej) { return Promise.resolve(run()).then(res, rej) },
  }
  const match = (r) => st.filters.every((f) => f(r))

  function run() {
    const rows = db[table] || (db[table] = [])
    if (st.op === 'insert') {
      const list = (Array.isArray(st.payload) ? st.payload : [st.payload]).map((p) => ({ id: uid(), created_at: now(), ...p }))
      rows.push(...list); save()
      return { data: clone(list), error: null }
    }
    if (st.op === 'update') {
      rows.filter(match).forEach((r) => Object.assign(r, st.payload, 'updated_at' in r ? { updated_at: now() } : {}))
      save(); return { data: null, error: null }
    }
    if (st.op === 'delete') {
      db[table] = rows.filter((r) => !match(r)); save()
      return { data: null, error: null }
    }
    let out = rows.filter(match)
    for (let k = st.orders.length - 1; k >= 0; k--) {
      const [c, asc] = st.orders[k]
      out = [...out].sort((a, z) => (a[c] > z[c] ? 1 : a[c] < z[c] ? -1 : 0) * (asc ? 1 : -1))
    }
    out = clone(withRelations(table, out))
    if (st.single) return { data: out[0] ?? null, error: null }
    return { data: out, error: null }
  }
  return b
}

// ---------- fake database functions (RPC) ----------
const fail = (message) => { throw new Error(message) }

function addItems(order, items) {
  if (!items?.length) fail('Please add at least one item')
  for (const { menu_item_id, qty } of items) {
    const m = db.menu_items.find((x) => x.id === menu_item_id)
    if (!m || !m.is_active) fail('An item in your order is no longer on the menu')
    if (!m.in_stock) fail(`${m.name} is out of stock`)
    db.order_items.push({ id: uid(), order_id: order.id, menu_item_id: m.id, item_name: m.name, unit_price: m.price, qty, is_veg: m.is_veg, created_at: now() })
  }
}

function newOrder(s, note, source) {
  const o = { id: uid(), order_no: ++db.seq.order, session_id: s.id, table_id: s.table_id, customer_name: s.customer_name, status: 'pending', note: note || '', source, is_edited: false, created_by: null, created_at: now(), updated_at: now() }
  db.orders.push(o)
  return o
}

function sessionJson(s) {
  return {
    session: { id: s.id, table_id: s.table_id, customer_name: s.customer_name, status: s.status, source: s.source, created_at: s.created_at },
    orders: db.orders.filter((o) => o.session_id === s.id).map((o) => ({
      id: o.id, order_no: o.order_no, status: o.status, note: o.note, is_edited: o.is_edited, source: o.source, created_at: o.created_at,
      items: db.order_items.filter((i) => i.order_id === o.id).map((i) => ({ id: i.id, menu_item_id: i.menu_item_id, name: i.item_name, price: i.unit_price, qty: i.qty, is_veg: i.is_veg })),
    })),
    bill: db.bills.find((b) => b.session_id === s.id) || null,
  }
}

const byToken = (t) => db.table_sessions.find((s) => s.access_token === t) || fail('Session not found')

const RPC = {
  get_session: ({ p_token }) => {
    const s = db.table_sessions.find((x) => x.access_token === p_token)
    return s ? sessionJson(s) : null
  },
  start_session: ({ p_table_id, p_customer_name }) => {
    const name = (p_customer_name || '').trim() || fail('Please enter your name')
    const s = { id: uid(), table_id: p_table_id, customer_name: name, access_token: uid(), source: 'qr', status: 'open', created_by: null, created_at: now(), closed_at: null }
    db.table_sessions.push(s)
    return { session_id: s.id, token: s.access_token, customer_name: s.customer_name }
  },
  place_order: ({ p_token, p_items, p_note }) => {
    const s = byToken(p_token)
    if (s.status !== 'open') fail('This visit is already billed')
    const o = newOrder(s, p_note, 'qr'); addItems(o, p_items)
    return { order_id: o.id, order_no: o.order_no }
  },
  update_order: ({ p_order_id, p_items, p_note }) => RPC.staff_update_order({ p_order_id, p_items, p_note }),
  staff_update_order: ({ p_order_id, p_items, p_note }) => {
    const o = db.orders.find((x) => x.id === p_order_id) || fail('Order not found')
    if (o.status !== 'pending') fail('Kitchen already started this order')
    db.order_items = db.order_items.filter((i) => i.order_id !== o.id)
    addItems(o, p_items)
    Object.assign(o, { note: p_note || '', is_edited: true, updated_at: now() })
    return { order_id: o.id, order_no: o.order_no }
  },
  cancel_order: ({ p_order_id }) => {
    const o = db.orders.find((x) => x.id === p_order_id) || fail('Order not found')
    if (o.status !== 'pending') fail('Kitchen already started this order')
    o.status = 'cancelled'
  },
  staff_place_order: ({ p_table_id, p_customer_name, p_items, p_note, p_session_id }) => {
    let s = p_session_id && db.table_sessions.find((x) => x.id === p_session_id && x.status === 'open')
    if (!s) {
      s = { id: uid(), table_id: p_table_id, customer_name: (p_customer_name || '').trim() || 'Guest', access_token: uid(), source: 'staff', status: 'open', created_by: null, created_at: now(), closed_at: null }
      db.table_sessions.push(s)
    }
    const o = newOrder(s, p_note, 'staff'); addItems(o, p_items)
    return { order_id: o.id, order_no: o.order_no, session_id: s.id }
  },
  set_order_status: ({ p_order_id, p_status }) => {
    const o = db.orders.find((x) => x.id === p_order_id) || fail('Order not found')
    Object.assign(o, { status: p_status, updated_at: now() })
  },
  set_item_stock: ({ p_item_id, p_in_stock }) => {
    const m = db.menu_items.find((x) => x.id === p_item_id)
    if (m) m.in_stock = p_in_stock
  },
  generate_bill: ({ p_session_id, p_discount }) => {
    const s = db.table_sessions.find((x) => x.id === p_session_id) || fail('Session not found')
    if (s.status !== 'open') fail('Bill already generated')
    const orders = db.orders.filter((o) => o.session_id === s.id && o.status !== 'cancelled')
    if (!orders.length) fail('No orders to bill')
    orders.forEach((o) => { o.status = 'served' })
    const grouped = {}
    db.order_items.filter((i) => orders.some((o) => o.id === i.order_id)).forEach((i) => {
      const k = i.item_name + '|' + i.unit_price
      grouped[k] = grouped[k] || { name: i.item_name, price: Number(i.unit_price), qty: 0, is_veg: i.is_veg }
      grouped[k].qty += i.qty
    })
    const items = Object.values(grouped).map((g) => ({ ...g, amount: g.price * g.qty })).sort((a, z) => a.name.localeCompare(z.name))
    const sub = items.reduce((t, i) => t + i.amount, 0)
    const taxPct = 0 // no GST on bills
    const disc = Math.min(Math.max(Number(p_discount) || 0, 0), sub)
    const tax = Math.round((sub - disc) * taxPct) / 100
    const raw = sub - disc + tax
    const total = Math.round(raw)
    const bill = {
      id: uid(), bill_no: 'SAN-' + String(++db.seq.bill).padStart(5, '0'), session_id: s.id, table_id: s.table_id,
      customer_name: s.customer_name, items, subtotal: sub, discount: disc, tax_percent: taxPct, tax_amount: tax,
      round_off: +(total - raw).toFixed(2), total, payment_status: 'unpaid', payment_method: null, created_at: now(), paid_at: null,
    }
    db.bills.push(bill)
    Object.assign(s, { status: 'billed', closed_at: now() })
    return bill
  },
  mark_bill_paid: ({ p_bill_id, p_method }) => {
    const b = db.bills.find((x) => x.id === p_bill_id) || fail('Bill not found')
    Object.assign(b, { payment_status: 'paid', payment_method: p_method, paid_at: now() })
    const s = db.table_sessions.find((x) => x.id === b.session_id)
    if (s) s.status = 'closed'
  },
  cancel_session: ({ p_session_id }) => {
    db.orders.filter((o) => o.session_id === p_session_id && o.status !== 'served').forEach((o) => { o.status = 'cancelled' })
    const s = db.table_sessions.find((x) => x.id === p_session_id)
    if (s) Object.assign(s, { status: 'cancelled', closed_at: now() })
  },
}

async function rpc(name, args) {
  const fn = RPC[name]
  if (!fn) return { data: null, error: { message: `Demo mode: "${name}" is not available` } }
  try {
    const data = fn(args || {})
    save()
    return { data: data === undefined ? null : clone(data), error: null }
  } catch (e) {
    load() // throw away half-done changes
    return { data: null, error: { message: e.message } }
  }
}

// ---------- fake auth ----------
// Log in with ANY password. The email decides the role:
//   admin@… → Admin, chef@… → Chef, waiter@… → Waiter, cashier@… → Cashier (anything else → Admin)
const AUTH_KEY = 'san-demo-auth'
const authFns = new Set()
const getAuth = () => { try { return JSON.parse(localStorage.getItem(AUTH_KEY)) } catch { return null } }
const setAuth = (s) => {
  if (s) localStorage.setItem(AUTH_KEY, JSON.stringify(s)); else localStorage.removeItem(AUTH_KEY)
  authFns.forEach((fn) => fn(s ? 'SIGNED_IN' : 'SIGNED_OUT', s))
}

const auth = {
  getSession: async () => ({ data: { session: getAuth() } }),
  onAuthStateChange(fn) {
    authFns.add(fn)
    return { data: { subscription: { unsubscribe: () => authFns.delete(fn) } } }
  },
  async signInWithPassword({ email }) {
    const prefix = String(email).split('@')[0].toLowerCase()
    const role = ['admin', 'chef', 'waiter', 'cashier'].includes(prefix) ? prefix : 'admin'
    const p = db.profiles.find((x) => x.id === 'demo-' + role)
    const session = { user: { id: p.id, email: p.email } }
    setAuth(session)
    return { data: { session }, error: null }
  },
  async signOut() { setAuth(null); return { error: null } },
}

export const demoClient = { from: query, rpc, channel, removeChannel, auth }

export function resetDemo() {
  localStorage.removeItem(KEY)
  load(); emit()
}
