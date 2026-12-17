import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

const SELECT = `
  id, table_id, customer_name, status, source, created_at,
  orders ( id, order_no, status, note, is_edited, source, created_at, updated_at,
    order_items ( id, menu_item_id, item_name, unit_price, qty, is_veg, created_at ) )
`

// All OPEN table sessions with their orders, kept live via Supabase Realtime.
export function useLiveSessions() {
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const timer = useRef(null)

  const load = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('table_sessions')
      .select(SELECT)
      .eq('status', 'open')
      .order('created_at', { ascending: true })
    if (e) setError(e.message)
    else {
      setError('')
      setSessions(data.map((s) => ({
        ...s,
        orders: (s.orders || [])
          .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
          .map((o) => ({ ...o, order_items: (o.order_items || []).sort((a, b) => new Date(a.created_at) - new Date(b.created_at)) })),
      })))
    }
    setLoading(false)
  }, [])

  const soon = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(load, 250)
  }, [load])

  useEffect(() => {
    load()
    const ch = supabase
      .channel('live-sessions-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'table_sessions' }, soon)
      .subscribe()
    const poll = setInterval(load, 20000) // safety net if realtime drops
    return () => { supabase.removeChannel(ch); clearInterval(poll); clearTimeout(timer.current) }
  }, [load, soon])

  return { sessions, loading, error, reload: load }
}

export function orderTotal(o) {
  return (o.order_items || []).reduce((s, i) => s + Number(i.unit_price) * i.qty, 0)
}

export function sessionTotal(s) {
  return s.orders.filter((o) => o.status !== 'cancelled').reduce((t, o) => t + orderTotal(o), 0)
}
