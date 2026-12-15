import { useEffect, useState } from 'react'

const THEME_STORAGE_KEY = 'rag-frontend-theme'

const _getInitialTheme = () => {
  if (typeof window === 'undefined') return 'light'
  const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)
  if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useThemeMode() {
  const [themeMode, setThemeMode] = useState(_getInitialTheme)

  useEffect(() => {
    const rootEl = document.documentElement
    rootEl.classList.toggle('dark', themeMode === 'dark')
    window.localStorage.setItem(THEME_STORAGE_KEY, themeMode)
  }, [themeMode])

  const handleToggleTheme = () => setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'))

  return {
    themeMode,
    isDark: themeMode === 'dark',
    handleToggleTheme,
  }
}
