import { ChevronDown, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Product } from '../../lib/types'
import { cn, formatNumber } from '../../lib/utils'

export function ProductSelect({
  products,
  value,
  onChange,
  placeholder = 'Select product',
  stockByProduct,
  className,
}: {
  products: Product[]
  value: string
  onChange: (productId: string) => void
  placeholder?: string
  stockByProduct?: Map<string, number>
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const selected = products.find((product) => product.id === value)

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const filtered = useMemo(() => {
    const needle = term.trim().toLowerCase()
    const active = products.filter((product) => product.is_active)
    if (!needle) return active.slice(0, 40)
    return active
      .filter(
        (product) =>
          product.name.toLowerCase().includes(needle) ||
          (product.sku ?? '').toLowerCase().includes(needle) ||
          (product.barcode ?? '').includes(needle),
      )
      .slice(0, 40)
  }, [products, term])

  return (
    <div className={cn('relative', className)} ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((current) => !current)
          setTerm('')
        }}
        className="flex h-9 w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-left text-[12.5px] text-slate-700 shadow-sm transition hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      >
        <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-slate-400')}>
          {selected?.name ?? placeholder}
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
      </button>

      {open ? (
        <div className="absolute left-0 top-10 z-40 w-[min(340px,80vw)] rounded-xl border border-slate-200 bg-white p-2 shadow-pop">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Search name, SKU or barcode"
              className="h-8 w-full rounded-lg border border-slate-200 pl-7 pr-2 text-[12.5px] focus:border-brand-500 focus:outline-none"
            />
          </div>
          <ul className="mt-1.5 max-h-60 overflow-y-auto">
            {filtered.length === 0 ? (
              <li className="px-2 py-3 text-center text-[12px] text-slate-400">No products found</li>
            ) : (
              filtered.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(product.id)
                      setOpen(false)
                    }}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-slate-50',
                      product.id === value && 'bg-brand-50',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-slate-800">{product.name}</span>
                      <span className="block truncate font-mono text-[10.5px] text-slate-400">
                        {product.sku ?? 'no sku'}
                      </span>
                    </span>
                    {stockByProduct ? (
                      <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                        {formatNumber(stockByProduct.get(product.id) ?? 0, 2)} on hand
                      </span>
                    ) : null}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
