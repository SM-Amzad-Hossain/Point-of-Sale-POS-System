import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'

/** Row shapes for the public website. These views are readable without signing in. */
export interface SiteProfile {
  business_name: string | null
  legal_name: string | null
  logo_url: string | null
  currency_code: string | null
  currency_symbol: string | null
  address: string | null
  phone: string | null
  email: string | null
  website: string | null
  vat_enabled: boolean | null
}

export interface PublicNotice {
  id: string
  slug: string
  title: string
  summary: string | null
  body: string | null
  category: string
  cover_url: string | null
  is_pinned: boolean
  display_at: string
  expires_at: string | null
}

export interface PublicEvent {
  id: string
  slug: string
  title: string
  summary: string | null
  body: string | null
  venue: string | null
  cover_url: string | null
  starts_at: string
  ends_at: string | null
}

export interface PublicAlbum {
  id: string
  slug: string
  title: string
  description: string | null
  cover_url: string | null
  sort_order: number
  photo_count: number
}

export interface PublicPhoto {
  id: string
  album_id: string
  image_url: string
  caption: string | null
  sort_order: number
}

export interface PublicMember {
  id: string
  display_name: string
  role_title: string | null
  bio: string | null
  photo_url: string | null
  sort_order: number
}

export interface PublicProduct {
  id: string
  sku: string
  name: string
  description: string | null
  selling_price: number
  image_url: string | null
  category_name: string | null
}

export const SITE = {
  home: '/site',
  notices: '/site/notices',
  notice: (slug: string) => `/site/notices/${slug}`,
  events: '/site/events',
  event: (slug: string) => `/site/events/${slug}`,
  gallery: '/site/gallery',
  album: (slug: string) => `/site/gallery/${slug}`,
  team: '/site/team',
  contact: '/site/contact',
}

export const noticeCategories = [
  { value: 'general', label: 'General', chip: 'bg-slate-100 text-slate-600' },
  { value: 'offer', label: 'Offer', chip: 'bg-amber-100 text-amber-700' },
  { value: 'alert', label: 'Notice', chip: 'bg-rose-100 text-rose-700' },
  { value: 'news', label: 'News', chip: 'bg-brand-100 text-brand-700' },
] as const

export function categoryLabel(value: string) {
  return noticeCategories.find((item) => item.value === value)?.label ?? 'General'
}

export function categoryChip(value: string) {
  return noticeCategories.find((item) => item.value === value)?.chip ?? 'bg-slate-100 text-slate-600'
}

export function paragraphs(text: string | null | undefined) {
  return (text ?? '')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

export function formatSiteDate(value: string | Date | null | undefined, withTime = false) {
  if (!value) return ''
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  })
}

export function formatPlainDate(value: string | null | undefined) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function dayMonth(value: string | null | undefined) {
  if (!value) return { day: '', month: '' }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { day: '', month: '' }
  return {
    day: date.toLocaleDateString('en-GB', { day: '2-digit' }),
    month: date.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase(),
  }
}

export function useDocumentTitle(title?: string) {
  useEffect(() => {
    const base = 'Nexus Retail'
    document.title = title ? `${title} · ${base}` : base
    return () => {
      document.title = base
    }
  }, [title])
}

export function useSiteProfile() {
  return useQuery({
    queryKey: ['site-profile'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('public_site_profile').select('*').maybeSingle()
      if (error) throw error
      return (data ?? null) as SiteProfile | null
    },
  })
}

export function sitePhoneHref(phone: string | null | undefined) {
  const digits = (phone ?? '').replace(/[^\d+]/g, '')
  return digits ? `tel:${digits}` : undefined
}
