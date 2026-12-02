import { ProblemNotice } from '@/components/Notice'

// The recurring `{mutation.isError ? <ProblemNotice .../> : null}` shape,
// keyed off the mutation's own error rather than a separate `isError` flag:
// react-query never carries a defined error while `isError` is false.
export function MutationNotice({ context, error }: { context: string; error: unknown }) {
  if (error === null || error === undefined) return null

  return (
    <div className="mt-4">
      <ProblemNotice context={context} error={error} />
    </div>
  )
}
