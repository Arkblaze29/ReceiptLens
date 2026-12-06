import { useEffect, useRef, useState } from 'react'
import { formatCents } from '../../../shared/money'
import type { Receipt, Stats, StatsRange } from '../../../shared/types'
import { api, ApiFailure } from '../lib/api'
import { barPercent, receiptsCount, uncountedNotes } from '../lib/display'
import { runLatest } from '../lib/latest'
import { useLatest } from '../lib/useLatest'
import { ReceiptRow } from './ReceiptList'

const RANGES: { value: StatsRange; label: string; spent: string; empty: string }[] = [
  { value: 'this-month', label: 'This month', spent: 'Spent this month', empty: 'No receipts this month.' },
  { value: 'last-month', label: 'Last month', spent: 'Spent last month', empty: 'No receipts last month.' },
  { value: 'all', label: 'All time', spent: 'Spent in total', empty: 'No receipts yet — scan one.' },
]

/** What arrived for one range; a range with nothing yet shows as loading. */
type Loaded = { range: StatsRange; stats: Stats } | { range: StatsRange; error: string }

/** Spending in SGD by category and shop for one period, with the receipts the sums leave out named. */
export function Dashboard({ onOpen, onScan }: { onOpen: (r: Receipt) => void; onScan: () => void }) {
  const latest = useLatest()
  const [range, setRange] = useState<StatsRange>('this-month')
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  // Every request names its range; the server has no default (carried from Task 7). Only the newest answer is used.
  useEffect(() => {
    void runLatest(
      latest,
      () => api.stats(range),
      (stats) => setLoaded({ range, stats }),
      (e) => setLoaded({ range, error: e instanceof ApiFailure ? e.message : "Couldn't load the dashboard. Try again." }),
    )
  }, [latest, range, attempt])

  const meta = RANGES.find((r) => r.value === range)!
  const current = loaded?.range === range ? loaded : null
  const stats = current && 'stats' in current ? current.stats : null
  const maxCategory = stats ? Math.max(0, ...stats.byCategory.map((c) => c.totalCents)) : 0

  return (
    <section className="dashboard">
      <h1 ref={heading} className="page-title" tabIndex={-1}>
        Dashboard
      </h1>

      <div className="ranges" role="group" aria-label="Period">
        {RANGES.map((r) => (
          <button
            key={r.value}
            type="button"
            className="ranges__option"
            aria-pressed={r.value === range}
            onClick={() => setRange(r.value)}
          >
            {r.label}
          </button>
        ))}
      </div>

      {current === null && <p className="muted">Loading…</p>}
      {current && 'error' in current && (
        <div className="alert alert--error" role="alert">
          <p>{current.error}</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              // This button goes while the dashboard reloads; move focus to the heading first so it isn't lost.
              heading.current?.focus()
              setLoaded(null)
              setAttempt((n) => n + 1)
            }}
          >
            Try again
          </button>
        </div>
      )}

      {stats && stats.count === 0 && (
        <div className="empty">
          <p>{meta.empty}</p>
          <button type="button" className="btn btn--primary" onClick={onScan}>
            Scan a receipt
          </button>
        </div>
      )}

      {stats && stats.count > 0 && (
        <>
          <div className="slip total-card">
            <p className="total-card__label">{meta.spent} (SGD)</p>
            <p className="total-card__amount">{formatCents(stats.totalCents)}</p>
            <p className="muted">{receiptsCount(stats.count)}</p>
            {uncountedNotes(stats).map((note) => (
              <p key={note} className="hint">
                {note}
              </p>
            ))}
          </div>

          {stats.byCategory.length > 0 && (
            <>
              <h2 className="section-title">By category</h2>
              <ul className="bars" aria-label="Spending by category">
                {stats.byCategory.map((c) => (
                  <li key={c.category} className="bars__row">
                    <span className="bars__label">{c.category}</span>
                    <span className="bars__amount">{formatCents(c.totalCents)}</span>
                    <span className="bars__track" aria-hidden="true">
                      <span className="bars__fill" style={{ width: `${barPercent(c.totalCents, maxCategory)}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {stats.topMerchants.length > 0 && (
            <>
              <h2 className="section-title">Top shops</h2>
              <ol className="merchants" aria-label="Top shops">
                {stats.topMerchants.map((m) => (
                  <li key={m.merchant}>
                    <span className="merchants__name">{m.merchant}</span>
                    <span className="muted"> · {receiptsCount(m.count)}</span>
                    <span className="merchants__amount">{formatCents(m.totalCents)}</span>
                  </li>
                ))}
              </ol>
            </>
          )}

          <h2 className="section-title">Recent receipts</h2>
          <ul className="rows slip">
            {stats.recent.map((r) => (
              <ReceiptRow key={r.id} receipt={r} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
