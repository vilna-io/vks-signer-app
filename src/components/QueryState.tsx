import { useTranslation } from 'react-i18next'
import { ProblemNotice } from '@/components/Notice'

interface QueryStateProps {
  emptyDescription: string
  errorContext: string
  error: unknown
  isEmpty: boolean
  isError: boolean
  isPending: boolean
}

// One place decides what a screen shows while a read is pending, has failed, or
// returned nothing, so every list and detail page behaves identically.
export function QueryState({
  emptyDescription,
  errorContext,
  error,
  isEmpty,
  isError,
  isPending,
}: QueryStateProps) {
  const { t } = useTranslation('common')
  if (isPending) {
    return (
      <p aria-live="polite" className="text-muted-foreground py-6 text-center">
        {t('loading')}
      </p>
    )
  }
  if (isError) return <ProblemNotice context={errorContext} error={error} />
  if (isEmpty) return <p className="text-muted-foreground py-7 text-center">{emptyDescription}</p>
  return null
}
