import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [roleLoading, setRoleLoading] = useState(false)

  useEffect(() => {
    let active = true

    // An expired or already-used email link makes getSession reject while it
    // tries to redeem the code in the URL. Without this catch the app sat on
    // "Loading…" for ever and the person never reached the sign-in form.
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data.session ?? null)
      })
      .catch(() => {
        if (active) setSession(null)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s ?? null)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!session?.user) {
      setProfile(null)
      return
    }
    let active = true
    setRoleLoading(true)

    supabase
      .from('user_roles')
      .select('role, active, full_name, email')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return
        setProfile(data ?? { role: 'caller', active: false })
        setRoleLoading(false)
      })

    return () => {
      active = false
    }
  }, [session])

  const role = profile?.role ?? null
  // No row means an account nobody has set up yet. Treat that as switched off
  // rather than letting it fall through to a caller's view of the queue.
  const isActive = profile?.active === true

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      role,
      isActive,
      isAdmin: role === 'admin' && isActive,
      canManage: (role === 'admin' || role === 'manager') && isActive,
      loading: loading || roleLoading,
      signOut: () => supabase.auth.signOut(),
    }),
    [session, profile, role, isActive, loading, roleLoading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
