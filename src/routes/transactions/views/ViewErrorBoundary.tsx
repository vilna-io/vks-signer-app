import { useTranslation } from 'react-i18next'
import { Component, type ReactNode } from 'react'

import { Notice } from '@/components/Notice'

interface ViewErrorBoundaryProps {
  children: ReactNode
  // Report render failures so approval stays disabled when the action cannot
  // be displayed. A transaction-keyed remount clears the previous failure.
  onRenderFailure: (failed: boolean) => void
}

interface ViewErrorBoundaryState {
  error: Error | null
}

// Catch unknown action variants at runtime without losing transaction
// identifiers, digests or rejection controls. TypeScript exhaustiveness alone
// cannot protect against responses from a newer signer.
export class ViewErrorBoundary extends Component<ViewErrorBoundaryProps, ViewErrorBoundaryState> {
  state: ViewErrorBoundaryState = { error: null }

  // Preserve caught failures across StrictMode's repeated mount lifecycle;
  // reporting false unconditionally could re-enable approval.
  componentDidMount(): void {
    this.props.onRenderFailure(this.state.error !== null)
  }

  static getDerivedStateFromError(error: unknown): ViewErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(): void {
    this.props.onRenderFailure(true)
  }

  render(): ReactNode {
    const { error } = this.state
    if (error === null) return this.props.children

    return <ViewFailure error={error} />
  }
}

function ViewFailure({ error }: { error: Error }) {
  const { t } = useTranslation('signing')
  return (
    <Notice title={t('transactionViewCouldNotBeRendered')} tone="error">
      <p>{error.message}</p>
      <p>{t('approvalIsUnavailableUntilThisViewIsRenderedThe')}</p>
    </Notice>
  )
}
