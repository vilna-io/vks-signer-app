import { ChevronDown, Globe } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getCurrentLanguage } from '@/i18n'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation('common')
  const language = getCurrentLanguage()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" className="h-9 gap-1.5 rounded-full px-[11px] text-[13px] font-semibold text-muted-foreground" aria-label={t('language.label')} title={t('language.label')}>
          <Globe className="size-4" />
          {language.toUpperCase()}
          <ChevronDown className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="min-w-[170px] rounded-xl p-1.5">
        <DropdownMenuRadioGroup value={language} onValueChange={(value) => { void i18n.changeLanguage(value) }}>
          <DropdownMenuRadioItem className="gap-2.5 rounded-[9px] px-2.5 py-[9px] text-[13px] font-semibold data-[state=checked]:text-brand [&>span:first-child]:hidden" value="en"><span className="w-[22px] font-mono text-[11px] font-bold text-muted-foreground">EN</span>{t('language.en')}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem className="gap-2.5 rounded-[9px] px-2.5 py-[9px] text-[13px] font-semibold data-[state=checked]:text-brand [&>span:first-child]:hidden" value="ru"><span className="w-[22px] font-mono text-[11px] font-bold text-muted-foreground">RU</span>{t('language.ru')}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
