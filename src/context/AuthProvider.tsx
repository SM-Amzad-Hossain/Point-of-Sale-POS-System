import type { Session, User } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { Profile, UserRole } from '../lib/types'

interface SignUpInput {
  fullName: string
  email: string
  password: string
}

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  role: UserRole | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (input: SignUpInput) => Promise<{ needsConfirmation: boolean }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  updateProfile: (patch: Partial<Profile>) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const friendlyAuthError = (message: string) => {
  const normalised = message.toLowerCase()
  if (normalised.includes('invalid login credentials')) return 'That email and password combination is not recognised.'
  if (normalised.includes('email not confirmed')) return 'This account still needs email confirmation. Ask an administrator to verify it.'
  if (normalised.includes('user already registered')) return 'An account with this email already exists. Try signing in instead.'
  if (normalised.includes('password should be at least')) return 'Choose a password with at least 6 characters.'
  if (normalised.includes('rate limit')) return 'Too many attempts. Please wait a moment and try again.'
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const mounted = useRef(true)

  const loadProfile = useCallback(async (user: User) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
    if (error) {
      console.error('Unable to load profile', error.message)
      return
    }

    if (!data) {
      // The database trigger normally creates the profile; this heals legacy accounts.
      const { data: created } = await supabase
        .from('profiles')
        .insert({
          id: user.id,
          full_name: (user.user_metadata?.full_name as string | undefined) ?? user.email ?? 'New staff member',
          email: user.email,
          role: 'cashier',
        })
        .select('*')
        .maybeSingle()
      if (mounted.current) setProfile((created as Profile | null) ?? null)
      return
    }

    if (mounted.current) setProfile(data as Profile)
  }, [])

  useEffect(() => {
    mounted.current = true

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted.current) return
        setSession(data.session)
        if (data.session?.user) await loadProfile(data.session.user)
      })
      .finally(() => {
        if (mounted.current) setLoading(false)
      })

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        setProfile(null)
        return
      }
      // Defer: awaiting Supabase calls inside the auth callback can deadlock token refresh.
      setTimeout(() => {
        void loadProfile(nextSession.user)
      }, 0)
    })

    return () => {
      mounted.current = false
      subscription.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) throw new Error(friendlyAuthError(error.message))
    if (data.user) {
      await loadProfile(data.user)
      void supabase
        .from('profiles')
        .update({ last_login_at: new Date().toISOString() })
        .eq('id', data.user.id)
    }
  }, [loadProfile])

  const signUp = useCallback(async ({ fullName, email, password }: SignUpInput) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() } },
    })
    if (error) throw new Error(friendlyAuthError(error.message))
    if (data.session?.user) await loadProfile(data.session.user)
    return { needsConfirmation: !data.session }
  }, [loadProfile])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
    setSession(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getUser()
    if (data.user) await loadProfile(data.user)
  }, [loadProfile])

  const updateProfile = useCallback(
    async (patch: Partial<Profile>) => {
      const { data: auth } = await supabase.auth.getUser()
      if (!auth.user) return
      const { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', auth.user.id)
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      setProfile(data as Profile)
    },
    [],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      role: profile?.role ?? null,
      loading,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      updateProfile,
    }),
    [session, profile, loading, signIn, signUp, signOut, refreshProfile, updateProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
