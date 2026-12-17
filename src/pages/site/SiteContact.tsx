import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Loader2, Mail, MapPin, Phone, Send } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { SITE, sitePhoneHref, useDocumentTitle, useSiteProfile } from '../../lib/site'

const subjects = [
  'General question',
  'Product availability',
  'Delivery or bulk order',
  'Feedback about a visit',
  'Careers',
]

export function SiteContact() {
  useDocumentTitle('Contact')
  const { data: profile } = useSiteProfile()

  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: subjects[0], message: '' })
  const [honeypot, setHoneypot] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }))

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    if (honeypot) return
    if (!form.name.trim()) return setError('Please tell us your name.')
    if (!form.message.trim()) return setError('Please write your message.')
    if (!form.email.trim() && !form.phone.trim()) return setError('Add an email or phone number so we can reply.')

    setSending(true)
    const { error: rpcError } = await supabase.rpc('submit_contact_message', {
      p_name: form.name.trim(),
      p_email: form.email.trim() || null,
      p_phone: form.phone.trim() || null,
      p_subject: form.subject,
      p_message: form.message.trim(),
    })
    setSending(false)

    if (rpcError) {
      setError(rpcError.message || 'We could not send that. Please try again.')
      return
    }
    setSent(true)
    setForm({ name: '', email: '', phone: '', subject: subjects[0], message: '' })
  }

  const phoneHref = sitePhoneHref(profile?.phone)

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-4 pt-12 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">Contact</p>
      <h1 className="mt-2 text-[30px] font-bold tracking-tight text-slate-900 sm:text-[36px]">Talk to the shop</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
        Ask about stock, prices, delivery or a bulk order. Messages land in the shop inbox and are answered within a
        working day.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-7">
          {sent ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-brand-600" />
              <h2 className="mt-4 text-[20px] font-bold text-slate-900">Message sent</h2>
              <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-slate-600">
                Thank you. The shop has your message and will reply to the email or phone number you left.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSent(false)}
                  className="inline-flex h-10 items-center rounded-xl bg-white px-4 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-50"
                >
                  Send another message
                </button>
                <Link
                  to={SITE.home}
                  className="inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Back to the shop
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[13px] font-semibold text-slate-700">Your name *</span>
                  <input
                    value={form.name}
                    onChange={update('name')}
                    required
                    maxLength={120}
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    placeholder="Full name"
                  />
                </label>
                <label className="block">
                  <span className="text-[13px] font-semibold text-slate-700">Email</span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={update('email')}
                    maxLength={160}
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    placeholder="you@example.com"
                  />
                </label>
                <label className="block">
                  <span className="text-[13px] font-semibold text-slate-700">Phone</span>
                  <input
                    value={form.phone}
                    onChange={update('phone')}
                    maxLength={40}
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    placeholder="01XXXXXXXXX"
                  />
                </label>
                <label className="block">
                  <span className="text-[13px] font-semibold text-slate-700">Subject</span>
                  <select
                    value={form.subject}
                    onChange={update('subject')}
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  >
                    {subjects.map((subject) => (
                      <option key={subject} value={subject}>
                        {subject}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="text-[13px] font-semibold text-slate-700">Message *</span>
                <textarea
                  value={form.message}
                  onChange={update('message')}
                  required
                  rows={6}
                  maxLength={4000}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  placeholder="How can we help?"
                />
              </label>

              <input
                type="text"
                value={honeypot}
                onChange={(event) => setHoneypot(event.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
              />

              {error ? (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700 ring-1 ring-rose-100">{error}</p>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12px] text-slate-500">We only use your details to answer this message.</p>
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-60"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {sending ? 'Sending…' : 'Send message'}
                </button>
              </div>
            </form>
          )}
        </div>

        <aside className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <p className="text-[15px] font-semibold text-slate-900">{profile?.business_name ?? 'Nexus Retail'}</p>
            <div className="mt-3 space-y-3 text-[13px] text-slate-600">
              {profile?.address ? (
                <p className="flex gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  <span className="whitespace-pre-line">{profile.address}</span>
                </p>
              ) : null}
              {profile?.phone ? (
                <a href={phoneHref} className="flex items-center gap-2 hover:text-brand-700">
                  <Phone className="h-4 w-4 text-brand-600" /> {profile.phone}
                </a>
              ) : null}
              {profile?.email ? (
                <a href={`mailto:${profile.email}`} className="flex items-center gap-2 break-all hover:text-brand-700">
                  <Mail className="h-4 w-4 shrink-0 text-brand-600" /> {profile.email}
                </a>
              ) : null}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-[13px] font-semibold text-slate-800">In a hurry?</p>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-600">
              Call the counter and we will check the shelf for you while you are on the line.
            </p>
            {phoneHref ? (
              <a
                href={phoneHref}
                className="mt-3 inline-flex h-9 items-center gap-2 rounded-xl bg-white px-3.5 text-[13px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 hover:bg-slate-100"
              >
                <Phone className="h-3.5 w-3.5" /> Call now
              </a>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  )
}
