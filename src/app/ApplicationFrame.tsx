import { useTranslation } from 'react-i18next'
import { LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { useTheme } from '@/app/theme'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { ThemeToggle } from '@/components/ThemeToggle'
import { VilnaMark } from '@/components/VilnaMark'
import { Toaster } from '@/components/ui/sonner'

export function ApplicationFrame({ children, controls, userControl, onHome, onLogout }: { children: ReactNode; controls: ReactNode; userControl?: ReactNode; onHome: () => void; onLogout?: () => void }) {
  const { t } = useTranslation('common')
  const [theme, toggleTheme] = useTheme()
  const frame = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const element = header.current
    if (!element) return
    const updateHeight = () => {
      frame.current?.style.setProperty('--application-header-height', `${String(element.getBoundingClientRect().height)}px`)
    }
    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(element)
    return () => { observer.disconnect() }
  }, [])
  return (
    <div ref={frame} className="bg-background min-h-screen">
      <header ref={header} className="bg-background/90 border-border sticky top-0 z-10 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 gap-y-3 lg:grid-cols-[auto_minmax(0,1fr)_auto] border-b px-4 py-3.5 backdrop-blur sm:px-8">
        <button type="button" className="text-foreground flex shrink-0 items-center gap-2 sm:gap-3" onClick={onHome}>
          <VilnaMark className="text-brand" />
          <span className="font-bold tracking-tight">Vilna<span className="hidden sm:inline"><span className="text-muted-foreground px-2 font-medium">|</span>Key Security</span></span>
        </button>
        <div className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:justify-self-end">{controls}</div>
        <div className="col-start-2 row-start-1 flex min-w-0 items-center justify-end gap-1 lg:col-start-3 sm:gap-2">
          <LanguageSwitcher />
          <ThemeToggle onToggle={toggleTheme} theme={theme} />
          {userControl}
          {onLogout ? <Button size="icon" variant="ghost" aria-label={t('actions.logoutNode')} title={t('actions.logoutNode')} onClick={onLogout}><LogOut /></Button> : null}
        </div>
      </header>
      {children}
      <Toaster duration={6_000} theme={theme} />
    </div>
  )
}
