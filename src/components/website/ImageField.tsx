import { useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../ui/Button'
import { uploadSiteImage } from '../../lib/website'

export function ImageField({
  label,
  value,
  onChange,
  prefix,
  hint,
}: {
  label: string
  value: string | null
  onChange: (next: string | null) => void
  prefix: string
  hint?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      const url = await uploadSiteImage(file, prefix)
      onChange(url)
      toast.success('Image uploaded')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-1.5">
      <span className="block text-[13px] font-semibold text-slate-700">{label}</span>
      <div className="flex items-start gap-3">
        <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50">
          {value ? (
            <img src={value} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="h-5 w-5 text-slate-400" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <input
            value={value ?? ''}
            onChange={(event) => onChange(event.target.value || null)}
            placeholder="Image link, or upload a file"
            className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-[13px] outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
          <div className="flex flex-wrap items-center gap-2">
            <input ref={inputRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              leftIcon={uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
            >
              {uploading ? 'Uploading…' : 'Upload'}
            </Button>
            {value ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>
                Remove
              </Button>
            ) : null}
          </div>
          {hint ? <p className="text-[11px] text-slate-500">{hint}</p> : null}
        </div>
      </div>
    </div>
  )
}
