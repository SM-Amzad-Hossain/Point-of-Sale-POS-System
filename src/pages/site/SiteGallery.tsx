import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Images } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { SITE, useDocumentTitle, type PublicAlbum, type PublicPhoto } from '../../lib/site'

export function SiteGallery() {
  useDocumentTitle('Gallery')

  const { data: albums = [], isLoading } = useQuery({
    queryKey: ['site-albums'],
    queryFn: async () => {
      const { data, error } = await supabase.from('public_gallery_albums').select('*').order('sort_order')
      if (error) throw error
      return data as PublicAlbum[]
    },
  })

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-4 pt-12 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">Gallery</p>
      <h1 className="mt-2 text-[30px] font-bold tracking-tight text-slate-900 sm:text-[36px]">Moments from the shop</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
        Deliveries, market days and the team at work. Tap an album to see every photo.
      </p>

      {isLoading ? <p className="py-16 text-center text-sm text-slate-500">Loading photos…</p> : null}

      {!isLoading && albums.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
          <Images className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-700">No albums yet</p>
        </div>
      ) : null}

      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {albums.map((album) => (
          <Link
            key={album.id}
            to={SITE.album(album.slug)}
            className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            {album.cover_url ? (
              <img
                src={album.cover_url}
                alt={album.title}
                className="h-52 w-full object-cover transition duration-500 group-hover:scale-105"
                loading="lazy"
              />
            ) : (
              <div className="flex h-52 w-full items-center justify-center bg-gradient-to-br from-brand-50 to-brand-100">
                <Images className="h-8 w-8 text-brand-400" />
              </div>
            )}
            <div className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[16px] font-semibold text-slate-900 group-hover:text-brand-700">{album.title}</h2>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  {album.photo_count} photo{album.photo_count === 1 ? '' : 's'}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-slate-600">{album.description ?? ''}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}

export function SiteAlbum() {
  const { slug = '' } = useParams()

  const { data: album, isLoading } = useQuery({
    queryKey: ['site-album', slug],
    queryFn: async () => {
      const { data, error } = await supabase.from('public_gallery_albums').select('*').eq('slug', slug).maybeSingle()
      if (error) throw error
      return data as PublicAlbum | null
    },
    enabled: Boolean(slug),
  })

  const { data: photos = [] } = useQuery({
    queryKey: ['site-album-photos', album?.id],
    enabled: Boolean(album?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('public_gallery_photos')
        .select('*')
        .eq('album_id', album!.id)
        .order('sort_order')
      if (error) throw error
      return data as PublicPhoto[]
    },
  })

  useDocumentTitle(album?.title ?? 'Gallery')

  if (isLoading) return <p className="py-20 text-center text-sm text-slate-500">Loading…</p>

  if (!album) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h1 className="text-[22px] font-bold text-slate-900">That album is not available</h1>
        <Link
          to={SITE.gallery}
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <ArrowLeft className="h-4 w-4" /> Back to the gallery
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-4 pt-10 sm:px-6">
      <Link to={SITE.gallery} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-3.5 w-3.5" /> Gallery
      </Link>
      <h1 className="mt-5 text-[28px] font-bold tracking-tight text-slate-900 sm:text-[34px]">{album.title}</h1>
      {album.description ? <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">{album.description}</p> : null}

      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((photo) => (
          <figure key={photo.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
            <img src={photo.image_url} alt={photo.caption ?? album.title} className="h-56 w-full object-cover" loading="lazy" />
            {photo.caption ? (
              <figcaption className="px-4 py-3 text-[13px] text-slate-600">{photo.caption}</figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      {photos.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
          Photos for this album are coming soon.
        </p>
      ) : null}
    </div>
  )
}
