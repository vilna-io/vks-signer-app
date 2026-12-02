import type * as React from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

// sonner's own theme prop, fed from the app's theme state rather than from
// next-themes, which the stock shadcn wrapper would pull in.
function Toaster({ theme, ...props }: ToasterProps) {
  return (
    <Sonner
      className="toaster group"
      position="bottom-right"
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
        } as React.CSSProperties
      }
      theme={theme}
      {...props}
    />
  )
}

export { Toaster }
