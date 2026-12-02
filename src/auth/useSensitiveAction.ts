import { useEffect, useRef, useState } from 'react'
import { isSelected } from '@/auth/sessionContext'
import type { RequestContext } from '@/auth/sessionContext'

export function useSensitiveAction<TInput, TOutput>(context: RequestContext, key: string, execute: (input: TInput) => Promise<TOutput>) {
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const generation = useRef(0)
  useEffect(() => () => { generation.current++ }, [context, key])
  function clear() { generation.current++; setPending(false) }
  async function submit(input: TInput): Promise<TOutput | undefined> {
    if (busy.current || !isSelected(context)) return undefined
    busy.current = true
    setPending(true)
    const captured = generation.current
    try {
      const result = await execute(input)
      return captured === generation.current && isSelected(context) ? result : undefined
    } finally {
      busy.current = false
      if (captured === generation.current && isSelected(context)) setPending(false)
    }
  }
  return { pending, submit, clear }
}
