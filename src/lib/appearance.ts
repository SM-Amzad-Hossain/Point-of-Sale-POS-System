export type ThemeMode = 'light' | 'dark' | 'system'
export type AccentColor = 'emerald' | 'blue' | 'violet' | 'amber' | 'rose'
export type UiDensity = 'comfortable' | 'compact'
export type PrintPaper = '58mm' | '80mm' | 'a4'

export interface AppearanceSettings {
  theme_mode: ThemeMode
  accent_color: AccentColor
  ui_density: UiDensity
  reduce_motion: boolean
  print_paper: PrintPaper
  print_font_size: number
  print_header_note: string | null
  print_show_logo: boolean
  print_show_tax: boolean
}

export const appearanceDefaults: AppearanceSettings = {
  theme_mode: 'light',
  accent_color: 'emerald',
  ui_density: 'comfortable',
  reduce_motion: false,
  print_paper: '80mm',
  print_font_size: 11,
  print_header_note: null,
  print_show_logo: false,
  print_show_tax: true,
}

export const accentOptions: { id: AccentColor; label: string; swatch: string }[] = [
  { id: 'emerald', label: 'Emerald', swatch: '#16a67c' },
  { id: 'blue', label: 'Ocean blue', swatch: '#2563eb' },
  { id: 'violet', label: 'Violet', swatch: '#7c3aed' },
  { id: 'amber', label: 'Amber', swatch: '#d97706' },
  { id: 'rose', label: 'Rose', swatch: '#e11d48' },
]

export const themeOptions: { id: ThemeMode; label: string; description: string }[] = [
  { id: 'light', label: 'Light', description: 'Bright paper surfaces, dark text.' },
  { id: 'dark', label: 'Dark', description: 'Dim surfaces for low light shifts.' },
  { id: 'system', label: 'Follow device', description: 'Matches the screen setting.' },
]

export const densityOptions: { id: UiDensity; label: string; description: string }[] = [
  { id: 'comfortable', label: 'Comfortable', description: 'Default spacing and text size.' },
  { id: 'compact', label: 'Compact', description: 'Smaller type, more rows on screen.' },
]

export const paperOptions: { id: PrintPaper; label: string; description: string }[] = [
  { id: '58mm', label: '58 mm roll', description: 'Small handheld printers.' },
  { id: '80mm', label: '80 mm roll', description: 'Standard counter printer.' },
  { id: 'a4', label: 'A4 sheet', description: 'Full page invoice.' },
]

const CACHE_KEY = 'nexus.appearance'

export const resolveTheme = (mode: ThemeMode): 'light' | 'dark' => {
  if (mode === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return mode
}

export const cacheAppearance = (appearance: AppearanceSettings) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(appearance))
  } catch {
    // Storage can be unavailable in private mode; the running session still uses the values.
  }
}

export const readCachedAppearance = (): AppearanceSettings => {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return appearanceDefaults
    return { ...appearanceDefaults, ...(JSON.parse(raw) as Partial<AppearanceSettings>) }
  } catch {
    return appearanceDefaults
  }
}

/** Writes the appearance onto <html> so every colour token switches at once. */
export const applyAppearance = (patch: Partial<AppearanceSettings> = {}): AppearanceSettings => {
  const next = { ...readCachedAppearance(), ...patch }
  const root = document.documentElement
  const theme = resolveTheme(next.theme_mode)
  root.dataset.theme = theme
  root.dataset.themeMode = next.theme_mode
  root.dataset.accent = next.accent_color
  root.dataset.density = next.ui_density
  root.dataset.motion = next.reduce_motion ? 'reduced' : 'full'
  cacheAppearance(next)
  return next
}

let watching = false

/** Re-applies the theme when the device switches between light and dark. */
export const initAppearance = () => {
  const cached = applyAppearance()
  if (watching || !window.matchMedia) return cached
  watching = true
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const listener = () => {
    if (readCachedAppearance().theme_mode === 'system') applyAppearance()
  }
  query.addEventListener?.('change', listener)
  return cached
}

export const appearanceFromSettings = (settings: Partial<AppearanceSettings> | null | undefined): AppearanceSettings => ({
  theme_mode: settings?.theme_mode ?? appearanceDefaults.theme_mode,
  accent_color: settings?.accent_color ?? appearanceDefaults.accent_color,
  ui_density: settings?.ui_density ?? appearanceDefaults.ui_density,
  reduce_motion: settings?.reduce_motion ?? appearanceDefaults.reduce_motion,
  print_paper: settings?.print_paper ?? appearanceDefaults.print_paper,
  print_font_size: settings?.print_font_size ?? appearanceDefaults.print_font_size,
  print_header_note: settings?.print_header_note ?? appearanceDefaults.print_header_note,
  print_show_logo: settings?.print_show_logo ?? appearanceDefaults.print_show_logo,
  print_show_tax: settings?.print_show_tax ?? appearanceDefaults.print_show_tax,
})
