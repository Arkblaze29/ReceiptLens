import { useEffect, useRef, useState } from 'react'
import type { Receipt } from '../../../shared/types'
import { api, ApiFailure } from '../lib/api'
import { amountText, formatDay } from '../lib/display'
import { runLatest } from '../lib/latest'
import { useLatest } from '../lib/useLatest'

const failure = (e: unknown, fallback: string) => (e instanceof ApiFailure ? e.message : fallback)

/** One receipt as a tappable row: shop, date and category, amount. Text is rendered as text, never HTML. */
export function ReceiptRow({ receipt, onOpen }: { receipt: Receipt; onOpen: (r: Receipt) => void }) {
  const name = receipt.merchant ?? 'Receipt'
  return (
    <li>
      <button type="button" className="row" aria-label={`Open ${name}`} onClick={() => onOpen(receipt)}>
        <span className="row__main">
          <span className="row__name">{receipt.merchant ?? <em>No shop name</em>}</span>
          <span className="row__meta">
            {receipt.date ? formatDay(receipt.date) : 'No date'} · {receipt.category}
          </span>
        </span>
        <span className={`row__amount${receipt.totalCents === null ? ' row__amount--none' : ''}`}>
          {amountText(receipt.totalCents, receipt.currency)}
        </span>
      </button>
    </li>
  )
}

type Loaded = { receipts: Receipt[] } | { error: string }

/** All saved receipts, newest first (the server's order), and the demo reset. */
export function ReceiptList({ onOpen, onScan }: { onOpen: (r: Receipt) => void; onScan: () => void }) {
  const latest = useLatest()
  const resetLatest = useLatest()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [reset, setReset] = useState<'idle' | 'confirm' | 'running' | 'done' | { error: string }>('idle')

  // Opening, cancelling or finishing the reset removes the button that was pressed (or disables it); when that
  // leaves focus nowhere, put it on the control now in its place: Cancel (not the destructive one) while the
  // confirm is open, else "Reset demo data". A no-op on first render and when focus is still somewhere useful.
  const heading = useRef<HTMLHeadingElement>(null)
  const resetButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const shownReset = useRef(reset)
  useEffect(() => {
    if (shownReset.current === reset) return
    shownReset.current = reset
    const active = document.activeElement
    if (reset === 'running' || (active !== null && active !== document.body)) return
    ;(reset === 'confirm' ? cancelButton : resetButton).current?.focus()
  }, [reset])

  useEffect(() => {
    void runLatest(
      latest,
      () => api.listReceipts(),
      (receipts) => setLoaded({ receipts }),
      (e) => setLoaded({ error: failure(e, "Couldn't load your receipts. Try again.") }),
    )
  }, [latest, attempt])

  // The reset has its own tracker, so a list retry pressed meanwhile can't strand it (review task-09 S1); it is
  // dropped only if the user leaves the screen. When it succeeds, every list load still in flight is made stale,
  // whether it started before the reset or during it, so the reset's list is what stays on screen.
  const runReset = () => {
    setReset('running')
    void runLatest(
      resetLatest,
      () => api.resetDemo(),
      (receipts) => {
        latest.invalidate()
        setLoaded({ receipts })
        setReset('done')
      },
      (e) => {
        setReset({ error: failure(e, 'Resetting failed. Try again.') })
        // A failed reset may have done part of its work; reload to show what the server holds now.
        setAttempt((n) => n + 1)
      },
    )
  }

  return (
    <section className="list">
      <h1 ref={heading} className="page-title" tabIndex={-1}>
        Receipts
      </h1>

      {loaded === null && <p className="muted">Loading receipts…</p>}
      {loaded && 'error' in loaded && (
        <div className="alert alert--error" role="alert">
          <p>{loaded.error}</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              // This button goes while the list reloads; move focus to the heading first so it isn't lost.
              heading.current?.focus()
              setLoaded(null)
              setAttempt((n) => n + 1)
            }}
          >
            Try again
          </button>
        </div>
      )}
      {loaded && 'receipts' in loaded && loaded.receipts.length === 0 && (
        <div className="empty">
          <p>No receipts yet — scan one.</p>
          <button type="button" className="btn btn--primary" onClick={onScan}>
            Scan a receipt
          </button>
        </div>
      )}
      {loaded && 'receipts' in loaded && loaded.receipts.length > 0 && (
        <ul className="rows slip">
          {loaded.receipts.map((r) => (
            <ReceiptRow key={r.id} receipt={r} onOpen={onOpen} />
          ))}
        </ul>
      )}
      {loaded && 'receipts' in loaded && loaded.receipts.length > 0 && (
        <p className="export">
          <a className="btn" href={api.csvUrl} download>
            Download CSV
          </a>
          <span className="muted">Every receipt, for a spreadsheet.</span>
        </p>
      )}

      <section className="reset" aria-labelledby="reset-title">
        <h2 id="reset-title" className="section-title">
          Demo data
        </h2>
        {reset === 'confirm' || reset === 'running' ? (
          <div className="confirm">
            <p>Delete every receipt and photo in this shared demo, and restore the 4 sample receipts? This can't be undone.</p>
            <div className="alert__actions">
              <button type="button" className="btn btn--danger" disabled={reset === 'running'} onClick={runReset}>
                {reset === 'running' ? 'Resetting…' : 'Yes, reset'}
              </button>
              <button
                ref={cancelButton}
                type="button"
                className="btn btn--quiet"
                disabled={reset === 'running'}
                onClick={() => setReset('idle')}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="muted">Deletes all receipts and restores the 4 sample receipts.</p>
            <button ref={resetButton} type="button" className="btn" onClick={() => setReset('confirm')}>
              Reset demo data
            </button>
          </>
        )}
        {reset === 'done' && (
          <p className="muted" role="status">
            Demo data restored.
          </p>
        )}
        {typeof reset === 'object' && (
          <p className="alert alert--error" role="alert">
            {reset.error}
          </p>
        )}
      </section>
    </section>
  )
}
