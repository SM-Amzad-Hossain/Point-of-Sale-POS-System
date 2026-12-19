import { Check, Monitor, Moon, Palette, Printer, RotateCcw, Save, Sun } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { Switch } from '../components/ui/Switch'
import { Textarea } from '../components/ui/Textarea'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import {
  accentOptions,
  applyAppearance,
  appearanceDefaults,
  appearanceFromSettings,
  densityOptions,
  paperOptions,
  themeOptions,
  type AccentColor,
  type PrintPaper,
  type ThemeMode,
  type UiDensity,
} from '../lib/appearance'
import { logActivity } from '../lib/supabase'
import { cn } from '../lib/utils'

const themeIcons: Record<ThemeMode, typeof Sun> = { light: Sun, dark: Moon, system: Monitor }

const paperWidth: Record<PrintPaper, string> = { '58mm': '50mm', '80mm': '72mm', a4: '170mm' }

type FormState = {
  theme_mode: ThemeMode
  accent_color: AccentColor
  ui_density: UiDensity
  reduce_motion: boolean
  print_paper: PrintPaper
  print_font_size: string
  print_header_note: string
  print_show_logo: boolean
  print_show_tax: boolean
  receipt_footer: string
}

const toForm = (settings: ReturnType<typeof appearanceFromSettings> & { receipt_footer?: string | null }): FormState => ({
  theme_mode: settings.theme_mode,
  accent_color: settings.accent_color,
  ui_density: settings.ui_density,
  reduce_motion: settings.reduce_motion,
  print_paper: settings.print_paper,
  print_font_size: String(settings.print_font_size),
  print_header_note: settings.print_header_note ?? '',
  print_show_logo: settings.print_show_logo,
  print_show_tax: settings.print_show_tax,
  receipt_footer: settings.receipt_footer ?? '',
})

export function Appearance() {
  const { settings, updateSettings } = useSettings()
  const { profile } = useAuth()
  const saved = useMemo(() => appearanceFromSettings(settings), [settings])
  const [form, setForm] = useState<FormState>(() => toForm({ ...saved, receipt_footer: settings?.receipt_footer }))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setForm(toForm({ ...appearanceFromSettings(settings), receipt_footer: settings?.receipt_footer }))
  }, [settings])

  // Every change previews instantly; Save writes it to the business settings.
  useEffect(() => {
    applyAppearance({ ...form, print_font_size: Number(form.print_font_size) || 11, print_header_note: form.print_header_note || null })
  }, [form])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }))

  const dirty =
    form.theme_mode !== saved.theme_mode ||
    form.accent_color !== saved.accent_color ||
    form.ui_density !== saved.ui_density ||
    form.reduce_motion !== saved.reduce_motion ||
    form.print_paper !== saved.print_paper ||
    Number(form.print_font_size) !== saved.print_font_size ||
    (form.print_header_note || null) !== saved.print_header_note ||
    form.print_show_logo !== saved.print_show_logo ||
    form.print_show_tax !== saved.print_show_tax ||
    form.receipt_footer !== (settings?.receipt_footer ?? '')

  const onSave = async () => {
    setSaving(true)
    try {
      const fontSize = Math.min(16, Math.max(8, Number(form.print_font_size) || 11))
      const patch = {
        theme_mode: form.theme_mode,
        accent_color: form.accent_color,
        ui_density: form.ui_density,
        reduce_motion: form.reduce_motion,
        print_paper: form.print_paper,
        print_font_size: fontSize,
        print_header_note: form.print_header_note.trim() || null,
        print_show_logo: form.print_show_logo,
        print_show_tax: form.print_show_tax,
        receipt_footer: form.receipt_footer.trim() || null,
      }
      await updateSettings(patch)
      await logActivity('appearance.updated', 'app_settings', null, {
        theme: form.theme_mode,
        accent: form.accent_color,
        density: form.ui_density,
        paper: form.print_paper,
        by: profile?.email,
      })
      toast.success('Appearance saved')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save appearance')
    } finally {
      setSaving(false)
    }
  }

  const onReset = () => {
    setForm({
      ...appearanceDefaults,
      print_font_size: String(appearanceDefaults.print_font_size),
      print_header_note: '',
      receipt_footer: '',
    })
  }

  const business = settings?.business_name ?? 'Your business'
  const previewFont = Math.min(16, Math.max(8, Number(form.print_font_size) || 11))

  return (
    <div>
      <PageHeader
        title="Appearance"
        description="Theme, accent colour, interface density and the format used when receipts and invoices are printed."
        actions={
          <>
            <Button variant="outline" onClick={onReset} disabled={saving}>
              <RotateCcw className="h-4 w-4" /> Reset to defaults
            </Button>
            <Button onClick={onSave} disabled={saving || !dirty}>
              <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save appearance'}
            </Button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-brand-600" /> Theme
              </CardTitle>
              <CardDescription>Applies to the dashboard, menus, tables and forms on this device.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                {themeOptions.map((option) => {
                  const Icon = themeIcons[option.id]
                  const active = form.theme_mode === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => set('theme_mode', option.id)}
                      aria-pressed={active}
                      className={cn(
                        'relative rounded-xl border p-3 text-left transition',
                        active
                          ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50',
                      )}
                    >
                      {active ? <Check className="absolute right-2.5 top-2.5 h-3.5 w-3.5 text-brand-600" /> : null}
                      <Icon className={cn('h-5 w-5', active ? 'text-brand-600' : 'text-slate-500')} />
                      <span className="mt-2 block text-[13px] font-semibold text-slate-900">{option.label}</span>
                      <span className="mt-0.5 block text-[11.5px] leading-4 text-slate-500">{option.description}</span>
                    </button>
                  )
                })}
              </div>

              <div>
                <p className="text-[13px] font-semibold text-slate-700">Accent colour</p>
                <p className="mt-0.5 text-[12px] text-slate-500">Buttons, links, active menu items and charts.</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {accentOptions.map((option) => {
                    const active = form.accent_color === option.id
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => set('accent_color', option.id)}
                        aria-pressed={active}
                        className={cn(
                          'flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-medium transition',
                          active
                            ? 'border-slate-900 text-slate-900 shadow-sm'
                            : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900',
                        )}
                      >
                        <span
                          className="h-4 w-4 rounded-full ring-1 ring-black/10"
                          style={{ backgroundColor: option.swatch }}
                        />
                        {option.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                {densityOptions.map((option) => {
                  const active = form.ui_density === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => set('ui_density', option.id)}
                      aria-pressed={active}
                      className={cn(
                        'rounded-xl border p-3 text-left transition',
                        active
                          ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50',
                      )}
                    >
                      <span className="text-[13px] font-semibold text-slate-900">{option.label}</span>
                      <span className="mt-0.5 block text-[11.5px] leading-4 text-slate-500">{option.description}</span>
                    </button>
                  )
                })}
              </div>

              <Switch
                checked={form.reduce_motion}
                onChange={(value) => set('reduce_motion', value)}
                label="Reduce motion"
                description="Turns off slide and fade animations, useful on older tills."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Printer className="h-4 w-4 text-brand-600" /> Print format
              </CardTitle>
              <CardDescription>Used for sales receipts, due reminders and invoice slips.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                {paperOptions.map((option) => {
                  const active = form.print_paper === option.id
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => set('print_paper', option.id)}
                      aria-pressed={active}
                      className={cn(
                        'rounded-xl border p-3 text-left transition',
                        active
                          ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50',
                      )}
                    >
                      <span className="text-[13px] font-semibold text-slate-900">{option.label}</span>
                      <span className="mt-0.5 block text-[11.5px] leading-4 text-slate-500">{option.description}</span>
                    </button>
                  )
                })}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Receipt font size (px)"
                  type="number"
                  min={8}
                  max={16}
                  value={form.print_font_size}
                  onChange={(event) => set('print_font_size', event.target.value)}
                  hint="8 to 16. Default 11."
                />
                <Input
                  label="Header note"
                  value={form.print_header_note}
                  onChange={(event) => set('print_header_note', event.target.value)}
                  placeholder="VAT registered, hotline, branch"
                  hint="Printed under the business name."
                />
              </div>

              <Textarea
                label="Footer note"
                rows={2}
                value={form.receipt_footer}
                onChange={(event) => set('receipt_footer', event.target.value)}
                placeholder="Thank you for your purchase."
              />

              <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <Switch
                  checked={form.print_show_tax}
                  onChange={(value) => set('print_show_tax', value)}
                  label="Show tax line"
                  description="Prints the VAT amount when tax is enabled."
                />
                <Switch
                  checked={form.print_show_logo}
                  onChange={(value) => set('print_show_logo', value)}
                  label="Print business logo"
                  description="Uses the logo from Business Settings."
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit xl:sticky xl:top-24">
          <CardHeader>
            <CardTitle>Receipt preview</CardTitle>
            <CardDescription>Live preview with the selected paper and type size.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex justify-center overflow-x-auto rounded-xl bg-slate-100 p-4">
              <div
                className="border border-slate-300 px-3 py-4 shadow-sm"
                style={{
                  width: paperWidth[form.print_paper],
                  fontSize: `${previewFont}px`,
                  fontFamily: 'ui-monospace, monospace',
                  backgroundColor: '#ffffff',
                  color: '#111111',
                }}
              >
                {form.print_show_logo && settings?.logo_url ? (
                  <img src={settings.logo_url} alt="" className="mx-auto mb-2 h-8 object-contain" />
                ) : null}
                <p className="text-center text-[1.25em] font-bold leading-tight">{business}</p>
                {settings?.address ? <p className="text-center text-[0.85em]" style={{ color: '#555555' }}>{settings.address}</p> : null}
                {form.print_header_note ? (
                  <p className="text-center text-[0.85em]" style={{ color: '#555555' }}>{form.print_header_note}</p>
                ) : null}
                <p className="my-1.5 border-t border-dashed border-slate-300" />
                <div className="flex justify-between">
                  <span>INV-1042</span>
                  <span>19 Dec 2026</span>
                </div>
                <div className="flex justify-between">
                  <span>Main Branch</span>
                  <span>Cashier</span>
                </div>
                <p className="my-1.5 border-t border-dashed border-slate-300" />
                <div className="flex justify-between font-semibold">
                  <span>Rice 5kg x 1</span>
                  <span>620.00</span>
                </div>
                <div className="flex justify-between">
                  <span>Soap x 2</span>
                  <span>90.00</span>
                </div>
                <p className="my-1.5 border-t border-dashed border-slate-300" />
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>710.00</span>
                </div>
                {form.print_show_tax ? (
                  <div className="flex justify-between">
                    <span>VAT 5%</span>
                    <span>35.50</span>
                  </div>
                ) : null}
                <div className="flex justify-between font-bold">
                  <span>TOTAL</span>
                  <span>745.50</span>
                </div>
                <p className="my-1.5 border-t border-dashed border-slate-300" />
                <p className="text-center text-[0.85em]" style={{ color: '#555555' }}>
                  {form.receipt_footer || 'Thank you for your purchase.'}
                </p>
              </div>
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-slate-500">
              {form.print_paper === 'a4'
                ? 'A4 prints a full page invoice, one item per row.'
                : `Roll paper prints a narrow slip, ${paperWidth[form.print_paper]} of printable width.`}{' '}
              The actual page size is sent to the printer with the document.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
