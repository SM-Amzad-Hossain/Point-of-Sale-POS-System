import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Images, Loader2, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Switch } from '../../components/ui/Switch'
import { Textarea } from '../../components/ui/Textarea'
import { ImageField } from '../../components/website/ImageField'
import { logActivity, supabase } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { uploadSiteImage, type SiteAlbumRow, type SitePhotoRow } from '../../lib/website'

type Draft = {
  id?: string
  title: string
  description: string
  cover_url: string | null
  sort_order: number
  is_published: boolean
}

const emptyDraft = (): Draft => ({
  title: '',
  description: '',
  cover_url: null,
  sort_order: 0,
  is_published: true,
})

export function GalleryTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SiteAlbumRow | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [newPhotoUrl, setNewPhotoUrl] = useState('')
  const [newCaption, setNewCaption] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const { data: albums = [], isLoading } = useQuery({
    queryKey: ['website-albums'],
    queryFn: async () => {
      const { data, error } = await supabase.from('gallery_albums').select('*').order('sort_order')
      if (error) throw new Error(error.message)
      return (data ?? []) as SiteAlbumRow[]
    },
  })

  const { data: photos = [] } = useQuery({
    queryKey: ['website-photos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('gallery_photos').select('*').order('sort_order')
      if (error) throw new Error(error.message)
      return (data ?? []) as SitePhotoRow[]
    },
  })

  const selected = albums.find((album) => album.id === selectedId) ?? albums[0] ?? null
  const albumPhotos = photos.filter((photo) => photo.album_id === selected?.id)

  function refreshPhotos() {
    void queryClient.invalidateQueries({ queryKey: ['website-photos'] })
    void queryClient.invalidateQueries({ queryKey: ['site-albums'] })
    void queryClient.invalidateQueries({ queryKey: ['site-home-photos'] })
  }

  function refreshAlbums() {
    void queryClient.invalidateQueries({ queryKey: ['website-albums'] })
    void queryClient.invalidateQueries({ queryKey: ['site-albums'] })
    void queryClient.invalidateQueries({ queryKey: ['site-home-photos'] })
  }

  const saveAlbum = useMutation({
    mutationFn: async (payload: Draft) => {
      const row = {
        title: payload.title.trim(),
        description: payload.description.trim() || null,
        cover_url: payload.cover_url,
        sort_order: Number(payload.sort_order) || 0,
        is_published: payload.is_published,
      }
      if (payload.id) {
        const { error } = await supabase.from('gallery_albums').update(row).eq('id', payload.id)
        if (error) throw new Error(error.message)
        await logActivity('website.album_updated', 'gallery_album', payload.id, { title: row.title })
        return payload.id
      }
      const { data, error } = await supabase.from('gallery_albums').insert(row).select('id').single()
      if (error) throw new Error(error.message)
      await logActivity('website.album_created', 'gallery_album', data.id, { title: row.title })
      return data.id as string
    },
    onSuccess: (id) => {
      toast.success('Album saved')
      setSelectedId(id)
      setDraft(null)
      refreshAlbums()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const removeAlbum = useMutation({
    mutationFn: async (row: SiteAlbumRow) => {
      const { error } = await supabase.from('gallery_albums').delete().eq('id', row.id)
      if (error) throw new Error(error.message)
      await logActivity('website.album_deleted', 'gallery_album', row.id, { title: row.title })
    },
    onSuccess: () => {
      toast.success('Album deleted')
      setDeleteTarget(null)
      setSelectedId(null)
      refreshAlbums()
      refreshPhotos()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const addPhoto = useMutation({
    mutationFn: async ({ url, caption }: { url: string; caption: string }) => {
      if (!selected) throw new Error('Pick an album first')
      const { error } = await supabase.from('gallery_photos').insert({
        album_id: selected.id,
        image_url: url,
        caption: caption.trim() || null,
        sort_order: albumPhotos.length + 1,
      })
      if (error) throw new Error(error.message)
      await logActivity('website.photo_added', 'gallery_photo', selected.id, {})
    },
    onSuccess: () => {
      toast.success('Photo added')
      setNewPhotoUrl('')
      setNewCaption('')
      refreshPhotos()
      refreshAlbums()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const removePhoto = useMutation({
    mutationFn: async (photo: SitePhotoRow) => {
      const { error } = await supabase.from('gallery_photos').delete().eq('id', photo.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => {
      toast.success('Photo removed')
      refreshPhotos()
      refreshAlbums()
    },
    onError: (error: Error) => toast.error(error.message),
  })

  const togglePhoto = useMutation({
    mutationFn: async (photo: SitePhotoRow) => {
      const { error } = await supabase
        .from('gallery_photos')
        .update({ is_published: !photo.is_published })
        .eq('id', photo.id)
      if (error) throw new Error(error.message)
    },
    onSuccess: refreshPhotos,
    onError: (error: Error) => toast.error(error.message),
  })

  async function uploadFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length || !selected) return
    setUploading(true)
    try {
      let order = albumPhotos.length
      for (const file of files) {
        const url = await uploadSiteImage(file, `website/gallery/${selected.id}`)
        order += 1
        const { error } = await supabase
          .from('gallery_photos')
          .insert({ album_id: selected.id, image_url: url, sort_order: order })
        if (error) throw new Error(error.message)
      }
      toast.success(files.length === 1 ? 'Photo uploaded' : `${files.length} photos uploaded`)
      refreshPhotos()
      refreshAlbums()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Card className="h-fit overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <p className="text-[13px] font-semibold text-slate-800">Albums</p>
          {canManage ? (
            <Button size="sm" variant="secondary" onClick={() => setDraft(emptyDraft())} leftIcon={<Plus className="h-3.5 w-3.5" />}>
              New
            </Button>
          ) : null}
        </div>
        {isLoading ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Loading…</p>
        ) : albums.length === 0 ? (
          <p className="px-4 py-8 text-center text-[13px] text-slate-500">No albums yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {albums.map((album) => {
              const count = photos.filter((photo) => photo.album_id === album.id).length
              const active = selected?.id === album.id
              return (
                <button
                  key={album.id}
                  type="button"
                  onClick={() => setSelectedId(album.id)}
                  className={cn(
                    'flex w-full items-center gap-3 px-4 py-3 text-left transition',
                    active ? 'bg-brand-50/70' : 'hover:bg-slate-50',
                  )}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100">
                    {album.cover_url ? (
                      <img src={album.cover_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Images className="h-4 w-4 text-slate-400" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-slate-800">{album.title}</span>
                    <span className="block text-[11px] text-slate-500">
                      {count} photo{count === 1 ? '' : 's'} · {album.is_published ? 'Live' : 'Draft'}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </Card>

      {selected ? (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[14px] font-semibold text-slate-900">{selected.title}</p>
              <p className="text-[12px] text-slate-500">{selected.description ?? 'No description'}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge tone={selected.is_published ? 'brand' : 'slate'}>{selected.is_published ? 'Live' : 'Draft'}</Badge>
              {canManage ? (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setDraft({
                        id: selected.id,
                        title: selected.title,
                        description: selected.description ?? '',
                        cover_url: selected.cover_url,
                        sort_order: selected.sort_order,
                        is_published: selected.is_published,
                      })
                    }
                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                  >
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(selected)} leftIcon={<Trash2 className="h-3.5 w-3.5 text-rose-500" />}>
                    Delete
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          <div className="space-y-4 p-4">
            {canManage ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input ref={fileRef} type="file" accept="image/*" multiple onChange={uploadFiles} className="hidden" />
                  <Button
                    size="sm"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    leftIcon={uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  >
                    {uploading ? 'Uploading…' : 'Upload photos'}
                  </Button>
                  <span className="text-[12px] text-slate-500">or</span>
                  <input
                    value={newPhotoUrl}
                    onChange={(event) => setNewPhotoUrl(event.target.value)}
                    placeholder="Paste an image link"
                    className="h-8 min-w-40 flex-1 rounded-lg border border-slate-200 px-2.5 text-[13px] outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  />
                  <input
                    value={newCaption}
                    onChange={(event) => setNewCaption(event.target.value)}
                    placeholder="Caption (optional)"
                    className="h-8 min-w-36 flex-1 rounded-lg border border-slate-200 px-2.5 text-[13px] outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!newPhotoUrl.trim() || addPhoto.isPending}
                    onClick={() => addPhoto.mutate({ url: newPhotoUrl.trim(), caption: newCaption })}
                  >
                    Add
                  </Button>
                </div>
                <p className="mt-2 text-[11px] text-slate-500">Images up to 2 MB each. They go straight into the public gallery.</p>
              </div>
            ) : null}

            {albumPhotos.length === 0 ? (
              <EmptyState icon={Images} title="No photos in this album" description="Upload a few so visitors can see the shop." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {albumPhotos.map((photo) => (
                  <figure key={photo.id} className={cn('overflow-hidden rounded-xl border border-slate-200', !photo.is_published && 'opacity-60')}>
                    <img src={photo.image_url} alt={photo.caption ?? ''} className="h-36 w-full object-cover" loading="lazy" />
                    <figcaption className="flex items-center justify-between gap-2 px-2.5 py-2">
                      <span className="truncate text-[12px] text-slate-600">{photo.caption ?? 'No caption'}</span>
                      {canManage ? (
                        <span className="flex shrink-0 items-center">
                          <Button variant="ghost" size="sm" onClick={() => togglePhoto.mutate(photo)}>
                            {photo.is_published ? 'Hide' : 'Show'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Remove photo"
                            onClick={() => removePhoto.mutate(photo)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </span>
                      ) : null}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>
        </Card>
      ) : (
        <Card className="flex items-center justify-center p-10">
          <EmptyState icon={Images} title="No albums yet" description="Create an album to start collecting photos for the website." />
        </Card>
      )}

      <Modal
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit album' : 'New album'}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button loading={saveAlbum.isPending} disabled={!draft?.title.trim()} onClick={() => draft && saveAlbum.mutate(draft)}>
              Save album
            </Button>
          </div>
        }
      >
        {draft ? (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
            <Input label="Album name" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            <Textarea
              label="Description"
              rows={2}
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            />
            <ImageField
              label="Cover image"
              value={draft.cover_url}
              onChange={(next) => setDraft({ ...draft, cover_url: next })}
              prefix="website/albums"
              hint="Shown on the gallery cards."
            />
            <Input
              label="Order"
              type="number"
              value={draft.sort_order}
              onChange={(event) => setDraft({ ...draft, sort_order: Number(event.target.value) })}
              hint="Lowest shows first."
            />
            <div className="rounded-xl bg-slate-50 p-3">
              <Switch
                checked={draft.is_published}
                onChange={(value) => setDraft({ ...draft, is_published: value })}
                label="Show on the website"
              />
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete album"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep it
            </Button>
            <Button variant="danger" loading={removeAlbum.isPending} onClick={() => deleteTarget && removeAlbum.mutate(deleteTarget)}>
              Delete album and photos
            </Button>
          </div>
        }
      >
        <p className="px-5 py-4 text-sm text-slate-600">
          Delete <span className="font-semibold text-slate-900">{deleteTarget?.title}</span> and every photo inside it? This
          cannot be undone.
        </p>
      </Modal>
    </div>
  )
}
