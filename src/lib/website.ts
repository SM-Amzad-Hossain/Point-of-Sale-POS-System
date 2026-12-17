import { supabase } from './supabase'

export interface SiteNoticeRow {
  id: string
  slug: string
  title: string
  summary: string | null
  body: string | null
  category: string
  cover_url: string | null
  is_pinned: boolean
  is_published: boolean
  published_at: string | null
  expires_at: string | null
  created_at: string
}

export interface SiteEventRow {
  id: string
  slug: string
  title: string
  summary: string | null
  body: string | null
  venue: string | null
  cover_url: string | null
  starts_at: string
  ends_at: string | null
  is_published: boolean
  created_at: string
}

export interface SiteAlbumRow {
  id: string
  slug: string
  title: string
  description: string | null
  cover_url: string | null
  sort_order: number
  is_published: boolean
  created_at: string
}

export interface SitePhotoRow {
  id: string
  album_id: string
  image_url: string
  caption: string | null
  sort_order: number
  is_published: boolean
}

export interface SiteTeamRow {
  id: string
  profile_id: string | null
  display_name: string
  role_title: string | null
  bio: string | null
  photo_url: string | null
  sort_order: number
  is_published: boolean
}

export interface ContactMessageRow {
  id: string
  name: string
  email: string | null
  phone: string | null
  subject: string | null
  message: string
  status: 'new' | 'read' | 'replied' | 'archived'
  handled_by: string | null
  handled_at: string | null
  created_at: string
}

export interface NotificationTemplateRow {
  key: string
  channel: 'email' | 'sms' | 'either'
  subject: string | null
  body: string
  description: string | null
  is_active: boolean
  updated_at: string
}

export interface NotificationRow {
  id: string
  channel: 'email' | 'sms'
  recipient: string
  recipient_name: string | null
  subject: string | null
  body: string
  template_key: string | null
  entity_type: string | null
  entity_id: string | null
  status: 'queued' | 'sent' | 'failed'
  error: string | null
  sent_at: string | null
  created_at: string
}

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024

/** Upload a website image to the public `media` bucket and return its public URL. */
export async function uploadSiteImage(file: File, prefix: string) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file')
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Images must be smaller than 2 MB')

  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`
  const { error } = await supabase.storage.from('media').upload(path, file, { upsert: true, cacheControl: '3600' })
  if (error) throw new Error(error.message)
  const { data } = supabase.storage.from('media').getPublicUrl(path)
  return data.publicUrl
}

export function toLocalInput(value: string | null | undefined) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function fromLocalInput(value: string) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

export function messageStatusTone(status: ContactMessageRow['status']) {
  switch (status) {
    case 'new':
      return 'brand' as const
    case 'read':
      return 'sky' as const
    case 'replied':
      return 'slate' as const
    default:
      return 'outline' as const
  }
}

export const messageStatuses: { value: ContactMessageRow['status']; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'read', label: 'Read' },
  { value: 'replied', label: 'Replied' },
  { value: 'archived', label: 'Archived' },
]
