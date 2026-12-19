import { Printer } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import type { AppSettings, Product, Sale, SaleItem, SalePayment } from '../../lib/types'
import { formatDate } from '../../lib/utils'

const money = (value: number) => Number(value).toFixed(2)

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char,
  )

export interface ReceiptData {
  sale: Sale
  items: SaleItem[]
  payments: SalePayment[]
  products: Map<string, Product>
  customerName?: string | null
  cashierName?: string | null
  branchName?: string | null
  settings: AppSettings | null
  currencySymbol: string
}

export function printReceipt(data: ReceiptData) {
  const { sale, items, payments, products, customerName, cashierName, branchName, settings, currencySymbol } = data
  const totalPaid = payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
  const due = Number(sale.total) - totalPaid

  const rows = items
    .map((item) => {
      const name = products.get(item.product_id)?.name ?? 'Item'
      return `<tr>
        <td colspan="4" style="padding-top:4px">${escapeHtml(name)}</td>
      </tr>
      <tr>
        <td>${Number(item.quantity)}</td>
        <td style="text-align:right">${money(item.unit_price)}</td>
        <td style="text-align:right">${money(item.discount)}</td>
        <td style="text-align:right">${money(item.line_total)}</td>
      </tr>`
    })
    .join('')

  const paymentRows = payments
    .map(
      (payment) =>
        `<div class="row"><span>${escapeHtml(payment.method.toUpperCase())}</span><span>${money(payment.amount)}</span></div>`,
    )
    .join('')

  const paper = settings?.print_paper ?? '80mm'
  const fontSize = settings?.print_font_size ?? 11
  const bodyWidth = paper === '58mm' ? '48mm' : paper === '80mm' ? '70mm' : '180mm'
  const pageSize = paper === 'a4' ? 'A4' : `${paper} auto`
  const pageMargin = paper === 'a4' ? '12mm' : '4mm'
  const showTax = settings?.print_show_tax !== false
  const showLogo = Boolean(settings?.print_show_logo && settings?.logo_url)

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(sale.invoice_no)}</title>
<style>
  @page { size: ${pageSize}; margin: ${pageMargin}; }
  * { box-sizing: border-box; }
  body { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; font-size: ${fontSize}px; color: #111; width: ${bodyWidth}; margin: 0 auto; }
  h1 { font-size: 1.25em; margin: 0; text-align: center; letter-spacing: .02em; }
  .muted { color: #555; text-align: center; font-size: 0.88em; margin: 2px 0; }
  .logo { display: block; max-height: 14mm; max-width: 60%; margin: 0 auto 3mm; }
  .rule { border-top: 1px dashed #999; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  th { font-size: 0.8em; text-transform: uppercase; text-align: left; color: #555; border-bottom: 1px solid #999; padding-bottom: 2px; }
  th.r, td:nth-child(2), td:nth-child(3), td:nth-child(4) { text-align: right; }
  td { font-size: 0.95em; padding: 1px 0; vertical-align: top; }
  .row { display: flex; justify-content: space-between; padding: 1px 0; }
  .strong { font-weight: 700; font-size: 1.08em; }
  .center { text-align: center; }
  .footer { margin-top: 8px; text-align: center; font-size: 0.9em; color: #444; }
</style></head>
<body>
  ${showLogo ? `<img class="logo" src="${escapeHtml(settings?.logo_url ?? '')}" alt="" />` : ''}
  <h1>${escapeHtml(settings?.business_name ?? 'Receipt')}</h1>
  ${settings?.address ? `<p class="muted">${escapeHtml(settings.address)}</p>` : ''}
  ${settings?.phone ? `<p class="muted">Tel ${escapeHtml(settings.phone)}</p>` : ''}
  ${settings?.print_header_note ? `<p class="muted">${escapeHtml(settings.print_header_note)}</p>` : ''}
  <div class="rule"></div>
  <div class="row"><span>${escapeHtml(sale.invoice_no)}</span><span>${formatDate(sale.sold_at, 'dd MMM yyyy HH:mm')}</span></div>
  <div class="row"><span>${escapeHtml(branchName ?? '')}</span><span>${escapeHtml(cashierName ?? '')}</span></div>
  ${customerName ? `<div class="row"><span>Customer</span><span>${escapeHtml(customerName)}</span></div>` : ''}
  <div class="rule"></div>
  <table>
    <thead><tr><th>Qty</th><th class="r">Price</th><th class="r">Disc</th><th class="r">Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="rule"></div>
  <div class="row"><span>Subtotal</span><span>${money(sale.subtotal)}</span></div>
  ${Number(sale.discount) > 0 ? `<div class="row"><span>Discount</span><span>-${money(sale.discount)}</span></div>` : ''}
  ${showTax && Number(sale.vat_amount) > 0 ? `<div class="row"><span>VAT ${Number(sale.vat_percent)}%</span><span>${money(sale.vat_amount)}</span></div>` : ''}
  <div class="row strong"><span>TOTAL ${currencySymbol}</span><span>${money(sale.total)}</span></div>
  <div class="rule"></div>
  ${paymentRows}
  <div class="row strong"><span>Paid</span><span>${money(totalPaid)}</span></div>
  ${due > 0.004 ? `<div class="row strong"><span>Due</span><span>${money(due)}</span></div>` : ''}
  <div class="footer">
    ${escapeHtml(settings?.receipt_footer ?? 'Thank you for your purchase.')}
    <br />Powered by Nexus POS
  </div>
  <script>window.onload = function () { window.print(); }</script>
</body></html>`

  const printWindow = window.open('', '_blank', 'width=420,height=680')
  if (!printWindow) return
  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
}

export function ReceiptModal({
  open,
  onClose,
  data,
}: {
  open: boolean
  onClose: () => void
  data: ReceiptData | null
}) {
  if (!data) return null
  const { sale, items, payments, products } = data
  const totalPaid = payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
  const due = Number(sale.total) - totalPaid

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Invoice ${sale.invoice_no}`}
      description={`${formatDate(sale.sold_at, 'dd MMM yyyy, HH:mm')} · ${data.branchName ?? ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button onClick={() => printReceipt(data)} leftIcon={<Printer className="h-4 w-4" />}>
            Print receipt
          </Button>
        </>
      }
    >
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 font-mono text-[11.5px] leading-relaxed text-slate-800">
        <div className="text-center">
          <p className="text-[14px] font-bold tracking-tight">{data.settings?.business_name ?? 'Receipt'}</p>
          {data.settings?.address ? <p className="text-[10.5px] text-slate-500">{data.settings.address}</p> : null}
          {data.settings?.phone ? <p className="text-[10.5px] text-slate-500">Tel {data.settings.phone}</p> : null}
        </div>
        <div className="my-2 border-t border-dashed border-slate-300" />
        <div className="flex justify-between">
          <span>{sale.invoice_no}</span>
          <span>{formatDate(sale.sold_at, 'dd MMM HH:mm')}</span>
        </div>
        <div className="flex justify-between text-slate-500">
          <span>{data.branchName ?? ''}</span>
          <span>{data.cashierName ?? ''}</span>
        </div>
        {data.customerName ? (
          <div className="flex justify-between">
            <span>Customer</span>
            <span>{data.customerName}</span>
          </div>
        ) : null}
        <div className="my-2 border-t border-dashed border-slate-300" />
        <table className="w-full">
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="pt-1 pr-1">{products.get(item.product_id)?.name ?? 'Item'}</td>
                <td className="pt-1 text-right text-slate-500">{Number(item.quantity)}</td>
                <td className="pt-1 text-right text-slate-500">{Number(item.unit_price).toFixed(2)}</td>
                <td className="pt-1 text-right">{Number(item.line_total).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="my-2 border-t border-dashed border-slate-300" />
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>{Number(sale.subtotal).toFixed(2)}</span>
        </div>
        {Number(sale.discount) > 0 ? (
          <div className="flex justify-between">
            <span>Discount</span>
            <span>-{Number(sale.discount).toFixed(2)}</span>
          </div>
        ) : null}
        {Number(sale.vat_amount) > 0 ? (
          <div className="flex justify-between">
            <span>VAT {Number(sale.vat_percent)}%</span>
            <span>{Number(sale.vat_amount).toFixed(2)}</span>
          </div>
        ) : null}
        <div className="flex justify-between text-[12.5px] font-bold">
          <span>Total</span>
          <span>
            {data.currencySymbol}
            {Number(sale.total).toFixed(2)}
          </span>
        </div>
        <div className="my-2 border-t border-dashed border-slate-300" />
        {payments.map((payment) => (
          <div key={payment.id} className="flex justify-between">
            <span className="uppercase">{payment.method}</span>
            <span>{Number(payment.amount).toFixed(2)}</span>
          </div>
        ))}
        <div className="flex justify-between font-semibold">
          <span>Paid</span>
          <span>{totalPaid.toFixed(2)}</span>
        </div>
        {due > 0.004 ? (
          <div className="flex justify-between font-semibold text-rose-600">
            <span>Due</span>
            <span>{due.toFixed(2)}</span>
          </div>
        ) : null}
        <p className="mt-3 text-center text-[10.5px] text-slate-500">
          {data.settings?.receipt_footer ?? 'Thank you for your purchase.'}
        </p>
      </div>
    </Modal>
  )
}
