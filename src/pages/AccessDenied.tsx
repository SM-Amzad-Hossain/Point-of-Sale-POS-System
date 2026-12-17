import { Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import { roleMeta } from '../lib/utils'

export function AccessDenied() {
  const { role } = useAuth()
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200">
        <Lock className="h-6 w-6" />
      </span>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">You do not have access</h1>
      <p className="mt-1.5 max-w-md text-sm text-slate-500">
        Your role — <span className="font-semibold text-slate-700">{roleMeta(role).label}</span> — cannot open this
        module. Ask an administrator if you need it.
      </p>
      <Link
        to="/dashboard"
        className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Back to dashboard
      </Link>
    </div>
  )
}
