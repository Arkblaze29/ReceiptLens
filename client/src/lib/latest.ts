/** Tracks which request is the current one; starting another or leaving the screen makes earlier ones stale. */
export interface Latest {
  begin: () => number
  invalidate: () => void
  isCurrent: (token: number) => boolean
}

export function createLatest(): Latest {
  let current = 0
  return {
    begin: () => ++current,
    invalidate: () => {
      current++
    },
    isCurrent: (token) => token === current,
  }
}

/**
 * Runs `work` as the newest request. Its result or failure is applied only if nothing newer started and the user
 * hasn't navigated away meanwhile (review task-08 S1: a late scan replaced a manual draft).
 */
export async function runLatest<T>(
  latest: Latest,
  work: () => Promise<T>,
  onDone: (value: T) => void,
  onFail: (error: unknown) => void,
): Promise<void> {
  const token = latest.begin()
  let value: T
  try {
    value = await work()
  } catch (e) {
    if (latest.isCurrent(token)) onFail(e)
    return
  }
  if (latest.isCurrent(token)) onDone(value)
}
