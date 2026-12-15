'use client'

import { createContext, useContext, useEffect, useState, ReactNode, useMemo, useCallback } from 'react'
import { User, AuthError, AuthChangeEvent, Session } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { migrateLocalProgress } from '@/lib/progress'

interface AuthContextType {
  user: User | null
  loading: boolean
  isPremium: boolean
  isAdmin: boolean
  checkPremiumStatus: () => Promise<boolean>
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>
  signUp: (email: string, password: string) => Promise<{ error: AuthError | null }>
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
}

// Admin and premium users (hardcoded for specific access)
const ADMIN_EMAILS = ['linpap@gmail.com']
const PREMIUM_EMAILS = ['linpap@gmail.com', 'sayanmallikcsc@gmail.com']

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [isPremium, setIsPremium] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const supabase = useMemo(() => createClient(), [])

  const checkPremiumStatus = useCallback(async (): Promise<boolean> => {
    if (!user) {
      setIsPremium(false)
      setIsAdmin(false)
      return false
    }

    const userEmail = user.email?.toLowerCase() || ''

    // Check if user is admin
    const admin = ADMIN_EMAILS.includes(userEmail)
    setIsAdmin(admin)

    // Check if user has hardcoded premium access
    if (PREMIUM_EMAILS.includes(userEmail)) {
      setIsPremium(true)
      return true
    }

    // Check database for premium status
    if (!supabase) {
      setIsPremium(false)
      return false
    }

    try {
      const { data } = await supabase
        .from('learnfs_user_premium')
        .select('is_active')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .or(`subscription_end.is.null,subscription_end.gt.${new Date().toISOString()}`)
        .maybeSingle()

      const premium = !!data?.is_active
      setIsPremium(premium)
      return premium
    } catch {
      setIsPremium(false)
      return false
    }
  }, [supabase, user])

  useEffect(() => {
    // If Supabase is not configured, just set loading to false
    if (!supabase) {
      setLoading(false)
      return
    }

    // Get initial session
    const getInitialSession = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      setUser(session?.user ?? null)
      setLoading(false)
    }

    getInitialSession()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event: AuthChangeEvent, session: Session | null) => {
        setUser(session?.user ?? null)
        setLoading(false)

        // Migrate localStorage progress on sign in
        // Deferred: supabase-js deadlocks if it is called inside this callback
        if (event === 'SIGNED_IN' && session?.user) {
          const userId = session.user.id
          setTimeout(() => migrateLocalProgress(userId), 0)
        }

        // Reset premium and admin status on sign out
        if (event === 'SIGNED_OUT') {
          setIsPremium(false)
          setIsAdmin(false)
        }
      }
    )

    return () => {
      subscription.unsubscribe()
    }
  }, [supabase])

  // Check premium status when user changes
  useEffect(() => {
    if (user) {
      checkPremiumStatus()
    }
  }, [user, checkPremiumStatus])

  const signIn = async (email: string, password: string) => {
    if (!supabase) {
      return { error: { message: 'Supabase is not configured' } as AuthError }
    }
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    if (!error) {
      // Revoke all other sessions (fire-and-forget)
      fetch('/api/auth/enforce-single-session', { method: 'POST' }).catch(console.error)
    }
    return { error }
  }

  const signUp = async (email: string, password: string) => {
    if (!supabase) {
      return { error: { message: 'Supabase is not configured' } as AuthError }
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
    })
    return { error }
  }

  const signInWithGoogle = async () => {
    if (!supabase) return
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })
  }

  const signOut = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider value={{ user, loading, isPremium, isAdmin, checkPremiumStatus, signIn, signUp, signInWithGoogle, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
