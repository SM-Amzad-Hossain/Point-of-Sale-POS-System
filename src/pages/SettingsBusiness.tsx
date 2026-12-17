import { Building2, Globe2, ImagePlus, Loader2, Percent, Save, Store } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Switch } from '../components/ui/Switch'
import { Textarea } from '../components/ui/Textarea'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { logActivity, supabase } from '../lib/supabase'
import type { AppSettings } from '../lib/types'

const timezones = [
  'Asia/Dhaka',
  'Asia/Kolkata',
  'Asia/Karachi',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Kuala_Lumpur',
  'UTC',
  'Europe/London',
  'America/New_York',
]

const months = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

type FormState = {
  business_name: string
  legal_name: string
  logo_url: string
  phone: string
  email: string
  website: string
  address: string
  currency_code: string
  currency_symbol: string
  timezone: string
  vat_enabled: boolean
  vat_percent: string
  invoice_prefix: string
  purchase_prefix: string
  low_stock_threshold: string
  fiscal_year_start_month: string
  receipt_footer: string
}

const toForm = (settings: AppSettings): FormState => ({
  business_name: settings.business_name ?? '',
  legal_name: settings.legal_name ?? '',
  logo_url: settings.logo_url ?? '',
  phone: settings.phone ?? '',
  email: settings.email ?? '',
  website: settings.website ?? '',
  address: settings.address ?? '',
  currency_code: settings.currency_code ?? 'BDT',
  currency_symbol: settings.currency_symbol ?? '৳',
  timezone: settings.timezone ?? 'Asia/Dhaka',
  vat_enabled: settings.vat_enabled,
  vat_percent: String(settings.vat_percent ?? 0),
  invoice_prefix: settings.invoice_prefix ?? 'INV',
  purchase_prefix: settings.purchase_prefix ?? 'PUR',
  low_stock_threshold: String(settings.low_stock_threshold ?? 5),
  fiscal_year_start_month: String(settings.fiscal_year_start_month ?? 1),
  receipt_footer: settings.receipt_footer ?? '',
})

export function SettingsBusiness() {
  const { settings, updateSettings, refresh } = useSettings()
  const { profile } = useAuth()
  const [form, setForm] = useState<FormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (settings && !form) setForm(toForm(settings))
  }, [settings, form])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => (current ? { ...current, [key]: value } : current))

  const uploadLogo = async (file: File) => {
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Logo must be smaller than 2 MB')
      return
    }
    setUploading(true)
    try {
      const extension = file.name.split('.').pop() ?? 'png'
      const path = `branding/logo-${Date.now()}.${extension}`
      const { error } = await supabase.storage.from('media').upload(path, file, { upsert: true })
      if (error) throw error
      const { data } = supabase.storage.from('media').getPublicUrl(path)
      set('logo_url', data.publicUrl)
      toast.success('Logo uploaded — remember to save')
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const save = async () => {
    if (!form) return
    if (!form.business_name.trim()) {
      toast.error('Business name is required')
      return
    }
    if (form.vat_enabled && (Number(form.vat_percent) < 0 || Number(form.vat_percent) > 100)) {
      toast.error('VAT percent must be between 0 and 100')
      return
    }

    setSaving(true)
    try {
      await updateSettings({
        business_name: form.business_name.trim(),
        legal_name: form.legal_name.trim() || null,
        logo_url: form.logo_url || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        website: form.website.trim() || null,
        address: form.address.trim() || null,
        currency_code: form.currency_code.trim().toUpperCase(),
        currency_symbol: form.currency_symbol.trim() || '৳',
        timezone: form.timezone,
        vat_enabled: form.vat_enabled,
        vat_percent: Number(form.vat_percent) || 0,
        invoice_prefix: form.invoice_prefix.trim().toUpperCase() || 'INV',
        purchase_prefix: form.purchase_prefix.trim().toUpperCase() || 'PUR',
        low_stock_threshold: Number(form.low_stock_threshold) || 0,
        fiscal_year_start_month: Number(form.fiscal_year_start_month) || 1,
        receipt_footer: form.receipt_footer.trim() || null,
      })
      await logActivity('settings.updated', 'app_settings', null, {
        business_name: form.business_name,
        by: profile?.email,
      })
      await refresh()
      toast.success('Business settings saved')
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setSaving(false)
    }
  }

  if (!form) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Business settings"
        description="Identity, currency, tax and document numbering used across the POS, invoices and reports."
        actions={
          <Button onClick={save} loading={saving} leftIcon={<Save className="h-4 w-4" />}>
            Save changes
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-slate-400" /> Business identity
                </CardTitle>
                <CardDescription>Shown on receipts, invoices and the public website.</CardDescription>
              </div>
              <Badge tone="brand">Phase 1</Badge>
            </CardHeader>
            <CardContent className="grid gap-4 pt-4 sm:grid-cols-2">
              <Input
                label="Business name"
                value={form.business_name}
                onChange={(event) => set('business_name', event.target.value)}
                placeholder="Nexus Retail"
                className="sm:col-span-2"
              />
              <Input
                label="Legal / registered name"
                value={form.legal_name}
                onChange={(event) => set('legal_name', event.target.value)}
                placeholder="Nexus Retail Ltd."
                className="sm:col-span-2"
              />
              <Input
                label="Phone"
                value={form.phone}
                onChange={(event) => set('phone', event.target.value)}
                placeholder="+880 1700 000000"
              />
              <Input
                label="Email"
                type="email"
                value={form.email}
                onChange={(event) => set('email', event.target.value)}
                placeholder="hello@business.com"
              />
              <Input
                label="Website"
                value={form.website}
                onChange={(event) => set('website', event.target.value)}
                placeholder="https://business.com"
                className="sm:col-span-2"
              />
              <Textarea
                label="Address"
                rows={3}
                value={form.address}
                onChange={(event) => set('address', event.target.value)}
                placeholder="Street, area, city"
                className="sm:col-span-2"
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Percent className="h-4 w-4 text-slate-400" /> Tax &amp; numbering
                </CardTitle>
                <CardDescription>VAT, prefixes and stock alerts.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <Switch
                checked={form.vat_enabled}
                onChange={(value) => set('vat_enabled', value)}
                label="Charge VAT on sales"
                description="Applies the default rate to taxable products at the POS."
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Default VAT %"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={form.vat_percent}
                  onChange={(event) => set('vat_percent', event.target.value)}
                  disabled={!form.vat_enabled}
                />
                <Input
                  label="Low stock alert level"
                  type="number"
                  min={0}
                  value={form.low_stock_threshold}
                  onChange={(event) => set('low_stock_threshold', event.target.value)}
                  hint="Default reorder point for new products"
                />
                <Input
                  label="Sales invoice prefix"
                  value={form.invoice_prefix}
                  onChange={(event) => set('invoice_prefix', event.target.value)}
                  hint={`Next: ${form.invoice_prefix.toUpperCase() || 'INV'}-0001`}
                />
                <Input
                  label="Purchase voucher prefix"
                  value={form.purchase_prefix}
                  onChange={(event) => set('purchase_prefix', event.target.value)}
                  hint={`Next: ${form.purchase_prefix.toUpperCase() || 'PUR'}-0001`}
                />
                <Select
                  label="Financial year starts"
                  value={form.fiscal_year_start_month}
                  onChange={(event) => set('fiscal_year_start_month', event.target.value)}
                  options={months.map((month, index) => ({ value: String(index + 1), label: month }))}
                />
                <Input
                  label="Receipt footer"
                  value={form.receipt_footer}
                  onChange={(event) => set('receipt_footer', event.target.value)}
                  hint="Printed at the bottom of customer receipts"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ImagePlus className="h-4 w-4 text-slate-400" /> Logo
                </CardTitle>
                <CardDescription>Square PNG or JPG, up to 2 MB.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="flex items-center gap-4">
                <span className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-slate-50 text-2xl font-black text-brand-700 ring-1 ring-inset ring-slate-200">
                  {form.logo_url ? (
                    <img src={form.logo_url} alt="Business logo" className="h-full w-full object-cover" />
                  ) : (
                    form.business_name.slice(0, 1).toUpperCase()
                  )}
                </span>
                <div className="space-y-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    Upload logo
                  </Button>
                  {form.logo_url ? (
                    <button
                      type="button"
                      onClick={() => set('logo_url', '')}
                      className="block text-[12px] font-medium text-rose-600 hover:text-rose-700"
                    >
                      Remove logo
                    </button>
                  ) : null}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (file) void uploadLogo(file)
                      event.target.value = ''
                    }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Globe2 className="h-4 w-4 text-slate-400" /> Regional
                </CardTitle>
                <CardDescription>Currency and timezone.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 pt-4">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Currency code"
                  value={form.currency_code}
                  onChange={(event) => set('currency_code', event.target.value)}
                  maxLength={4}
                />
                <Input
                  label="Symbol"
                  value={form.currency_symbol}
                  onChange={(event) => set('currency_symbol', event.target.value)}
                  maxLength={3}
                />
              </div>
              <Select
                label="Timezone"
                value={form.timezone}
                onChange={(event) => set('timezone', event.target.value)}
                options={timezones.map((zone) => ({ value: zone, label: zone }))}
              />
              <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] text-slate-600">
                Preview: <span className="font-semibold text-slate-900">{form.currency_symbol} 12,500.00</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-slate-400" /> Branch defaults
                </CardTitle>
                <CardDescription>Add outlets and warehouses next.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <p className="text-[12.5px] leading-relaxed text-slate-500">
                Every sale, purchase and stock movement is tied to a branch. Set up your outlets before Phase 2 so
                products can be stocked per location.
              </p>
              <Link
                to="/branches"
                className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-[13px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 shadow-sm transition hover:bg-slate-50"
              >
                Manage branches
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
