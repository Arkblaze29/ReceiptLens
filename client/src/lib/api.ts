import type { ApiError } from '../../../shared/types'

/** Thrown for any non-2xx API response, carrying the server's error code. */
export class ApiFailure extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

async function getJson<T>(url: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(url)
  } catch {
    throw new ApiFailure('NETWORK', 'Could not reach the server. Is it running?')
  }
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const err = (body as ApiError | null)?.error
    throw new ApiFailure(err?.code ?? 'HTTP_' + res.status, err?.message ?? `Request failed (${res.status})`)
  }
  return body as T
}

export interface Health {
  ok: boolean
  model: string
}

export const api = {
  health: () => getJson<Health>('/api/health'),
}
