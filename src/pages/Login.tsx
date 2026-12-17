import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AuthLayout } from '../components/layout/AuthLayout'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { useAuth } from '../context/AuthProvider'
import { supabase } from '../lib/supabase'

export function Login() {
  const { session, loading, signIn } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const { data: staffExists } = useQuery({
    queryKey: ['staff-exists'],
    queryFn: async () => {
      const { data, error: rpcError } = await supabase.rpc('staff_exists')
      if (rpcError) return true
      return Boolean(data)
    },
    staleTime: 60_000,
  })

  if (!loading && session) return <Navigate to="/dashboard" replace />

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await signIn(email, password)
      navigate('/dashboard', { replace: true })
    } catch (submitError) {
      setError((submitError as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in with the staff account your administrator created for you."
      footer={
        <>
          {staffExists === false ? (
            <>
              Setting up a new business?{' '}
              <Link to="/signup" className="font-semibold text-brand-700 hover:text-brand-800">
                Create the first administrator
              </Link>
            </>
          ) : (
            <>
              Need access? Ask an administrator to add you in{' '}
              <span className="font-medium text-slate-700">Team &amp; Staff</span>.
            </>
          )}
          <span className="mt-2 block">
            Just browsing?{' '}
            <Link to="/site" className="font-semibold text-brand-700 hover:text-brand-800">
              Visit the shop website
            </Link>
          </span>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[13px] text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <Input
          label="Work email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@business.com"
          leftIcon={<Mail className="h-4 w-4" />}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          required
          placeholder="••••••••"
          leftIcon={<Lock className="h-4 w-4" />}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="rounded-md p-1 text-slate-400 hover:text-slate-600"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />

        <Button type="submit" size="lg" loading={submitting} className="w-full" rightIcon={<ArrowRight className="h-4 w-4" />}>
          Sign in
        </Button>

        <p className="text-center text-[12px] text-slate-400">
          Protected by Supabase Auth · sessions expire after 60 minutes of inactivity
        </p>
      </form>
    </AuthLayout>
  )
}
