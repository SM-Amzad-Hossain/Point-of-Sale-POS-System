import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, Instagram, MapPin, Megaphone, Phone, Users } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  SITE,
  categoryChip,
  categoryLabel,
  dayMonth,
  formatSiteDate,
  paragraphs,
  useDocumentTitle,
  useSiteProfile,
  type PublicEvent,
  type PublicMember,
  type PublicNotice,
  type PublicPhoto,
} from '../../lib/site'

function SectionHeading({ eyebrow, title, to, linkLabel }: { eyebrow: string; title: string; to: string; linkLabel: string }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">{eyebrow}</p>
        <h2 className="mt-1 text-[22px] font-bold tracking-tight text-slate-900 sm:text-[26px]">{title}</h2>
      </div>
      <Link to={to} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:text-brand-800">
        {linkLabel} <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  )
}

export function SiteHome() {
  useDocumentTitle('Home')
  const { data: profile } = useSiteProfile()

  const { data: notices = [] } = useQuery({
    queryKey: ['site-home-notices'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('public_notices')
        .select('*')
        .order('is_pinned', { ascending: false })
        .order('display_at', { ascending: false })
        .limit(3)
      if (error) throw error
      return data as PublicNotice[]
    },
  })

  const { data: events = [] } = useQuery({
    queryKey: ['site-home-events'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('public_events')
        .select('*')
        .gte('starts_at', new Date().toISOString())
        .order('starts_at')
        .limit(2)
      if (error) throw error
      return data as PublicEvent[]
    },
  })

  const { data: photos = [] } = useQuery({
    queryKey: ['site-home-photos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('public_gallery_photos')
        .select('*')
        .order('sort_order')
        .limit(4)
      if (error) throw error
      return data as PublicPhoto[]
    },
  })

  const { data: team = [] } = useQuery({
    queryKey: ['site-home-team'],
    queryFn: async () => {
      const { data, error } = await supabase.from('public_team').select('*').order('sort_order').limit(3)
      if (error) throw error
      return data as PublicMember[]
    },
  })

  const nextEvent = events[0]
  const banner = nextEvent
    ? {
        label: 'Next event',
        title: nextEvent.title,
        meta: `${formatSiteDate(nextEvent.starts_at, true)}${nextEvent.venue ? ` · ${nextEvent.venue}` : ''}`,
        to: SITE.event(nextEvent.slug),
      }
    : notices[0]
      ? {
          label: 'Latest notice',
          title: notices[0].title,
          meta: formatSiteDate(notices[0].display_at),
          to: SITE.notice(notices[0].slug),
        }
      : null

  return (
    <>
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-brand-50/70 via-white to-white">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-brand-700 ring-1 ring-brand-200">
              <Megaphone className="h-3.5 w-3.5" /> Open to the neighbourhood
            </span>
            <h1 className="mt-5 text-[32px] font-bold leading-[1.1] tracking-tight text-slate-900 sm:text-[46px]">
              {profile?.business_name ?? 'Nexus Retail'}
              <span className="block text-brand-700">your everyday pantry, sorted.</span>
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-slate-600">
              Rice, oil, spices, cleaning supplies and the small things you run out of at the worst time. Fair prices,
              real people behind the counter, and a noticeboard so you never miss an offer or an event.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to={SITE.notices}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
              >
                Read the noticeboard <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to={SITE.contact}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50"
              >
                Ask us something
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-[13px] text-slate-600">
              {profile?.address ? (
                <span className="inline-flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-brand-600" /> {profile.address.split('\n')[0]}
                </span>
              ) : null}
              {profile?.phone ? (
                <a href={`tel:${profile.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-2 hover:text-brand-700">
                  <Phone className="h-4 w-4 text-brand-600" /> {profile.phone}
                </a>
              ) : null}
            </div>
          </div>

          {banner ? (
            <Link
              to={banner.to}
              className="group relative block overflow-hidden rounded-3xl bg-ink-900 p-7 text-white shadow-pop transition hover:-translate-y-0.5"
            >
              {nextEvent?.cover_url ? (
                <img
                  src={nextEvent.cover_url}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-40 transition duration-500 group-hover:scale-105"
                />
              ) : null}
              <div className="relative">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-200">{banner.label}</p>
                <p className="mt-3 text-[22px] font-bold leading-snug">{banner.title}</p>
                <p className="mt-2 text-[13px] text-white/80">{banner.meta}</p>
                <span className="mt-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-white">
                  See details <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ) : (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Notices and events will appear here as soon as the shop publishes them.
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <section className="pt-14">
          <SectionHeading eyebrow="Noticeboard" title="What's happening in store" to={SITE.notices} linkLabel="All notices" />
          {notices.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
              No notices yet. Check back soon.
            </p>
          ) : (
            <div className="grid gap-5 md:grid-cols-3">
              {notices.map((notice) => (
                <Link
                  key={notice.id}
                  to={SITE.notice(notice.slug)}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lg"
                >
                  {notice.cover_url ? (
                    <img src={notice.cover_url} alt="" className="h-40 w-full object-cover" loading="lazy" />
                  ) : (
                    <div className="flex h-40 w-full items-center justify-center bg-gradient-to-br from-brand-50 to-brand-100">
                      <Megaphone className="h-8 w-8 text-brand-400" />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${categoryChip(notice.category)}`}>
                        {categoryLabel(notice.category)}
                      </span>
                      {notice.is_pinned ? <span className="text-[11px] font-semibold text-amber-600">Pinned</span> : null}
                    </div>
                    <h3 className="mt-2 text-[15px] font-semibold text-slate-900 group-hover:text-brand-700">{notice.title}</h3>
                    <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-slate-600">
                      {notice.summary ?? paragraphs(notice.body)[0] ?? ''}
                    </p>
                    <p className="mt-auto pt-3 text-[12px] text-slate-500">{formatSiteDate(notice.display_at)}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="pt-16">
          <SectionHeading eyebrow="Events" title="Come and say hello" to={SITE.events} linkLabel="All events" />
          {events.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
              Nothing on the calendar just now.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {events.map((event) => {
                const { day, month } = dayMonth(event.starts_at)
                return (
                  <Link
                    key={event.id}
                    to={SITE.event(event.slug)}
                    className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-lg"
                  >
                    <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                      <span className="text-[20px] font-bold leading-none">{day}</span>
                      <span className="mt-1 text-[10px] font-semibold tracking-wider">{month}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-slate-900">{event.title}</p>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-slate-600">{event.summary ?? ''}</p>
                      <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-slate-500">
                        <CalendarDays className="h-3.5 w-3.5" /> {formatSiteDate(event.starts_at, true)}
                        {event.venue ? ` · ${event.venue}` : ''}
                      </p>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </section>

        {photos.length > 0 ? (
          <section className="pt-16">
            <SectionHeading eyebrow="Gallery" title="A look inside" to={SITE.gallery} linkLabel="Full gallery" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {photos.map((photo) => (
                <Link key={photo.id} to={SITE.gallery} className="group relative overflow-hidden rounded-2xl">
                  <img
                    src={photo.image_url}
                    alt={photo.caption ?? 'Shop photo'}
                    className="h-40 w-full object-cover transition duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {team.length > 0 ? (
          <section className="pt-16">
            <SectionHeading eyebrow="Our team" title="The people behind the counter" to={SITE.team} linkLabel="Meet everyone" />
            <div className="grid gap-4 sm:grid-cols-3">
              {team.map((member) => (
                <div key={member.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
                  <div className="flex items-center gap-3">
                    {member.photo_url ? (
                      <img src={member.photo_url} alt={member.display_name} className="h-12 w-12 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
                        {member.display_name.slice(0, 1)}
                      </span>
                    )}
                    <div>
                      <p className="text-[14px] font-semibold text-slate-900">{member.display_name}</p>
                      <p className="text-[12px] text-slate-500">{member.role_title ?? 'Team member'}</p>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-3 text-[13px] leading-relaxed text-slate-600">{member.bio ?? ''}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section className="mt-16 overflow-hidden rounded-3xl bg-brand-700 px-6 py-10 text-white sm:px-10">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-brand-200">
                <Users className="h-4 w-4" /> Talk to a human
              </p>
              <h2 className="mt-2 text-[24px] font-bold tracking-tight sm:text-[28px]">Questions about stock, prices or delivery?</h2>
              <p className="mt-2 max-w-xl text-[14px] text-white/80">
                Send us a note and someone from the shop will get back to you, usually the same day.
              </p>
            </div>
            <Link
              to={SITE.contact}
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-brand-800 transition hover:bg-brand-50"
            >
              Contact the shop <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-slate-400">
          <Instagram className="h-4 w-4" /> Follow the shop board for weekly arrivals and offers.
        </div>
      </div>
    </>
  )
}
