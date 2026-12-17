import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Clock, MapPin } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  SITE,
  dayMonth,
  formatSiteDate,
  paragraphs,
  useDocumentTitle,
  type PublicEvent,
} from '../../lib/site'

function timeRange(startsAt: string, endsAt: string | null) {
  const start = new Date(startsAt)
  const time = start.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })
  if (!endsAt) return time
  const end = new Date(endsAt)
  if (Number.isNaN(end.getTime())) return time
  return `${time} – ${end.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' })}`
}

export function SiteEvents() {
  useDocumentTitle('Events')

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['site-events'],
    queryFn: async () => {
      const { data, error } = await supabase.from('public_events').select('*').order('starts_at')
      if (error) throw error
      return data as PublicEvent[]
    },
  })

  const now = Date.now()
  const upcoming = events.filter((event) => new Date(event.starts_at).getTime() >= now - 12 * 3600_000)
  const past = events.filter((event) => new Date(event.starts_at).getTime() < now - 12 * 3600_000).reverse()

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-4 pt-12 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">Events</p>
      <h1 className="mt-2 text-[30px] font-bold tracking-tight text-slate-900 sm:text-[36px]">Things to look forward to</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
        Market days, workshops and in-store celebrations. Everyone is welcome unless a notice says otherwise.
      </p>

      {isLoading ? <p className="py-16 text-center text-sm text-slate-500">Loading events…</p> : null}

      {!isLoading && upcoming.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
          <CalendarDays className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-700">Nothing on the calendar just now</p>
          <p className="mt-1 text-[13px] text-slate-500">New events are posted on the noticeboard first.</p>
        </div>
      ) : null}

      <div className="mt-8 space-y-4">
        {upcoming.map((event) => {
          const { day, month } = dayMonth(event.starts_at)
          return (
            <Link
              key={event.id}
              to={SITE.event(event.slug)}
              className="group flex flex-col gap-5 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-lg sm:flex-row sm:p-5"
            >
              {event.cover_url ? (
                <img src={event.cover_url} alt="" className="h-40 w-full rounded-xl object-cover sm:h-28 sm:w-44" loading="lazy" />
              ) : (
                <div className="flex h-40 w-full items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-brand-100 sm:h-28 sm:w-44">
                  <span className="text-center">
                    <span className="block text-[26px] font-bold leading-none text-brand-700">{day}</span>
                    <span className="mt-1 block text-[11px] font-semibold tracking-wider text-brand-600">{month}</span>
                  </span>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="text-[17px] font-semibold text-slate-900 group-hover:text-brand-700">{event.title}</h2>
                <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-slate-600">{event.summary ?? ''}</p>
                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5" /> {formatSiteDate(event.starts_at)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" /> {timeRange(event.starts_at, event.ends_at)}
                  </span>
                  {event.venue ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" /> {event.venue}
                    </span>
                  ) : null}
                </div>
              </div>
            </Link>
          )
        })}
      </div>

      {past.length > 0 ? (
        <section className="mt-14">
          <h2 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-slate-500">Past events</h2>
          <div className="mt-4 space-y-2">
            {past.map((event) => (
              <Link
                key={event.id}
                to={SITE.event(event.slug)}
                className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[13px] transition hover:bg-slate-50"
              >
                <span className="font-medium text-slate-700">{event.title}</span>
                <span className="shrink-0 text-slate-500">{formatSiteDate(event.starts_at)}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

export function SiteEventDetail() {
  const { slug = '' } = useParams()
  const { data: event, isLoading } = useQuery({
    queryKey: ['site-event', slug],
    queryFn: async () => {
      const { data, error } = await supabase.from('public_events').select('*').eq('slug', slug).maybeSingle()
      if (error) throw error
      return data as PublicEvent | null
    },
    enabled: Boolean(slug),
  })

  useDocumentTitle(event?.title ?? 'Event')

  if (isLoading) return <p className="py-20 text-center text-sm text-slate-500">Loading…</p>

  if (!event) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h1 className="text-[22px] font-bold text-slate-900">That event is no longer listed</h1>
        <Link
          to={SITE.events}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <ArrowLeft className="h-4 w-4" /> All events
        </Link>
      </div>
    )
  }

  return (
    <article className="mx-auto w-full max-w-3xl px-4 pb-4 pt-10 sm:px-6">
      <Link to={SITE.events} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-3.5 w-3.5" /> Events
      </Link>

      <h1 className="mt-5 text-[30px] font-bold leading-tight tracking-tight text-slate-900 sm:text-[38px]">{event.title}</h1>
      {event.summary ? <p className="mt-3 text-[16px] leading-relaxed text-slate-600">{event.summary}</p> : null}

      <div className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Date</p>
          <p className="mt-1 text-[14px] font-medium text-slate-800">{formatSiteDate(event.starts_at)}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Time</p>
          <p className="mt-1 text-[14px] font-medium text-slate-800">{timeRange(event.starts_at, event.ends_at)}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">Where</p>
          <p className="mt-1 text-[14px] font-medium text-slate-800">{event.venue ?? 'In store'}</p>
        </div>
      </div>

      {event.cover_url ? (
        <img src={event.cover_url} alt="" className="mt-7 w-full rounded-2xl object-cover shadow-card" />
      ) : null}

      <div className="mt-7 space-y-4 text-[15px] leading-relaxed text-slate-700">
        {paragraphs(event.body).map((block, index) => (
          <p key={index}>{block}</p>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <p className="text-[13px] font-semibold text-slate-800">Want to join or need details?</p>
        <p className="mt-1 text-[13px] text-slate-600">
          Give the shop a call or send a message and we will add you to the list.{' '}
          <Link to={SITE.contact} className="font-semibold text-brand-700 hover:text-brand-800">
            Contact us
          </Link>
        </p>
      </div>
    </article>
  )
}
