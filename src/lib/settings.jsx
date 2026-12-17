import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'

const DEFAULTS = {
  cafe_name: 'SAN CAFE',
  tagline: 'Burgers · Pizza · Mojitos · Biryani',
  address: 'Indira Nagar, Neyveli, Tamil Nadu',
  phone: '+91 98765 43210',
  gstin: '',
  tax_percent: 0, // no GST on bills
  currency_symbol: '₹',
  bill_footer: 'Thank you! Visit again 🙏',
}

const Ctx = createContext({ settings: DEFAULTS, reload: () => {} })

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULTS)

  const reload = async () => {
    const { data } = await supabase.from('cafe_settings').select('*').eq('id', 1).maybeSingle()
    if (data) setSettings({ ...DEFAULTS, ...data })
  }

  useEffect(() => {
    reload()
    const ch = supabase
      .channel('settings-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cafe_settings' }, reload)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  return <Ctx.Provider value={{ settings, reload }}>{children}</Ctx.Provider>
}

export const useSettings = () => useContext(Ctx)
