import { useTranslation } from 'react-i18next'

export function TranslatedText({
  translationKey,
  values,
}: {
  translationKey: string
  values?: Record<string, string | number>
}) {
  const { t } = useTranslation()
  return <>{t(translationKey, values)}</>
}
