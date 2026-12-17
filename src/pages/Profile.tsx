import { useQueryClient } from '@tanstack/react-query'
import { Camera, CheckCircle2, KeyRound, Loader2, Lock, Mail, Phone, Save, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/layout/PageHeader'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { useAuth } from '../context/AuthProvider'
import { useSettings } from '../context/SettingsProvider'
import { logActivity, supabase } from '../lib/supabase'
import { permissionSummary } from '../lib/permissions'
import { cn, formatDateTime, roleMeta } from '../lib/utils'

export function Profile() {
  const { profile, role, updateProfile } = useAuth()
  const { branches } = useSettings()
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [designation, setDesignation] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)

  useEffect(() => {
    if (!profile) return
    setFullName(profile.full_name)
    setPhone(profile.phone ?? '')
    setDesignation(profile.designation ?? '')
  }, [profile])

  if (!profile) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
      </div>
    )
  }

  const meta = roleMeta(role)
  const branch = branches.find((item) => item.id === profile.branch_id)

  const save = async () => {
    if (!fullName.trim()) {
      toast.error('Name cannot be empty')
      return
    }
    setSaving(true)
    try {
      await updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        designation: designation.trim() || null,
      })
      await logActivity('profile.updated', 'profile', profile.id, { by: profile.email })
      await queryClient.invalidateQueries({ queryKey: ['profiles'] })
      toast.success('Profile updated')
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const uploadAvatar = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Photo must be smaller than 2 MB')
      return
    }
    setUploading(true)
    try {
      const extension = file.name.split('.').pop() ?? 'png'
      const path = `avatars/${profile.id}-${Date.now()}.${extension}`
      const { error } = await supabase.storage.from('media').upload(path, file, { upsert: true })
      if (error) throw error
      const { data } = supabase.storage.from('media').getPublicUrl(path)
      await updateProfile({ avatar_url: data.publicUrl })
      await queryClient.invalidateQueries({ queryKey: ['profiles'] })
      toast.success('Photo updated')
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setUploading(false)
    }
  }

  const changePassword = async () => {
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters')
      return
    }
    if (password !== confirm) {
      toast.error('Passwords do not match')
      return
    }
    setChangingPassword(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      setPassword('')
      setConfirm('')
      toast.success('Password changed')
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setChangingPassword(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="My profile"
        description="Your personal details, role and sign-in security. Role and branch are managed by an administrator."
        actions={
          <Button onClick={save} loading={saving} leftIcon={<Save className="h-4 w-4" />}>
            Save profile
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Personal details</CardTitle>
                <CardDescription>Shown on the team directory and receipts you create.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-5 pt-4">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <Avatar name={profile.full_name} src={profile.avatar_url} size="lg" />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-600 shadow ring-1 ring-slate-200 transition hover:text-brand-700"
                    aria-label="Change photo"
                  >
                    {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (file) void uploadAvatar(file)
                      event.target.value = ''
                    }}
                  />
                </div>
                <div>
                  <p className="text-[15px] font-semibold text-slate-900">{profile.full_name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset', meta.className)}>
                      {meta.label}
                    </span>
                    {branch ? <Badge tone="slate">{branch.name}</Badge> : null}
                    {profile.employee_code ? <Badge tone="outline">{profile.employee_code}</Badge> : null}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Full name" value={fullName} onChange={(event) => setFullName(event.target.value)} />
                <Input
                  label="Designation"
                  value={designation}
                  onChange={(event) => setDesignation(event.target.value)}
                  placeholder="Store manager"
                />
                <Input
                  label="Phone"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  leftIcon={<Phone className="h-4 w-4" />}
                  placeholder="+880 1700 000000"
                />
                <Input
                  label="Email"
                  value={profile.email ?? ''}
                  readOnly
                  leftIcon={<Mail className="h-4 w-4" />}
                  hint="Contact an administrator to change your email"
                  className="bg-slate-50 text-slate-500"
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-slate-400" /> Password
                </CardTitle>
                <CardDescription>Use at least 6 characters. You stay signed in after changing it.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 pt-4 sm:grid-cols-2">
              <Input
                label="New password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                leftIcon={<KeyRound className="h-4 w-4" />}
                autoComplete="new-password"
              />
              <Input
                label="Confirm password"
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                leftIcon={<KeyRound className="h-4 w-4" />}
                autoComplete="new-password"
              />
              <div className="sm:col-span-2">
                <Button variant="secondary" loading={changingPassword} onClick={changePassword}>
                  Update password
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-slate-400" /> What your role allows
                </CardTitle>
                <CardDescription>{meta.description}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <ul className="space-y-2">
                {permissionSummary[profile.role].map((permission) => (
                  <li key={permission} className="flex items-start gap-2 text-[12.5px] text-slate-600">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
                    {permission}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Account</CardTitle>
                <CardDescription>Workspace record.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 pt-3">
              {[
                { label: 'Status', value: profile.is_active ? 'Active' : 'Suspended' },
                { label: 'Branch', value: branch?.name ?? 'Unassigned' },
                { label: 'Employee code', value: profile.employee_code ?? '—' },
                { label: 'Member since', value: formatDateTime(profile.created_at) },
                { label: 'Last sign-in', value: profile.last_login_at ? formatDateTime(profile.last_login_at) : 'This session' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3 border-b border-slate-50 py-1.5 last:border-0">
                  <span className="text-[12px] text-slate-500">{row.label}</span>
                  <span className="text-right text-[12.5px] font-medium text-slate-800">{row.value}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
