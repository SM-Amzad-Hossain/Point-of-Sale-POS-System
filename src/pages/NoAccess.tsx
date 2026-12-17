import { LogOut, ShieldX } from 'lucide-react'
import { useAuth } from '../context/AuthProvider'
import { Button } from '../components/ui/Button'

export function NoAccess() {
  const { signOut, user } = useAuth()
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200">
        <ShieldX className="h-6 w-6" />
      </span>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">Account not active</h1>
      <p className="mt-1.5 max-w-md text-sm text-slate-500">
        The login <span className="font-semibold text-slate-700">{user?.email}</span> is signed in but has no active
        staff profile. It may have been suspended, or an administrator needs to assign a role.
      </p>
      <Button
        className="mt-5"
        variant="secondary"
        onClick={() => void signOut()}
        leftIcon={<LogOut className="h-4 w-4" />}
      >
        Sign out
      </Button>
    </div>
  )
}
