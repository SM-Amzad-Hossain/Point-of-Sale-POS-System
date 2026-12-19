import { Plus, Trash2 } from 'lucide-react'
import type { Product } from '../../lib/types'
import { cn, formatNumber, toNumber } from '../../lib/utils'
import { ProductSelect } from './ProductSelect'

export interface LineRow {
  key: string
  product_id: string
  quantity: string
  unit_cost: string
}

export function newLine(unitCost = ''): LineRow {
  return {
    key: Math.random().toString(36).slice(2, 10),
    product_id: '',
    quantity: '1',
    unit_cost: unitCost,
  }
}

export function LineItems({
  rows,
  onChange,
  products,
  showCost = true,
  autoFillCost = true,
  stockByProduct,
  currency,
  emptyHint = 'Add a product to get started',
}: {
  rows: LineRow[]
  onChange: (rows: LineRow[]) => void
  products: Product[]
  showCost?: boolean
  autoFillCost?: boolean
  stockByProduct?: Map<string, number>
  currency: (value: number, options?: { decimals?: boolean }) => string
  emptyHint?: string
}) {
  const update = (key: string, patch: Partial<LineRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))

  const selectProduct = (key: string, productId: string) => {
    const product = products.find((entry) => entry.id === productId)
    update(key, {
      product_id: productId,
      ...(autoFillCost && product ? { unit_cost: String(product.cost_price) } : {}),
    })
  }

  const total = rows.reduce((sum, row) => sum + toNumber(row.quantity) * toNumber(row.unit_cost), 0)

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[520px] text-left">
          <thead>
            <tr className="bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-400">
              <th className="px-2 py-2">Product</th>
              <th className="w-24 px-2 py-2">Qty</th>
              {showCost ? <th className="w-28 px-2 py-2">Unit cost</th> : <th className="w-24 px-2 py-2">Value</th>}
              <th className="w-16 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-[12.5px] text-slate-400">
                  {emptyHint}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const product = products.find((entry) => entry.id === row.product_id)
                const lineValue = toNumber(row.quantity) * (showCost ? toNumber(row.unit_cost) : Number(product?.cost_price ?? 0))
                return (
                  <tr key={row.key} className="border-t border-slate-100">
                    <td className="px-2 py-1.5">
                      <ProductSelect
                        products={products}
                        value={row.product_id}
                        onChange={(productId) => selectProduct(row.key, productId)}
                        stockByProduct={stockByProduct}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        min={0}
                        step="0.001"
                        value={row.quantity}
                        onChange={(event) => update(row.key, { quantity: event.target.value })}
                        className="h-9 w-full rounded-lg border border-slate-200 px-2 text-[12.5px] focus:border-brand-500 focus:outline-none"
                      />
                    </td>
                    {showCost ? (
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={row.unit_cost}
                          onChange={(event) => update(row.key, { unit_cost: event.target.value })}
                          className="h-9 w-full rounded-lg border border-slate-200 px-2 text-[12.5px] focus:border-brand-500 focus:outline-none"
                        />
                      </td>
                    ) : (
                      <td className="px-2 py-1.5 text-[12px] text-slate-500">{currency(lineValue)}</td>
                    )}
                    <td className="px-2 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => onChange(rows.filter((entry) => entry.key !== row.key))}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Remove line"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onChange([...rows, newLine()])}
          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 transition hover:border-brand-400 hover:text-brand-700"
        >
          <Plus className="h-3.5 w-3.5" /> Add product
        </button>
        <p className="text-[12.5px] text-slate-500">
          Lines: <span className="font-semibold text-slate-800">{rows.length}</span>
          {showCost ? (
            <>
              {' · '}Subtotal{' '}
              <span className={cn('font-semibold text-slate-900')}>{currency(total)}</span>
            </>
          ) : null}
        </p>
      </div>
    </div>
  )
}
