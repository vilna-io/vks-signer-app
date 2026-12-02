import type { MouseEventHandler } from 'react'
import { UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export function ProfileLink({ login, profileHref, onProfileClick }: { login: string; profileHref: string; onProfileClick: MouseEventHandler<HTMLAnchorElement> }) {
  const { t } = useTranslation('common')
  return (
    <Button asChild variant="ghost" className="size-9 shrink-0 px-0 lg:w-auto lg:max-w-52 lg:px-3">
      <a href={profileHref} onClick={onProfileClick} aria-label={`${t('userMenu.profile')}: ${login}`} title={login}>
        <UserRound />
        <span className="hidden truncate lg:inline">{login}</span>
      </a>
    </Button>
  )
}
