import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const supabase = url && key ? createClient(url, key) : null

export const todayISO = () => new Date().toISOString().slice(0, 10)

export const monthRange = (ym) => {
  const [y, m] = ym.split('-').map(Number)
  const end = new Date(y, m, 0).getDate()
  return { from: `${ym}-01`, to: `${ym}-${String(end).padStart(2, '0')}` }
}
