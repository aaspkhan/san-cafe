import { createClient } from '@supabase/supabase-js'
import { demoClient } from './demoClient'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isConfigured = Boolean(url && key && !String(url).includes('YOUR-PROJECT'))
// No keys yet? Use an in-browser demo database so the UI can still be previewed.
export const isDemo = !isConfigured
export const supabase = isConfigured ? createClient(url, key) : demoClient

// Turn Postgres / Supabase errors into short friendly text
export function cleanError(err) {
  const msg = err?.message || String(err || 'Something went wrong')
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'No internet connection. Please try again.'
  if (/JWT|token is expired/i.test(msg)) return 'Your login expired. Please log in again.'
  return msg.replace(/^.*?ERROR:\s*/, '')
}

// Call a database function and throw a friendly error if it fails
export async function rpc(name, args = {}) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(cleanError(error))
  return data
}
