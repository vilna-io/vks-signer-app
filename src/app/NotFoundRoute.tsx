import { useTranslation } from 'react-i18next'
import { Link } from '@tanstack/react-router'

import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'

export function NotFoundRoute() {
  const { t } = useTranslation('common')
  return (
    <section aria-labelledby="not-found-title" className="max-w-[720px]">
      <PageHeader
        summary={t('notFound.summary')}
        title={t('notFound.title')}
        titleId="not-found-title"
      />
      <Button asChild variant="outline">
        <Link to="/nodes">{t('notFound.home')}</Link>
      </Button>
    </section>
  )
}
