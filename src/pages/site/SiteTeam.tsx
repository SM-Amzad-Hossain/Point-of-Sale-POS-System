import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, Users } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { SITE, initials, useDocumentTitle, type PublicMember } from '../../lib/site'

export function SiteTeam() {
  useDocumentTitle('Our team')

  const { data: team = [], isLoading } = useQuery({
    queryKey: ['site-team'],
    queryFn: async () => {
      const { data, error } = await supabase.from('public_team').select('*').order('sort_order')
      if (error) throw error
      return data as PublicMember[]
    },
  })

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-4 pt-12 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-700">Our team</p>
      <h1 className="mt-2 text-[30px] font-bold tracking-tight text-slate-900 sm:text-[36px]">Faces you will see in store</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
        A small team that knows the shelves, the suppliers and most of the regulars by name.
      </p>

      {isLoading ? <p className="py-16 text-center text-sm text-slate-500">Loading the team…</p> : null}

      {!isLoading && team.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center">
          <Users className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-700">Profiles are being prepared</p>
        </div>
      ) : null}

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {team.map((member) => (
          <div key={member.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
            {member.photo_url ? (
              <img src={member.photo_url} alt={member.display_name} className="h-64 w-full object-cover" loading="lazy" />
            ) : (
              <div className="flex h-64 w-full items-center justify-center bg-gradient-to-br from-brand-50 to-brand-100">
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-[22px] font-bold text-brand-700 shadow-sm">
                  {initials(member.display_name)}
                </span>
              </div>
            )}
            <div className="p-5">
              <p className="text-[16px] font-semibold text-slate-900">{member.display_name}</p>
              <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-brand-700">
                {member.role_title ?? 'Team member'}
              </p>
              {member.bio ? <p className="mt-3 text-[13px] leading-relaxed text-slate-600">{member.bio}</p> : null}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-[15px] font-semibold text-slate-900">Want to join the team?</p>
          <p className="mt-1 text-[13px] text-slate-600">Send us a message with a little about yourself.</p>
        </div>
        <Link
          to={SITE.contact}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Get in touch <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  )
}
