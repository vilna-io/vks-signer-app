import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type BackTarget = '/users' | '/' | '/vaults' | '/accounts' | '/transactions'

interface PageHeaderProps {
  actions?: ReactNode
  back?: { label: string; to: BackTarget }
  badge?: ReactNode
  summary?: ReactNode
  title: string
  titleId: string
}

export function PageHeader({ actions, back, badge, summary, title, titleId }: PageHeaderProps) {
  return (
    <div className="mb-6">
      {back ? (
        <Link className="text-muted-foreground hover:text-foreground text-sm" from="/nodes/$nodeKey" to={back.to === '/' ? '/nodes/$nodeKey' : `/nodes/$nodeKey${back.to}`}>
          ← {back.label}
        </Link>
      ) : null}
      <div className={cn('flex flex-wrap items-start justify-between gap-4', back && 'mt-2')}>
        <div className="min-w-0">
          {badge}
          <h1 className={cn('text-3xl leading-10 font-bold tracking-tight', badge && 'mt-1')} id={titleId}>
            {title}
          </h1>
          {summary ? <div className="text-muted-foreground mt-1 text-sm">{summary}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  )
}
