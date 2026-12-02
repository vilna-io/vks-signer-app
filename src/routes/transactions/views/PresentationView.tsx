import type { ActionPresentation, DisplayFact } from '@vilna/vks-actions/display'
import { useTranslation } from 'react-i18next'
import { KeyValueList } from '@/components/KeyValueList'
import { formatTimestamp } from '@/app/format'
import { ViewHeading } from './ViewHeading'

function factValue(field: DisplayFact): string {
  if (field.label !== 'signing:expiresOnTheNetwork') return field.value
  const timestamp = Number(field.value)
  // Preserve the exact raw fact when it lies outside JavaScript Date's range.
  if (!Number.isSafeInteger(timestamp) || Math.abs(timestamp) > 8.64e15) return field.value
  return formatTimestamp(new Date(timestamp).toISOString())
}

/** Layout and translations only. The shared reader owns all semantic facts. */
export function PresentationView({ presentation }: { presentation: ActionPresentation }) {
  const { t } = useTranslation()
  return <>{presentation.groups.map((group, index) => <section key={`${group.label}:${String(index)}`}>
    <ViewHeading>{t(group.label)}</ViewHeading>
    <KeyValueList entries={group.fields.map(field => ({ ...field, label: t(field.label), value: field.valueKey === undefined ? factValue(field) : t(field.valueKey) }))} />
  </section>)}</>
}
