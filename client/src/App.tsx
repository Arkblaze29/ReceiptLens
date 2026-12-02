import { useEffect, useState } from 'react'
import { api, ApiFailure } from './lib/api'

type Status = { state: 'loading' } | { state: 'ok'; model: string } | { state: 'error'; message: string }

export default function App() {
  const [status, setStatus] = useState<Status>({ state: 'loading' })

  useEffect(() => {
    api
      .health()
      .then((h) => setStatus({ state: 'ok', model: h.model }))
      .catch((e: unknown) =>
        setStatus({ state: 'error', message: e instanceof ApiFailure ? e.message : 'Unknown error' }),
      )
  }, [])

  return (
    <main className="app">
      <h1>ReceiptLens</h1>
      <p data-testid="api-status">
        {status.state === 'loading' && 'API: checking…'}
        {status.state === 'ok' && `API: ok (${status.model})`}
        {status.state === 'error' && `API: error — ${status.message}`}
      </p>
    </main>
  )
}
