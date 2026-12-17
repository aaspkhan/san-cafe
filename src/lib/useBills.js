import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { istRange } from './format'

// bills between two IST days, kept live
export function useBills(fromDay, toDay) {
  const [bills, setBills] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [a, b] = istRange(fromDay, toDay)
    const { data } = await supabase.from('bills').select('*').gte('created_at', a).lt('created_at', b).order('created_at', { ascending: false })
    setBills(data || [])
    setLoading(false)
  }, [fromDay, toDay])

  useEffect(() => {
    load()
    const ch = supabase.channel('bills-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bills' }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [load])

  return { bills, loading, reload: load }
}
