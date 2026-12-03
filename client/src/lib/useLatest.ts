import { useEffect, useState } from 'react'
import { createLatest, type Latest } from './latest'

/**
 * A request tracker for one screen: a newer request makes older ones stale, and leaving the screen makes them all
 * stale, so a late answer can't change a screen the user has moved past (carried from review task-08 S1).
 */
export function useLatest(): Latest {
  const [latest] = useState(createLatest)
  useEffect(() => () => latest.invalidate(), [latest])
  return latest
}
