import { useTranslation } from 'react-i18next'
import { Moon, Sun } from 'lucide-react'

import type { Theme } from '@/app/theme'
import { Button } from '@/components/ui/button'

export function ThemeToggle({ onToggle, theme }: { onToggle: () => void; theme: Theme }) {
  const { t } = useTranslation('common')
  const label = t(theme === 'dark' ? 'theme.switchToLight' : 'theme.switchToDark')
  return (
    <Button aria-label={label} onClick={onToggle} size="icon" title={label} type="button" variant="ghost">
      {theme === 'dark' ? <Sun /> : <Moon />}
    </Button>
  )
}
