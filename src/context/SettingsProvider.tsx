import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { applyAppearance, appearanceFromSettings } from '../lib/appearance'
import { supabase } from '../lib/supabase'
import type { AppSettings, Branch } from '../lib/types'
import { useAuth } from './AuthProvider'

const BRANCH_KEY = 'nexus.currentBranchId'

interface SettingsContextValue {
  settings: AppSettings | null
  branches: Branch[]
  currentBranch: Branch | null
  loading: boolean
  setCurrentBranch: (branchId: string) => void
  refresh: () => Promise<void>
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>
  currency: (amount: number | null | undefined, options?: { compact?: boolean; decimals?: boolean }) => string
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [branches, setBranches] = useState<Branch[]>([])
  const [branchId, setBranchId] = useState<string | null>(() => localStorage.getItem(BRANCH_KEY))
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    const [settingsResult, branchesResult] = await Promise.all([
      supabase.from('app_settings').select('*').eq('id', true).maybeSingle(),
      supabase.from('branches').select('*').order('is_main', { ascending: false }).order('name'),
    ])
    if (settingsResult.error) console.error(settingsResult.error.message)
    if (branchesResult.error) console.error(branchesResult.error.message)
    const loaded = (settingsResult.data as AppSettings | null) ?? null
    if (loaded) applyAppearance(appearanceFromSettings(loaded))
    setSettings(loaded)
    setBranches((branchesResult.data as Branch[] | null) ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!session) {
      setSettings(null)
      setBranches([])
      return
    }
    void refresh()
  }, [session, refresh])

  const activeBranches = useMemo(() => branches.filter((branch) => branch.is_active), [branches])

  const currentBranch = useMemo(() => {
    return (
      branches.find((branch) => branch.id === branchId) ??
      branches.find((branch) => branch.is_main) ??
      branches[0] ??
      null
    )
  }, [branches, branchId])

  const setCurrentBranch = useCallback((nextBranchId: string) => {
    setBranchId(nextBranchId)
    localStorage.setItem(BRANCH_KEY, nextBranchId)
  }, [])

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const { data, error } = await supabase
      .from('app_settings')
      .update(patch)
      .eq('id', true)
      .select('*')
      .single()
    if (error) throw new Error(error.message)
    applyAppearance(appearanceFromSettings(data as AppSettings))
    setSettings(data as AppSettings)
  }, [])

  const currency = useCallback(
    (amount: number | null | undefined, options?: { compact?: boolean; decimals?: boolean }) => {
      const symbol = settings?.currency_symbol ?? '৳'
      const value = Number(amount ?? 0)
      const showDecimals = options?.decimals ?? true
      const formatted = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: showDecimals ? 2 : 0,
        maximumFractionDigits: showDecimals ? 2 : 0,
        notation: options?.compact ? 'compact' : 'standard',
      }).format(value)
      return `${symbol} ${formatted}`
    },
    [settings?.currency_symbol],
  )

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      branches: activeBranches,
      currentBranch,
      loading,
      setCurrentBranch,
      refresh,
      updateSettings,
      currency,
    }),
    [settings, activeBranches, currentBranch, loading, setCurrentBranch, refresh, updateSettings, currency],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const context = useContext(SettingsContext)
  if (!context) throw new Error('useSettings must be used inside SettingsProvider')
  return context
}
