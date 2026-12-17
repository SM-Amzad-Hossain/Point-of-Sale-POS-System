import { Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-brand-600', className)} />
}

export function FullPageLoader({ label = 'Preparing your workspace…' }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50">
      <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-900">
        <span className="text-lg font-black text-white">N</span>
        <span className="absolute -inset-1 animate-ping rounded-2xl border border-brand-400/40" />
      </div>
      <p className="text-sm font-medium text-slate-500">{label}</p>
    </div>
  )
}
