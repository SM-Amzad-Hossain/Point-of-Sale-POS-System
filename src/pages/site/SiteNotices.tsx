import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Megaphone, Search } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import {
  SITE,
  categoryChip,
  categoryLabel,
  formatSiteDate,
  noticeCategories,
  paragraphs,
  useDocumentTitle,
  type PublicNotice,
} from '../../lib/site'

export function SiteNotices() {
  useDocumentTitle('Noticeboard')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')

  const { data: notices = [], isLoading } = useQuery({
    queryKey: ['site-notices'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('public_notices')
        .select('*')
        .order('is_pinned', { ascending: false })
        .order('display_at', { ascending: false })
      if (error) throw error
      return data as PublicNotice[]
    },
  })

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return notices.filter((notice) => {
      const matchesCategory = category === 'all' || notice.category === category
      const matchesTerm =
        !term ||
        notice.title.toLowerCase().includes(term) ||
        (notice.summary ?? '').toLowerCase().includes(term)
      return matchesCategory && matchesTerm
    })
  }, [notices, search, category])

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-4 pt-12 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">Noticeboard</p>
      <h1 className="mt-2 text-[30px] font-bold tracking-tight text-slate-900 sm:text-[36px]">News, offers and notices</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
        Everything the shop wants you to know, newest first. Pinned notices stay at the top.
      </p>

      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition ${
              category === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All
          </button>
          {noticeCategories.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setCategory(item.value)}
              className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition ${
                category === item.value ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="relative block sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search notices"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 shadow-sm outline-none transition focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
        </label>
      </div>

      <div className="mt-6 space-y-4">
        {isLoading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading notices…</p>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
            <Megaphone className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-slate-700">No notices match that search</p>
            <p className="mt-1 text-[13px] text-slate-500">Try a different word or clear the filters.</p>
          </div>
        ) : (
          filtered.map((notice) => (
            <Link
              key={notice.id}
              to={SITE.notice(notice.slug)}
              className="group flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-lg sm:flex-row sm:items-center sm:p-5"
            >
              {notice.cover_url ? (
                <img src={notice.cover_url} alt="" className="h-40 w-full rounded-xl object-cover sm:h-24 sm:w-36" loading="lazy" />
              ) : (
                <div className="flex h-40 w-full items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-brand-100 sm:h-24 sm:w-36">
                  <Megaphone className="h-6 w-6 text-brand-500" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${categoryChip(notice.category)}`}>
                    {categoryLabel(notice.category)}
                  </span>
                  {notice.is_pinned ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
                      Pinned
                    </span>
                  ) : null}
                  <span className="text-[12px] text-slate-500">{formatSiteDate(notice.display_at)}</span>
                </div>
                <h2 className="mt-1.5 text-[16px] font-semibold text-slate-900 group-hover:text-brand-700">{notice.title}</h2>
                <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-slate-600">
                  {notice.summary ?? paragraphs(notice.body)[0] ?? ''}
                </p>
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  )
}

export function SiteNoticeDetail() {
  const { slug = '' } = useParams()
  const { data: notice, isLoading } = useQuery({
    queryKey: ['site-notice', slug],
    queryFn: async () => {
      const { data, error } = await supabase.from('public_notices').select('*').eq('slug', slug).maybeSingle()
      if (error) throw error
      return data as PublicNotice | null
    },
    enabled: Boolean(slug),
  })

  useDocumentTitle(notice?.title ?? 'Notice')

  if (isLoading) return <p className="py-20 text-center text-sm text-slate-500">Loading…</p>

  if (!notice) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h1 className="text-[22px] font-bold text-slate-900">We could not find that notice</h1>
        <p className="mt-2 text-sm text-slate-600">It may have expired or been taken down.</p>
        <Link
          to={SITE.notices}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <ArrowLeft className="h-4 w-4" /> Back to the noticeboard
        </Link>
      </div>
    )
  }

  return (
    <article className="mx-auto w-full max-w-3xl px-4 pb-4 pt-10 sm:px-6">
      <Link to={SITE.notices} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-3.5 w-3.5" /> Noticeboard
      </Link>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${categoryChip(notice.category)}`}>
          {categoryLabel(notice.category)}
        </span>
        <span className="text-[12px] text-slate-500">{formatSiteDate(notice.display_at)}</span>
        {notice.expires_at ? (
          <span className="text-[12px] text-slate-400">· runs until {formatSiteDate(notice.expires_at)}</span>
        ) : null}
      </div>

      <h1 className="mt-3 text-[30px] font-bold leading-tight tracking-tight text-slate-900 sm:text-[38px]">{notice.title}</h1>
      {notice.summary ? <p className="mt-3 text-[16px] leading-relaxed text-slate-600">{notice.summary}</p> : null}

      {notice.cover_url ? (
        <img src={notice.cover_url} alt="" className="mt-7 w-full rounded-2xl object-cover shadow-card" />
      ) : null}

      <div className="mt-7 space-y-4 text-[15px] leading-relaxed text-slate-700">
        {paragraphs(notice.body).map((block, index) => (
          <p key={index}>{block}</p>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-5">
        <p className="text-[13px] font-semibold text-slate-800">Questions about this notice?</p>
        <p className="mt-1 text-[13px] text-slate-600">
          Send us a message and we will answer the same day.{' '}
          <Link to={SITE.contact} className="font-semibold text-brand-700 hover:text-brand-800">
            Contact the shop
          </Link>
        </p>
      </div>
    </article>
  )
}
