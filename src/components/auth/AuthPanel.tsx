import type { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'

export function AuthPanel({ children }: { children: ReactNode }) {
  return <main className="mx-auto w-full max-w-lg px-4 py-8 sm:py-12"><Card><CardContent className="space-y-4">{children}</CardContent></Card></main>
}
