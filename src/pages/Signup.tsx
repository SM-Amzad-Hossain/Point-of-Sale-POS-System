import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AuthLayout } from '../components/layout/AuthLayout'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { useAuth } from '../context/AuthProvider'

export function Signup() {
  const { session, loading, signUp } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [needsConfirmation, setNeedsConfirmation] = useState(false)

  if (!loading && session) return <Navigate to="/dashboard" replace />

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    if (password.length < 6) {
      setError('Choose a password with at least 6 characters.')
      return
    }
    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const result = await signUp({ fullName, email, password })
      if (result.needsConfirmation) {
        setNeedsConfirmation(true)
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (submitError) {
      setError((submitError as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="The first account created becomes the administrator of this workspace."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
            Sign in
          </Link>
        </>
      }
    >
      {needsConfirmation ? (
        <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-[13px] text-brand-900">
          <p className="font-semibold">Check your inbox</p>
          <p className="mt-1 text-brand-800">
            We sent a confirmation link to <span className="font-semibold">{email}</span>. Confirm it, then sign in.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[13px] text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <Input
            label="Full name"
            required
            autoComplete="name"
            placeholder="Ayesha Rahman"
            leftIcon={<User className="h-4 w-4" />}
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />

          <Input
            label="Work email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@business.com"
            leftIcon={<Mail className="h-4 w-4" />}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            placeholder="At least 6 characters"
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

          <Input
            label="Confirm password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            placeholder="Repeat your password"
            leftIcon={<Lock className="h-4 w-4" />}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />

          <Button type="submit" size="lg" loading={submitting} className="w-full" rightIcon={<ArrowRight className="h-4 w-4" />}>
            Create account
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
