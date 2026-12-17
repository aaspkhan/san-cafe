import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

// Loads categories + menu items and keeps them live (stock changes show instantly)
export function useMenu() {
  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [c, i] = await Promise.all([
      supabase.from('categories').select('*').order('sort_order').order('name'),
      supabase.from('menu_items').select('*').order('sort_order').order('name'),
    ])
    if (c.error || i.error) setError((c.error || i.error).message)
    else { setCategories(c.data); setItems(i.data); setError('') }
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    const ch = supabase
      .channel('menu-live-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, load)
      .subscribe()
    // refresh every minute too (keeps lunch-time windows correct)
    const t = setInterval(load, 60000)
    return () => { supabase.removeChannel(ch); clearInterval(t) }
  }, [load])

  return { categories, items, loading, error, reload: load }
}
