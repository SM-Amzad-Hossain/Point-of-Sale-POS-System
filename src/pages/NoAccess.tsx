import { LogOut, RefreshCw, ShieldAlert, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/ui/Button'
import { useAuth } from '../context/AuthProvider'

export function NoAccess() {
  const { signOut, user, profileError, refreshProfile } = useAuth()
  const [retrying, setRetrying] = useState(false)

  const isConnectionIssue = Boolean(
    profileError && /fetch|network|permission denied|failed to load/i.test(profileError),
  )

  const retry = async () => {
    setRetrying(true)
    try {
      await refreshProfile()
    } finally {
      setRetrying(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200">
        {isConnectionIssue ? <WifiOff className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}
      </span>

      <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
        {profileError ? 'Could not load your staff profile' : 'Account not active'}
      </h1>

      <p className="mt-1.5 max-w-md text-sm text-slate-500">
        {profileError ? (
          <>
            You are signed in as{' '}
            <span className="font-semibold text-slate-700">{user?.email}</span>, but the workspace could not read
            your profile record.
          </>
        ) : (
          <>
            The login <span className="font-semibold text-slate-700">{user?.email}</span> is signed in but has no
            active staff profile. It may have been suspended, or an administrator needs to assign a role.
          </>
        )}
      </p>

      {profileError ? (
        <div className="mt-4 w-full max-w-md rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-left">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-rose-500">Server response</p>
          <p className="mt-0.5 break-words font-mono text-[11.5px] leading-relaxed text-rose-700">{profileError}</p>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Button onClick={retry} loading={retrying} leftIcon={<RefreshCw className="h-4 w-4" />}>
          Try again
        </Button>
        <Button variant="secondary" onClick={() => void signOut()} leftIcon={<LogOut className="h-4 w-4" />}>
          Sign out
        </Button>
      </div>

      <p className="mt-6 max-w-sm text-[11.5px] leading-relaxed text-slate-400">
        If this keeps happening, an administrator can check your role in <span className="font-medium">Team &amp; Staff</span>.
        New teammates start as Cashier until a role is assigned.
      </p>
    </div>
  )
}
