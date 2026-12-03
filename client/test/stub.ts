// A fetch stub for screen tests: answers by "METHOD url", records every call, and can hold an answer open so a test
// decides when it arrives. Nothing reaches a server or Gemini.
import { vi } from 'vitest'

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export const noContent = () => new Response(null, { status: 204 })

export interface Call {
  method: string
  url: string
  body: unknown
}

type Answer = Response | (() => Response) | Promise<Response>

/** Routes are keyed "GET /api/receipts"; anything unrouted answers 404 NOT_FOUND. Returns the call log. */
export function stubFetch(routes: Record<string, Answer | Answer[]>): Call[] {
  const calls: Call[] = []
  const queues = new Map(Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined })
      const queue = queues.get(`${method} ${url}`)
      if (!queue || queue.length === 0) return json(404, { error: { code: 'NOT_FOUND', message: `not stubbed: ${method} ${url}` } })
      // The last answer repeats, so a route given once answers every time.
      const answer = queue.length > 1 ? queue.shift()! : queue[0]!
      return typeof answer === 'function' ? answer() : answer instanceof Response ? answer.clone() : answer
    }),
  )
  return calls
}

/** An answer the test releases by hand. */
export function held() {
  let release!: (r: Response) => void
  const promise = new Promise<Response>((resolve) => {
    release = resolve
  })
  return { promise, release }
}
