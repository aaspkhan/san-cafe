export function money(n, sym = '₹') {
  const v = Number(n || 0)
  const s = v.toLocaleString('en-IN', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })
  return `${sym}${s}`
}

export function fmtTime(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
}

export function fmtDateTime(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
  })
}

export function minsAgo(ts, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - new Date(ts).getTime()) / 60000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  return `${Math.floor(m / 60)}h ${m % 60}m ago`
}

// "12:00:00" -> "12:00 PM"
export function fmtClock(t) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  const hh = h % 12 === 0 ? 12 : h % 12
  return `${hh}:${String(m).padStart(2, '0')} ${ap}`
}

// current time in India as "HH:MM:SS"
export function nowIST() {
  return new Date().toLocaleTimeString('en-GB', { hour12: false, timeZone: 'Asia/Kolkata' })
}

// is a category open right now (based on its lunch/dinner window)?
export function isCategoryOpen(cat) {
  if (!cat?.available_from || !cat?.available_to) return true
  const now = nowIST()
  const from = cat.available_from.slice(0, 8)
  const to = cat.available_to.slice(0, 8)
  if (from <= to) return now >= from && now <= to
  return now >= from || now <= to
}

export function windowLabel(cat) {
  if (!cat?.available_from || !cat?.available_to) return ''
  return `${fmtClock(cat.available_from)} – ${fmtClock(cat.available_to)}`
}

export const STATUS = {
  pending: { label: 'Order received', short: 'New', cls: 'badge-amber' },
  preparing: { label: 'Preparing', short: 'Preparing', cls: 'badge-blue' },
  ready: { label: 'Ready', short: 'Ready', cls: 'badge-green' },
  served: { label: 'Served', short: 'Served', cls: 'badge-green' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', cls: 'badge-red' },
}

// "YYYY-MM-DD" for today in India
export function todayIST() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
}

// start / end of a day in India as ISO strings (for database filters)
export function istRange(fromDay, toDay = fromDay) {
  const start = new Date(`${fromDay}T00:00:00+05:30`)
  const end = new Date(`${toDay}T00:00:00+05:30`)
  end.setDate(end.getDate() + 1)
  return [start.toISOString(), end.toISOString()]
}
