import { useSearchParams } from 'react-router-dom'
import { ExternalLink, Globe2 } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader'
import { Button } from '../../components/ui/Button'
import { useAuth } from '../../context/AuthProvider'
import { canWrite } from '../../lib/permissions'
import { cn } from '../../lib/utils'
import { EventTab } from './EventTab'
import { GalleryTab } from './GalleryTab'
import { NoticeTab } from './NoticeTab'
import { TeamTab } from './TeamTab'

const tabs = [
  { key: 'notices', label: 'Noticeboard' },
  { key: 'events', label: 'Events' },
  { key: 'gallery', label: 'Gallery' },
  { key: 'team', label: 'Our team' },
] as const

type TabKey = (typeof tabs)[number]['key']

export function WebsiteContent() {
  const { role } = useAuth()
  const canManage = canWrite(role, 'website')
  const [params, setParams] = useSearchParams()
  const current = (tabs.find((tab) => tab.key === params.get('tab'))?.key ?? 'notices') as TabKey

  return (
    <div>
      <PageHeader
        title="Website content"
        description="Publish notices, events, photos and team profiles. Everything you save here appears on the public shop website."
        actions={
          <>
            <a
              href="/site"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 transition hover:bg-slate-50"
            >
              <ExternalLink className="h-4 w-4" /> View website
            </a>
            <span className="hidden items-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-[12px] font-semibold text-brand-700 sm:inline-flex">
              <Globe2 className="h-4 w-4" /> Public
            </span>
          </>
        }
      />

      {!canManage ? (
        <div className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-[13px] font-medium text-amber-800 ring-1 ring-amber-200">
          You can browse website content, but only an admin or manager can publish changes.
        </div>
      ) : null}

      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setParams(tab.key === 'notices' ? {} : { tab: tab.key })}
            className={cn(
              'shrink-0 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition',
              current === tab.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {current === 'notices' ? <NoticeTab canManage={canManage} /> : null}
      {current === 'events' ? <EventTab canManage={canManage} /> : null}
      {current === 'gallery' ? <GalleryTab canManage={canManage} /> : null}
      {current === 'team' ? <TeamTab canManage={canManage} /> : null}

      <div className="mt-6 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 text-[12px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <p>
          Public address: <span className="font-semibold text-slate-700">/site</span>. Share that link, or point your own
          domain at it from your hosting settings.
        </p>
        <Button variant="ghost" size="sm" onClick={() => window.open('/site', '_blank', 'noreferrer')}>
          Open in a new tab
        </Button>
      </div>
    </div>
  )
}
