import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Banknote,
  Barcode,
  ChevronUp,
  CreditCard,
  Minus,
  Pause,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { ProductAvatar } from '../components/catalog/ProductAvatar'
import { ReceiptModal, type ReceiptData } from '../components/sales/Receipt'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Select } from '../components/ui/Select'
import { Textarea } from '../components/ui/Textarea'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { logActivity, supabase } from '../lib/supabase'
import type {
  CashShiftSummary,
  Customer,
  CustomerBalance,
  HeldBill,
  Product,
  ProductCategory,
  Sale,
  SaleItem,
  SalePayment,
  StockOnHand,
} from '../lib/types'
import { cn, formatNumber, toNumber } from '../lib/utils'

interface CartLine {
  key: string
  product_id: string
  quantity: string
  unit_price: string
}

interface TenderRow {
  key: string
  method: string
  amount: string
}

const uid = () => Math.random().toString(36).slice(2, 10)

const METHOD_ICON: Record<string, typeof Banknote> = {
  cash: Banknote,
  card: CreditCard,
  mobile: Smartphone,
  bank: Wallet,
}

export function PosTerminal() {
  const { profile } = useAuth()
  const { settings, branches, currentBranch, currency } = useSettings()
  const queryClient = useQueryClient()

  const [branchId, setBranchId] = useState(currentBranch?.id ?? branches[0]?.id ?? '')
  const [term, setTerm] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [customerId, setCustomerId] = useState('')
  const [discount, setDiscount] = useState('0')
  const [vatPercent, setVatPercent] = useState(String(settings?.vat_enabled ? settings.vat_percent : 0))
  const [note, setNote] = useState('')
  const [payOpen, setPayOpen] = useState(false)
  const [heldOpen, setHeldOpen] = useState(false)
  const [receipt, setReceipt] = useState<ReceiptData | null>(null)
  const [tenders, setTenders] = useState<TenderRow[]>([{ key: uid(), method: 'cash', amount: '' }])
  const [shiftModal, setShiftModal] = useState<'open' | 'close' | null>(null)
  const [openingFloat, setOpeningFloat] = useState('0')
  const [closingAmount, setClosingAmount] = useState('')
  const [shiftNote, setShiftNote] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  const effectiveBranch = branchId || currentBranch?.id || branches[0]?.id || ''

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Product[]
    },
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['product-categories'],
    queryFn: async () => {
      const { data, error } = await supabase.from('product_categories').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as ProductCategory[]
    },
  })

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('customers').select('*').order('name')
      if (error) throw new Error(error.message)
      return (data ?? []) as Customer[]
    },
  })

  const { data: stock = [] } = useQuery({
    queryKey: ['stock-on-hand', effectiveBranch],
    queryFn: async () => {
      const { data, error } = await supabase.from('stock_on_hand').select('*').eq('branch_id', effectiveBranch)
      if (error) throw new Error(error.message)
      return (data ?? []) as StockOnHand[]
    },
    enabled: Boolean(effectiveBranch),
  })

  const { data: shift } = useQuery({
    queryKey: ['open-shift', effectiveBranch],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_shift_summary')
        .select('*')
        .eq('branch_id', effectiveBranch)
        .eq('status', 'open')
        .order('opened_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw new Error(error.message)
      return (data as CashShiftSummary | null) ?? null
    },
    enabled: Boolean(effectiveBranch),
  })

  const { data: heldBills = [] } = useQuery({
    queryKey: ['held-bills', effectiveBranch],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('held_bills')
        .select('*')
        .eq('branch_id', effectiveBranch)
        .order('created_at', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as HeldBill[]
    },
    enabled: Boolean(effectiveBranch),
  })

  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories])
  const stockMap = useMemo(() => new Map(stock.map((row) => [row.product_id, Number(row.quantity)])), [stock])
  const customer = customers.find((entry) => entry.id === customerId) ?? null

  const { data: customerBalance } = useQuery({
    queryKey: ['customer-balance', customerId],
    queryFn: async () => {
      const { data, error } = await supabase.from('customer_balances').select('*').eq('customer_id', customerId).maybeSingle()
      if (error) throw new Error(error.message)
      return (data as CustomerBalance | null) ?? null
    },
    enabled: Boolean(customerId),
  })

  const filteredProducts = useMemo(() => {
    const needle = term.trim().toLowerCase()
    return products
      .filter((product) => product.is_active)
      .filter((product) => (categoryId ? product.category_id === categoryId : true))
      .filter(
        (product) =>
          !needle ||
          product.name.toLowerCase().includes(needle) ||
          (product.sku ?? '').toLowerCase().includes(needle) ||
          (product.barcode ?? '').includes(needle),
      )
  }, [products, term, categoryId])

  const cartLines = useMemo(
    () =>
      cart.map((line) => {
        const product = productMap.get(line.product_id)
        return {
          ...line,
          product,
          quantityValue: toNumber(line.quantity),
          priceValue: toNumber(line.unit_price),
          lineTotal: toNumber(line.quantity) * toNumber(line.unit_price),
        }
      }),
    [cart, productMap],
  )

  const subtotal = cartLines.reduce((sum, line) => sum + line.lineTotal, 0)
  const discountValue = Math.min(Math.max(toNumber(discount), 0), subtotal)
  const vatValue = ((subtotal - discountValue) * toNumber(vatPercent)) / 100
  const total = Math.max(subtotal - discountValue + vatValue, 0)
  const itemCount = cartLines.reduce((sum, line) => sum + line.quantityValue, 0)
  const tenderTotal = tenders.reduce((sum, row) => sum + toNumber(row.amount), 0)
  const remaining = Math.max(total - tenderTotal, 0)
  const change = Math.max(tenderTotal - total, 0)

  const defaultPrice = (product: Product, wholesale: boolean) => {
    const price = wholesale ? product.wholesale_price ?? product.selling_price : product.selling_price
    return String(Number(price ?? 0))
  }

  const addProduct = (product: Product) => {
    const wholesale = customer?.customer_type === 'wholesale'
    setCart((current) => {
      const existing = current.find((line) => line.product_id === product.id)
      if (existing) {
        return current.map((line) =>
          line.product_id === product.id ? { ...line, quantity: String(toNumber(line.quantity) + 1) } : line,
        )
      }
      return [
        ...current,
        { key: uid(), product_id: product.id, quantity: '1', unit_price: defaultPrice(product, wholesale) },
      ]
    })
  }

  const updateQuantity = (key: string, next: string) => {
    setCart((current) => current.map((line) => (line.key === key ? { ...line, quantity: next } : line)))
  }

  const repriceForCustomer = (nextCustomerId: string) => {
    setCustomerId(nextCustomerId)
    const nextCustomer = customers.find((entry) => entry.id === nextCustomerId)
    const wholesale = nextCustomer?.customer_type === 'wholesale'
    setCart((current) =>
      current.map((line) => {
        const product = productMap.get(line.product_id)
        if (!product) return line
        const known = [Number(product.selling_price), Number(product.wholesale_price ?? product.selling_price)]
        if (!known.includes(toNumber(line.unit_price))) return line
        return { ...line, unit_price: defaultPrice(product, wholesale) }
      }),
    )
  }

  const scanEnter = () => {
    const needle = term.trim().toLowerCase()
    if (!needle) return
    const exact = products.find(
      (product) =>
        product.barcode?.toLowerCase() === needle ||
        product.sku?.toLowerCase() === needle ||
        product.name.toLowerCase() === needle,
    )
    const match = exact ?? (filteredProducts.length === 1 ? filteredProducts[0] : null)
    if (!match) {
      toast.error('No product matches that barcode')
      return
    }
    addProduct(match)
    setTerm('')
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'F2') {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === 'F4') {
        event.preventDefault()
        if (cart.length > 0) openPayment()
      }
      if (event.key === 'F8') {
        event.preventDefault()
        if (cart.length > 0) holdBill()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const openPayment = () => {
    setTenders([{ key: uid(), method: 'cash', amount: total > 0 ? String(Number(total.toFixed(2))) : '' }])
    setPayOpen(true)
  }

  const invalidateAfterSale = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['stock-on-hand'] }),
      queryClient.invalidateQueries({ queryKey: ['sales'] }),
      queryClient.invalidateQueries({ queryKey: ['sale-balances'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-balances'] }),
      queryClient.invalidateQueries({ queryKey: ['open-shift'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-sales'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-balance'] }),
    ])
  }

  const completeSale = useMutation({
    mutationFn: async () => {
      if (cart.length === 0) throw new Error('The cart is empty')
      if (!effectiveBranch) throw new Error('Choose a branch')
      if (remaining > 0.004 && !customerId) throw new Error('Payment is short — choose a customer to sell on credit')

      const payload = cartLines.map((line) => ({
        product_id: line.product_id,
        quantity: line.quantityValue,
        unit_price: line.priceValue,
      }))
      const paymentPayload = tenders
        .filter((row) => toNumber(row.amount) > 0)
        .map((row) => ({ method: row.method, amount: toNumber(row.amount) }))

      const { data, error } = await supabase.rpc('finalize_sale', {
        p_branch_id: effectiveBranch,
        p_customer_id: customerId || null,
        p_items: payload,
        p_payments: paymentPayload,
        p_discount: discountValue,
        p_vat_percent: toNumber(vatPercent),
        p_note: note.trim() || null,
        p_sold_at: new Date().toISOString(),
      })
      if (error) throw new Error(error.message)
      const saleId = data as string

      const [saleRow, itemRows, paymentRows] = await Promise.all([
        supabase.from('sales').select('*').eq('id', saleId).single(),
        supabase.from('sale_items').select('*').eq('sale_id', saleId),
        supabase.from('sale_payments').select('*').eq('sale_id', saleId),
      ])
      if (saleRow.error) throw new Error(saleRow.error.message)

      await logActivity('sale.completed', 'sale', saleId, { total })

      return {
        sale: saleRow.data as Sale,
        items: (itemRows.data ?? []) as SaleItem[],
        payments: (paymentRows.data ?? []) as SalePayment[],
      }
    },
    onSuccess: async ({ sale, items, payments }) => {
      setReceipt({
        sale,
        items,
        payments,
        products: productMap,
        customerName: customer?.name ?? null,
        cashierName: profile?.full_name ?? null,
        branchName: branches.find((branch) => branch.id === effectiveBranch)?.name ?? null,
        settings,
        currencySymbol: settings?.currency_symbol ?? '৳',
      })
      setPayOpen(false)
      setCart([])
      setDiscount('0')
      setNote('')
      setCustomerId('')
      toast.success(`Invoice ${sale.invoice_no} completed`)
      await invalidateAfterSale()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const saveHeld = useMutation({
    mutationFn: async () => {
      if (cart.length === 0) throw new Error('The cart is empty')
      const { error } = await supabase.from('held_bills').insert({
        branch_id: effectiveBranch,
        customer_id: customerId || null,
        label: customer?.name ?? `Counter bill ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`,
        items: cartLines.map((line) => ({
          product_id: line.product_id,
          quantity: line.quantityValue,
          unit_price: line.priceValue,
        })),
        discount: discountValue,
        vat_percent: toNumber(vatPercent),
        note: note.trim() || null,
        created_by: profile?.id ?? null,
      })
      if (error) throw new Error(error.message)
    },
    onSuccess: async () => {
      toast.success('Bill held — retrieve it any time')
      setCart([])
      setDiscount('0')
      setNote('')
      setCustomerId('')
      await queryClient.invalidateQueries({ queryKey: ['held-bills', effectiveBranch] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const holdBill = () => {
    if (cart.length > 0) saveHeld.mutate()
  }

  const resumeBill = async (bill: HeldBill) => {
    setCart(
      (bill.items ?? []).map((item) => ({
        key: uid(),
        product_id: item.product_id,
        quantity: String(item.quantity),
        unit_price: String(item.unit_price),
      })),
    )
    repriceForCustomer(bill.customer_id ?? '')
    setDiscount(String(bill.discount ?? 0))
    setVatPercent(String(bill.vat_percent ?? 0))
    setNote(bill.note ?? '')
    setHeldOpen(false)
    const { error } = await supabase.from('held_bills').delete().eq('id', bill.id)
    if (!error) await queryClient.invalidateQueries({ queryKey: ['held-bills', effectiveBranch] })
  }

  const abandonBill = async (bill: HeldBill) => {
    const { error } = await supabase.from('held_bills').delete().eq('id', bill.id)
    if (error) toast.error(error.message)
    else await queryClient.invalidateQueries({ queryKey: ['held-bills', effectiveBranch] })
  }

  const openShift = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('open_shift', {
        p_branch_id: effectiveBranch,
        p_opening_float: toNumber(openingFloat),
      })
      if (error) throw new Error(error.message)
      await logActivity('shift.opened', 'cash_shift', effectiveBranch, { opening_float: toNumber(openingFloat) })
    },
    onSuccess: async () => {
      toast.success('Shift opened — happy selling')
      setShiftModal(null)
      setOpeningFloat('0')
      await queryClient.invalidateQueries({ queryKey: ['open-shift', effectiveBranch] })
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const closeShift = useMutation({
    mutationFn: async () => {
      if (!shift) throw new Error('No open shift')
      const { error } = await supabase.rpc('close_shift', {
        p_shift_id: shift.id,
        p_closing_amount: toNumber(closingAmount),
        p_note: shiftNote.trim() || null,
      })
      if (error) throw new Error(error.message)
      await logActivity('shift.closed', 'cash_shift', shift.id, { closing: toNumber(closingAmount) })
    },
    onSuccess: async () => {
      toast.success('Shift closed and reconciled')
      setShiftModal(null)
      setClosingAmount('')
      setShiftNote('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['open-shift', effectiveBranch] }),
        queryClient.invalidateQueries({ queryKey: ['cash-shifts'] }),
      ])
    },
    onError: (error: Error) => toast.error(error.message),
  })

  return (
    <div className="pb-28 xl:pb-6">
      <PageHeader
        title="POS terminal"
        description="Scan or tap products, take split payments, hold a bill when the queue moves on."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={effectiveBranch}
              onChange={(event) => {
                setBranchId(event.target.value)
                setCart([])
              }}
              options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
              containerClassName="w-48"
            />
            {shift ? (
              <div className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5">
                <span className="flex h-2 w-2 rounded-full bg-brand-500" />
                <div className="leading-tight">
                  <p className="text-[11.5px] font-semibold text-brand-800">{shift.shift_no} open</p>
                  <p className="text-[10.5px] text-brand-700">
                    Drawer {currency(shift.expected_cash)} · float {currency(shift.opening_float, { decimals: false })}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setClosingAmount(String(Number(shift.expected_cash.toFixed(2))))
                    setShiftNote('')
                    setShiftModal('close')
                  }}
                >
                  Close
                </Button>
              </div>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setOpeningFloat('0')
                  setShiftModal('open')
                }}
              >
                Open shift
              </Button>
            )}
            <Button variant="secondary" onClick={() => setHeldOpen(true)} leftIcon={<Pause className="h-4 w-4" />}>
              Held {heldBills.length > 0 ? `(${heldBills.length})` : ''}
            </Button>
          </div>
        }
      />

      {!shift ? (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
          <Banknote className="h-4 w-4" />
          No shift is open for {branches.find((branch) => branch.id === effectiveBranch)?.name ?? 'this branch'} — sales
          will still post, but the cash drawer cannot be reconciled until you open one.
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card className="flex min-h-[560px] flex-col">
          <div className="space-y-3 border-b border-slate-100 p-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                ref={searchRef}
                autoFocus
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    scanEnter()
                  }
                }}
                placeholder="Scan barcode or search products (F2)"
                leftIcon={<Barcode className="h-4 w-4" />}
                containerClassName="flex-1"
              />
              <Select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                options={[
                  { value: '', label: 'All categories' },
                  ...categories.map((category) => ({ value: category.id, label: category.name })),
                ]}
                containerClassName="sm:w-48"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryId('')}
                className={
                  categoryId === ''
                    ? 'rounded-full bg-ink-900 px-2.5 py-1 text-[11.5px] font-semibold text-white'
                    : 'rounded-full border border-slate-200 px-2.5 py-1 text-[11.5px] font-medium text-slate-600 hover:border-slate-300'
                }
              >
                All
              </button>
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setCategoryId(category.id)}
                  className={
                    categoryId === category.id
                      ? 'rounded-full bg-ink-900 px-2.5 py-1 text-[11.5px] font-semibold text-white'
                      : 'rounded-full border border-slate-200 px-2.5 py-1 text-[11.5px] font-medium text-slate-600 hover:border-slate-300'
                  }
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid flex-1 auto-rows-min gap-2 overflow-y-auto p-3 grid-cols-2 lg:grid-cols-3">
            {filteredProducts.length === 0 ? (
              <div className="col-span-full">
                <EmptyState icon={Search} title="No products match" description="Try a name, SKU or barcode." />
              </div>
            ) : (
              filteredProducts.map((product) => {
                const qty = stockMap.get(product.id) ?? 0
                const wholesale = customer?.customer_type === 'wholesale'
                const price = wholesale
                  ? product.wholesale_price ?? product.selling_price
                  : product.selling_price
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={qty <= 0}
                    onClick={() => addProduct(product)}
                    className={cn(
                      'group flex flex-col rounded-xl border border-slate-200 bg-white p-2.5 text-left transition',
                      qty <= 0
                        ? 'cursor-not-allowed opacity-55'
                        : 'hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <ProductAvatar name={product.name} src={product.image_url} />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[12.5px] font-semibold leading-snug text-slate-800">
                          {product.name}
                        </p>
                        <p className="mt-0.5 truncate text-[10.5px] text-slate-400">
                          {product.category_id ? categoryMap.get(product.category_id)?.name : product.sku}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-end justify-between gap-1">
                      <span className="text-[13.5px] font-bold text-slate-900">{currency(price)}</span>
                      <Badge tone={qty <= 0 ? 'rose' : qty <= Number(product.reorder_level) ? 'amber' : 'brand'}>
                        {qty <= 0 ? 'Out' : `${formatNumber(qty, qty % 1 === 0 ? 0 : 2)} left`}
                      </Badge>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </Card>

        <Card id="current-bill" className="flex h-fit flex-col xl:sticky xl:top-4">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-slate-400" />
              <p className="text-[13px] font-semibold text-slate-900">Current bill</p>
            </div>
            {cart.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCart([])
                  setDiscount('0')
                  setNote('')
                }}
                className="text-[11.5px] font-semibold text-slate-400 hover:text-rose-600"
              >
                Clear
              </button>
            ) : null}
          </div>

          <div className="border-b border-slate-100 p-3">
            <Select
              value={customerId}
              onChange={(event) => repriceForCustomer(event.target.value)}
              placeholder="Walk-in customer"
              options={customers.map((entry) => ({
                value: entry.id,
                label: `${entry.name}${entry.customer_type === 'wholesale' ? ' · wholesale' : ''}`,
              }))}
            />
            {customerBalance && Number(customerBalance.balance) > 0 ? (
              <p className="mt-1.5 text-[11px] text-amber-700">
                Existing due {currency(customerBalance.balance)}
                {Number(customerBalance.credit_limit) > 0
                  ? ` · limit ${currency(customerBalance.credit_limit, { decimals: false })}`
                  : ' · no credit limit'}
              </p>
            ) : null}
          </div>

          <div className="max-h-[38vh] min-h-[120px] overflow-y-auto">
            {cartLines.length === 0 ? (
              <div className="px-3 py-10 text-center text-[12px] text-slate-400">
                Scan a barcode or tap a product to start.
              </div>
            ) : (
              <ul className="divide-y divide-slate-50">
                {cartLines.map((line) => (
                  <li key={line.key} className="flex items-start gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-slate-800">
                        {line.product?.name ?? 'Product'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {currency(line.priceValue)} × {formatNumber(line.quantityValue, 2)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateQuantity(line.key, String(Math.max(line.quantityValue - 1, 0.001)))}
                        className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        value={line.quantity}
                        onChange={(event) => updateQuantity(line.key, event.target.value)}
                        className="h-6 w-11 rounded-md border border-slate-200 text-center text-[11.5px] focus:border-brand-500 focus:outline-none"
                        inputMode="decimal"
                      />
                      <button
                        type="button"
                        onClick={() => updateQuantity(line.key, String(line.quantityValue + 1))}
                        className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="w-16 shrink-0 text-right">
                      <p className="text-[12.5px] font-semibold text-slate-900">{currency(line.lineTotal)}</p>
                      <button
                        type="button"
                        onClick={() => setCart((current) => current.filter((entry) => entry.key !== line.key))}
                        className="text-[10.5px] text-slate-400 hover:text-rose-600"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2 border-t border-slate-100 p-3">
            <div className="grid grid-cols-2 gap-2">
              <Input
                label="Discount"
                type="number"
                min={0}
                step="0.01"
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
                className="h-9"
              />
              <Input
                label="VAT %"
                type="number"
                min={0}
                step="0.01"
                value={vatPercent}
                onChange={(event) => setVatPercent(event.target.value)}
                className="h-9"
              />
            </div>
            <div className="space-y-1 text-[12.5px]">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal · {formatNumber(itemCount, 0)} items</span>
                <span>{currency(subtotal)}</span>
              </div>
              {discountValue > 0 ? (
                <div className="flex justify-between text-slate-500">
                  <span>Discount</span>
                  <span>− {currency(discountValue)}</span>
                </div>
              ) : null}
              {vatValue > 0 ? (
                <div className="flex justify-between text-slate-500">
                  <span>VAT {formatNumber(toNumber(vatPercent), 2)}%</span>
                  <span>{currency(vatValue)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-dashed border-slate-200 pt-1.5 text-[16px] font-bold text-slate-900">
                <span>Total</span>
                <span>{currency(total)}</span>
              </div>
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button
                size="lg"
                disabled={cart.length === 0}
                onClick={openPayment}
                leftIcon={<Banknote className="h-4 w-4" />}
              >
                Pay {currency(total)}
              </Button>
              <Button
                size="lg"
                variant="secondary"
                disabled={cart.length === 0}
                onClick={holdBill}
                title="Hold bill (F8)"
              >
                <Pause className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-center text-[10.5px] text-slate-400">F2 search · F4 pay · F8 hold</p>
          </div>
        </Card>
      </div>

      {cart.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-md xl:hidden">
          <button
            type="button"
            onClick={() => document.getElementById('current-bill')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="flex w-full items-center justify-between gap-3 rounded-xl bg-brand-600 px-4 py-3 text-white shadow-pop"
          >
            <span className="flex items-center gap-2 text-[13px] font-semibold">
              <ShoppingCart className="h-4 w-4" />
              {formatNumber(itemCount, 0)} {itemCount === 1 ? 'item' : 'items'}
            </span>
            <span className="flex items-center gap-1.5 text-[14px] font-bold">
              {currency(total)}
              <ChevronUp className="h-4 w-4" />
            </span>
          </button>
        </div>
      ) : null}

      {/* Payment */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        size="lg"
        title="Take payment"
        description={`Invoice total ${currency(total)}${customer ? ` · ${customer.name}` : ' · walk-in'}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayOpen(false)}>
              Back to bill
            </Button>
            <Button
              loading={completeSale.isPending}
              disabled={remaining > 0.004 && !customerId}
              onClick={() => completeSale.mutate()}
              leftIcon={<Printer className="h-4 w-4" />}
            >
              Complete sale
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">Amount due</span>
              <span className="text-[22px] font-bold tracking-tight text-slate-900">{currency(total)}</span>
            </div>
          </div>

          <div className="space-y-2">
            {tenders.map((row, index) => {
              const Icon = METHOD_ICON[row.method] ?? Banknote
              return (
                <div key={row.key} className="flex items-end gap-2">
                  <Select
                    label={index === 0 ? 'Method' : undefined}
                    value={row.method}
                    onChange={(event) =>
                      setTenders((current) =>
                        current.map((entry) => (entry.key === row.key ? { ...entry, method: event.target.value } : entry)),
                      )
                    }
                    options={[
                      { value: 'cash', label: 'Cash' },
                      { value: 'card', label: 'Card' },
                      { value: 'mobile', label: 'Mobile wallet' },
                      { value: 'bank', label: 'Bank' },
                    ]}
                    containerClassName="w-40"
                  />
                  <Input
                    label={index === 0 ? 'Amount tendered' : undefined}
                    type="number"
                    min={0}
                    step="0.01"
                    value={row.amount}
                    onChange={(event) =>
                      setTenders((current) =>
                        current.map((entry) => (entry.key === row.key ? { ...entry, amount: event.target.value } : entry)),
                      )
                    }
                    leftIcon={<Icon className="h-4 w-4" />}
                    containerClassName="flex-1"
                  />
                  {tenders.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setTenders((current) => current.filter((entry) => entry.key !== row.key))}
                      className="mb-0.5 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const paid = tenderTotal
                setTenders((current) => [
                  ...current,
                  { key: uid(), method: 'card', amount: String(Math.max(Number((total - paid).toFixed(2)), 0)) },
                ])
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Split payment
            </Button>
            <div className="ml-auto flex gap-1.5">
              {[total, 500, 1000, 2000].map((amount, index) => (
                <button
                  key={`${amount}-${index}`}
                  type="button"
                  onClick={() =>
                    setTenders((current) =>
                      current.map((entry, entryIndex) =>
                        entryIndex === 0 ? { ...entry, amount: String(Number(amount.toFixed(2))) } : entry,
                      ),
                    )
                  }
                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11.5px] font-semibold text-slate-600 hover:border-brand-300 hover:text-brand-700"
                >
                  {index === 0 ? 'Exact' : currency(amount, { decimals: false })}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1 rounded-xl border border-slate-200 px-3 py-2 text-[12.5px]">
            <div className="flex justify-between text-slate-500">
              <span>Tendered</span>
              <span>{currency(tenderTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Remaining</span>
              <span className={cn('font-semibold', remaining > 0 ? 'text-rose-600' : 'text-brand-700')}>
                {currency(remaining)}
              </span>
            </div>
            {change > 0 ? (
              <div className="flex justify-between font-semibold text-slate-900">
                <span>Change</span>
                <span>{currency(change)}</span>
              </div>
            ) : null}
          </div>

          {remaining > 0.004 ? (
            customerId ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
                {currency(remaining)} will be added to {customer?.name ?? 'the customer'}&apos;s due.
              </p>
            ) : (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
                Choose a customer above to sell the remaining {currency(remaining)} on credit.
              </p>
            )
          ) : null}

          <Textarea
            label="Note"
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Optional note for the invoice"
          />
        </div>
      </Modal>

      {/* Held bills */}
      <Modal
        open={heldOpen}
        onClose={() => setHeldOpen(false)}
        title="Held bills"
        description="Resume a parked bill or discard it."
        footer={
          <Button variant="secondary" onClick={() => setHeldOpen(false)}>
            Close
          </Button>
        }
      >
        {heldBills.length === 0 ? (
          <EmptyState icon={Pause} title="Nothing on hold" description="Hold a bill when a customer steps aside." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {heldBills.map((bill) => {
              const billTotal = (bill.items ?? []).reduce(
                (sum, item) => sum + Number(item.quantity) * Number(item.unit_price),
                0,
              )
              return (
                <li key={bill.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] font-semibold text-slate-800">{bill.label ?? 'Held bill'}</p>
                    <p className="text-[11px] text-slate-400">
                      {(bill.items ?? []).length} lines · {currency(billTotal)} ·{' '}
                      {new Date(bill.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => resumeBill(bill)}>
                    Resume
                  </Button>
                  <button
                    type="button"
                    onClick={() => abandonBill(bill)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Modal>

      {/* Shift open */}
      <Modal
        open={shiftModal === 'open'}
        onClose={() => setShiftModal(null)}
        title="Open shift"
        description="Record the cash float in the drawer before the first sale."
        footer={
          <>
            <Button variant="secondary" onClick={() => setShiftModal(null)}>
              Cancel
            </Button>
            <Button loading={openShift.isPending} onClick={() => openShift.mutate()}>
              Open shift
            </Button>
          </>
        }
      >
        <Input
          label="Opening float"
          type="number"
          min={0}
          step="0.01"
          value={openingFloat}
          onChange={(event) => setOpeningFloat(event.target.value)}
          hint="Cash already in the drawer"
        />
      </Modal>

      {/* Shift close */}
      <Modal
        open={shiftModal === 'close'}
        onClose={() => setShiftModal(null)}
        title="Close shift"
        description={shift ? `${shift.shift_no} · expected ${currency(shift.expected_cash)}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShiftModal(null)}>
              Cancel
            </Button>
            <Button loading={closeShift.isPending} onClick={() => closeShift.mutate()}>
              Close & reconcile
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: 'Float', value: shift?.opening_float ?? 0 },
              { label: 'Cash sales', value: shift?.cash_sales ?? 0 },
              { label: 'Expected', value: shift?.expected_cash ?? 0 },
            ].map((row) => (
              <div key={row.label} className="rounded-xl bg-slate-50 px-2 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{row.label}</p>
                <p className="mt-0.5 text-[13px] font-semibold text-slate-800">{currency(row.value)}</p>
              </div>
            ))}
          </div>
          <Input
            label="Counted cash"
            type="number"
            min={0}
            step="0.01"
            value={closingAmount}
            onChange={(event) => setClosingAmount(event.target.value)}
            hint={
              shift
                ? `Difference ${currency(toNumber(closingAmount) - Number(shift.expected_cash))}`
                : undefined
            }
          />
          <Textarea
            label="Note"
            rows={2}
            value={shiftNote}
            onChange={(event) => setShiftNote(event.target.value)}
            placeholder="Handover notes, shortages, petty cash…"
          />
        </div>
      </Modal>

      <ReceiptModal open={Boolean(receipt)} onClose={() => setReceipt(null)} data={receipt} />
    </div>
  )
}
