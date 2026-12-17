import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    'Supabase is not configured. Copy .env.example to .env and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
  )
}

export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

/** Lightweight activity trail used by every module in later phases. */
export async function logActivity(
  action: string,
  entity: string,
  entityId: string | null,
  details: Record<string, unknown> = {},
) {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { error } = await supabase.from('audit_logs').insert({
    user_id: user?.id ?? null,
    user_email: user?.email ?? null,
    action,
    entity,
    entity_id: entityId,
    details,
  })

  if (error) {
    // Activity logging must never break a user flow.
    console.warn('audit log failed', error.message)
  }
}
