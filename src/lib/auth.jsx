import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'

const Ctx = createContext(null)

export const ROLE_HOME = {
  admin: '/staff/admin',
  chef: '/staff/kitchen',
  waiter: '/staff/order',
  cashier: '/staff/cashier',
}

export const ROLE_LABEL = {
  admin: 'Admin',
  chef: 'Chef',
  waiter: 'Waiter',
  cashier: 'Cashier',
  none: 'No access',
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = async (user) => {
    if (!user) { setProfile(null); return }
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
    setProfile(data || { id: user.id, email: user.email, role: 'none' })
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await loadProfile(data.session?.user)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      // run outside the auth callback to avoid supabase-js deadlocks
      setTimeout(() => loadProfile(s?.user), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  const value = {
    session,
    user: session?.user || null,
    profile,
    role: profile?.role || 'none',
    loading,
    signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signOut: () => supabase.auth.signOut(),
    refreshProfile: () => loadProfile(session?.user),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)
