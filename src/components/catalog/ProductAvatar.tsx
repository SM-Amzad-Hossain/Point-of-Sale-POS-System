import { cn } from '../../lib/utils'

const palettes = [
  'from-brand-100 to-brand-200 text-brand-800',
  'from-indigo-100 to-indigo-200 text-indigo-800',
  'from-amber-100 to-amber-200 text-amber-800',
  'from-sky-100 to-sky-200 text-sky-800',
  'from-rose-100 to-rose-200 text-rose-800',
  'from-emerald-100 to-emerald-200 text-emerald-800',
]

export function ProductAvatar({
  name,
  src,
  className,
}: {
  name: string
  src?: string | null
  className?: string
}) {
  const palette = palettes[name.charCodeAt(0) % palettes.length]
  return (
    <span
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br text-[13px] font-bold ring-1 ring-inset ring-black/5',
        palette,
        className,
      )}
    >
      {src ? (
        <img src={src} alt={name} className="h-full w-full object-cover" />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </span>
  )
}
