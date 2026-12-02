import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

// The theme follows the system by default and can be flipped for the session.
// Nothing is persisted: the boundary forbids storage, and a theme is not worth
// a hole in it.
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  )

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') root.dataset.theme = 'dark'
    else delete root.dataset.theme
  }, [theme])

  return [
    theme,
    () => {
      setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
    },
  ]
}
