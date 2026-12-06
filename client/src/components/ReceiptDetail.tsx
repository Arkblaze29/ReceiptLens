import { useEffect, useRef, useState } from 'react'
import { formatCents } from '../../../shared/money'
import type { Receipt } from '../../../shared/types'
import { api, ApiFailure } from '../lib/api'
import { amountText, formatDay } from '../lib/display'

export interface ReceiptDetailProps {
  receipt: Receipt
  onEdit: () => void
  /** Deletes on the server; a failure is thrown back here and shown. */
  onDelete: () => Promise<void>
  onBack: () => void
}

/** One saved receipt as a slip: photo, fields, items and amounts. Edit and Delete (after a confirm). */
export function ReceiptDetail({ receipt: r, onEdit, onDelete, onBack }: ReceiptDetailProps) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [photoMissing, setPhotoMissing] = useState(false)
  // Where focus goes if the photo control disappears while it holds focus (the image's onError, review task-11 N4).
  const heading = useRef<HTMLHeadingElement>(null)
  // Opening or closing the delete confirm removes the button that was pressed; when that leaves focus nowhere,
  // put it on the control that took its place: "Keep it" (not the destructive one) or Delete. Also after a failed
  // delete, whose buttons were disabled. A no-op on first render and when focus is still somewhere useful.
  const deleteButton = useRef<HTMLButtonElement>(null)
  const keepButton = useRef<HTMLButtonElement>(null)
  const shownConfirming = useRef(confirming)
  useEffect(() => {
    if (shownConfirming.current === confirming) return
    shownConfirming.current = confirming
    const active = document.activeElement
    if (active === null || active === document.body) (confirming ? keepButton : deleteButton).current?.focus()
  }, [confirming])
  const money = (cents: number | null) => (cents === null ? '—' : formatCents(cents, r.currency))

  const remove = async () => {
    setDeleting(true)
    setError(null)
    try {
      await onDelete()
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'Deleting failed. Try again.')
      setConfirming(false)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="detail">
      <button type="button" className="link" onClick={onBack}>
        ← All receipts
      </button>
      <h1 ref={heading} className="page-title" tabIndex={-1}>
        {r.merchant ?? 'Receipt'}
      </h1>

      {r.imageId &&
        (photoMissing ? (
          <p className="muted">The photo is no longer available.</p>
        ) : (
          <details className="verify__photo">
            <summary>Show the photo</summary>
            <img
              src={api.imageUrl(r.imageId)}
              alt="The receipt photo"
              onError={(e) => {
                // The whole "Show the photo" control goes when the photo can't load; if it held focus, move focus
                // to the heading first so it isn't lost (review task-11 N4). Focus elsewhere is left alone.
                if (e.currentTarget.closest('details')?.contains(document.activeElement)) heading.current?.focus()
                setPhotoMissing(true)
              }}
            />
          </details>
        ))}

      <div className="slip">
        <dl className="facts">
          <div>
            <dt>Date</dt>
            <dd>{r.date ? formatDay(r.date) : 'No date'}</dd>
          </div>
          <div>
            <dt>Category</dt>
            <dd>{r.category}</dd>
          </div>
          <div>
            <dt>Currency</dt>
            <dd>{r.currency}</dd>
          </div>
          <div>
            <dt>Paid by</dt>
            <dd>{r.paymentMethod ?? '—'}</dd>
          </div>
        </dl>

        {r.items.length > 0 ? (
          <table className="lines">
            <caption className="sr-only">Items</caption>
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col" className="num">
                  Qty
                </th>
                <th scope="col" className="num">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((it, i) => (
                <tr key={i}>
                  <td>{it.name ?? <em>Unnamed item</em>}</td>
                  <td className="num">{it.quantity ?? ''}</td>
                  <td className="num">{money(it.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No items.</p>
        )}

        <dl className="sums">
          <div>
            <dt>Subtotal</dt>
            <dd>{money(r.subtotalCents)}</dd>
          </div>
          <div>
            <dt>Tax / GST</dt>
            <dd>{money(r.taxCents)}</dd>
          </div>
          <div className="sums__total">
            <dt>Total</dt>
            <dd>{amountText(r.totalCents, r.currency)}</dd>
          </div>
        </dl>
        {r.totalCents === null && <p className="hint">No total, so this receipt isn't counted in spending totals.</p>}
        {r.currency !== 'SGD' && <p className="hint">Not in SGD, so this receipt isn't counted in spending totals.</p>}
        {r.note && <p className="detail__note">{r.note}</p>}
      </div>

      {error && (
        <div className="alert alert--error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {confirming ? (
        <div className="confirm">
          <p>Delete this receipt{r.imageId ? ' and its photo' : ''}? This can't be undone.</p>
          <div className="alert__actions">
            <button type="button" className="btn btn--danger" disabled={deleting} onClick={() => void remove()}>
              {deleting ? 'Deleting…' : 'Yes, delete'}
            </button>
            <button ref={keepButton} type="button" className="btn btn--quiet" disabled={deleting} onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <div className="alert__actions">
          <button type="button" className="btn btn--primary" onClick={onEdit}>
            Edit
          </button>
          <button ref={deleteButton} type="button" className="btn" onClick={() => setConfirming(true)}>
            Delete
          </button>
        </div>
      )}
    </section>
  )
}
