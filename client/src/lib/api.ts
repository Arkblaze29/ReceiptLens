import type { ApiError, Receipt, ReceiptInput, ScanResult, Stats, StatsRange } from '../../../shared/types'

/** Thrown for any failed API call, carrying the server's error code and message. */
export class ApiFailure extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

/** The server's `{ error: { code, message } }`, only when both are strings; anything else gets the fixed fallback. */
function errorEnvelope(data: unknown): ApiError['error'] | null {
  if (typeof data !== 'object' || data === null) return null
  const err: unknown = (data as { error?: unknown }).error
  if (typeof err !== 'object' || err === null) return null
  const { code, message } = err as { code?: unknown; message?: unknown }
  return typeof code === 'string' && typeof message === 'string' ? { code, message } : null
}

async function request<T>(method: string, url: string, body?: BodyInit, json = false): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method,
      body,
      headers: json ? { 'Content-Type': 'application/json' } : undefined,
    })
  } catch {
    throw new ApiFailure('NETWORK', "Can't reach the server. Check your connection and try again.")
  }
  if (res.status === 204) return undefined as T
  const data: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const err = errorEnvelope(data)
    throw err ? new ApiFailure(err.code, err.message) : new ApiFailure(`HTTP_${res.status}`, `The server answered ${res.status}.`)
  }
  // A 2xx that isn't JSON (e.g. an HTML page from a proxy) must not pass as an empty result.
  if (data === null) throw new ApiFailure('BAD_RESPONSE', 'The server sent an unexpected answer. Try again.')
  return data as T
}

const sendJson = <T>(method: string, url: string, value: unknown) => request<T>(method, url, JSON.stringify(value), true)

export interface Health {
  ok: boolean
  model: string
}

export const api = {
  health: () => request<Health>('GET', '/api/health'),
  scan: (file: File) => {
    const form = new FormData()
    form.append('image', file)
    return request<ScanResult>('POST', '/api/scan', form)
  },
  listReceipts: () => request<Receipt[]>('GET', '/api/receipts'),
  getReceipt: (id: string) => request<Receipt>('GET', `/api/receipts/${encodeURIComponent(id)}`),
  createReceipt: (input: ReceiptInput) => sendJson<Receipt>('POST', '/api/receipts', input),
  updateReceipt: (id: string, input: ReceiptInput) =>
    sendJson<Receipt>('PUT', `/api/receipts/${encodeURIComponent(id)}`, input),
  deleteReceipt: (id: string) => request<void>('DELETE', `/api/receipts/${encodeURIComponent(id)}`),
  stats: (range: StatsRange) => request<Stats>('GET', `/api/stats?range=${encodeURIComponent(range)}`),
  resetDemo: () => request<Receipt[]>('POST', '/api/demo/reset'),
  /** Every receipt as a spreadsheet file; a plain link downloads it, so no fetch is needed. */
  csvUrl: '/api/receipts.csv',
  imageUrl: (imageId: string) => `/api/images/${encodeURIComponent(imageId)}`,
}
