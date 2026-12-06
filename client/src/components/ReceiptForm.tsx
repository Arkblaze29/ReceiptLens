import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { CATEGORIES } from '../../../shared/categories'
import type { ReceiptInput } from '../../../shared/types'
import { ApiFailure } from '../lib/api'
import { blankItem, checkDraft, groupWarnings, withoutUnpricedItems, type ItemDraft, type ReceiptDraft } from '../lib/receiptForm'

const COMMON_CURRENCIES = ['SGD', 'MYR', 'USD', 'EUR', 'GBP', 'AUD', 'JPY', 'CNY', 'IDR', 'THB']

interface FieldProps {
  label: string
  error?: string
  optional?: boolean
  className?: string
  children: (id: string, describedBy: string | undefined) => ReactNode
}

/** A labelled input. A field with a problem is marked with a highlighter stroke and its message. */
function Field({ label, error, optional, className = '', children }: FieldProps) {
  const id = useId()
  const errId = error ? `${id}-error` : undefined
  return (
    <div className={`field ${error ? 'field--attention' : ''} ${className}`}>
      <label htmlFor={id}>
        {label}
        {optional && <span className="field__optional"> (optional)</span>}
      </label>
      {children(id, errId)}
      {error && (
        <span id={errId} className="field__error">
          {error}
        </span>
      )}
    </div>
  )
}

export interface ReceiptFormProps {
  initial: ReceiptDraft
  /** Notes from the scan, shown above the form. */
  warnings?: string[]
  photoUrl?: string | null
  submitLabel: string
  onSave: (input: ReceiptInput) => Promise<void>
  onCancel: () => void
}

/** The verify form after a scan, and the edit form for a saved receipt (Task 9). */
export function ReceiptForm({ initial, warnings = [], photoUrl, submitLabel, onSave, onCancel }: ReceiptFormProps) {
  const [draft, setDraft] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<ApiFailure | null>(null)
  // The Save button is disabled while saving, so the browser drops its focus; after a failed save, give it back
  // so keyboard users stay in the form (the error itself is announced by role="alert"). Only when focus was lost
  // or is still on Save: a field the user moved to while waiting keeps it (review task-11 N2).
  const submitButton = useRef<HTMLButtonElement>(null)
  const addItemButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!saveError || saving) return
    const active = document.activeElement
    if (active === null || active === document.body || active === submitButton.current) submitButton.current?.focus()
  }, [saveError, saving])
  const check = checkDraft(draft)
  const { errors, totals } = check
  const unpriced = draft.items.filter((it) => it.total.trim() === '').length

  const set = <K extends keyof ReceiptDraft>(key: K, value: ReceiptDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const setItem = (i: number, key: keyof ItemDraft, value: string) =>
    setDraft((d) => ({ ...d, items: d.items.map((it, j) => (j === i ? { ...it, [key]: value } : it)) }))

  const save = async () => {
    if (!check.input) return
    setSaving(true)
    setSaveError(null)
    try {
      await onSave(check.input)
    } catch (e) {
      setSaveError(e instanceof ApiFailure ? e : new ApiFailure('UNKNOWN', 'Saving failed. Try again.'))
    } finally {
      setSaving(false)
    }
  }

  // The photo can't be used (already saved with another receipt, or removed by a demo reset).
  const photoProblem =
    saveError !== null &&
    (saveError.code === 'IMAGE_IN_USE' || (saveError.code === 'VALIDATION_ERROR' && saveError.message.startsWith('imageId:')))

  const money = (key: 'subtotal' | 'tax' | 'total', label: string) => (
    <Field label={label} optional error={errors[key]} className="field--money">
      {(id, d) => (
        <input id={id} aria-describedby={d} inputMode="decimal" value={draft[key]} onChange={(e) => set(key, e.target.value)} />
      )}
    </Field>
  )

  return (
    <form
      className="verify"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      {photoUrl && (
        <details className="verify__photo">
          <summary>Compare with the photo</summary>
          <img src={photoUrl} alt="The scanned receipt" />
        </details>
      )}

      {warnings.length > 0 && (
        <div className="alert alert--warn" role="status">
          <p>Check these before saving:</p>
          <ul>
            {groupWarnings(warnings).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="slip">
        <Field label="Shop" optional error={errors.merchant} className="field--merchant">
          {(id, d) => (
            <input id={id} aria-describedby={d} maxLength={200} value={draft.merchant} onChange={(e) => set('merchant', e.target.value)} />
          )}
        </Field>

        <div className="slip__meta">
          <Field label="Date" optional error={errors.date}>
            {(id, d) => <input id={id} aria-describedby={d} type="date" value={draft.date} onChange={(e) => set('date', e.target.value)} />}
          </Field>
          <Field label="Currency" error={errors.currency}>
            {(id, d) => (
              <>
                <input
                  id={id}
                  aria-describedby={d}
                  list={`${id}-codes`}
                  maxLength={3}
                  autoCapitalize="characters"
                  placeholder="SGD"
                  value={draft.currency}
                  onChange={(e) => set('currency', e.target.value.toUpperCase())}
                />
                <datalist id={`${id}-codes`}>
                  {COMMON_CURRENCIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <Field label="Category">
            {(id) => (
              <select id={id} value={draft.category} onChange={(e) => set('category', e.target.value as ReceiptDraft['category'])}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Paid by" optional error={errors.paymentMethod}>
            {(id, d) => (
              <input
                id={id}
                aria-describedby={d}
                maxLength={200}
                placeholder="Cash, NETS, VISA"
                value={draft.paymentMethod}
                onChange={(e) => set('paymentMethod', e.target.value)}
              />
            )}
          </Field>
        </div>

        <fieldset className="items">
          <legend>Items</legend>
          {errors.items && <p className="field__error">{errors.items}</p>}
          {unpriced > 1 && (
            <button
              type="button"
              className="btn btn--quiet"
              onClick={() => {
                // This button goes with the rows; move focus to "Add item" first so it isn't lost.
                addItemButton.current?.focus()
                setDraft(withoutUnpricedItems)
              }}
            >
              Remove the {unpriced} rows with no amount
            </button>
          )}
          {draft.items.length === 0 && <p className="items__empty">No items. Add one, or save with just the total.</p>}
          {draft.items.map((it, i) => (
            <div className="item" key={it.key}>
              <Field label="Item" error={errors[`items.${i}.name`]} className="item__name">
                {(id, d) => (
                  <input id={id} aria-describedby={d} maxLength={200} value={it.name} onChange={(e) => setItem(i, 'name', e.target.value)} />
                )}
              </Field>
              <Field label="Qty" error={errors[`items.${i}.quantity`]} className="item__qty">
                {(id, d) => (
                  <input id={id} aria-describedby={d} inputMode="decimal" value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} />
                )}
              </Field>
              <Field label="Each" error={errors[`items.${i}.unitPrice`]} className="field--money">
                {(id, d) => (
                  <input id={id} aria-describedby={d} inputMode="decimal" value={it.unitPrice} onChange={(e) => setItem(i, 'unitPrice', e.target.value)} />
                )}
              </Field>
              <Field label="Amount" error={errors[`items.${i}.total`]} className="field--money">
                {(id, d) => (
                  <input id={id} aria-describedby={d} inputMode="decimal" value={it.total} onChange={(e) => setItem(i, 'total', e.target.value)} />
                )}
              </Field>
              <button
                type="button"
                className="item__remove"
                aria-label={`Remove ${it.name || `item ${i + 1}`}`}
                onClick={(e) => {
                  // The row goes with this button; move focus first so it isn't lost: to the next row's first
                  // field, else the previous row's, else "Add item".
                  const row = e.currentTarget.closest('.item')
                  const next = [row?.nextElementSibling, row?.previousElementSibling].find((el) => el?.matches('.item'))
                  ;(next?.querySelector<HTMLElement>('input') ?? addItemButton.current)?.focus()
                  setDraft((d) => ({ ...d, items: d.items.filter((_, j) => j !== i) }))
                }}
              >
                Remove
              </button>
            </div>
          ))}
          <button
            ref={addItemButton}
            type="button"
            className="btn btn--quiet"
            onClick={() => setDraft((d) => ({ ...d, items: [...d.items, blankItem()] }))}
          >
            Add item
          </button>
          <p className="items__tip">Each row needs only an amount. Discounts and rounding down are negative, like -2.00.</p>
        </fieldset>

        <div className="slip__totals">
          {money('subtotal', 'Subtotal')}
          {money('tax', 'Tax / GST')}
          {money('total', 'Total')}
        </div>
        {check.blankTotal && <p className="hint">Total left blank — this receipt won't count towards spending totals.</p>}

        <p className={`totals totals--${totals.status}`} role="status">
          {totals.status === 'match' && 'Adds up. '}
          {totals.status === 'mismatch' && "Doesn't add up. "}
          {totals.note}
        </p>

        <Field label="Note" optional error={errors.note}>
          {(id, d) => (
            <textarea id={id} aria-describedby={d} maxLength={1000} rows={2} value={draft.note} onChange={(e) => set('note', e.target.value)} />
          )}
        </Field>
      </div>

      {saveError && (
        <div className="alert alert--error" role="alert">
          <p>
            {saveError.code === 'IMAGE_IN_USE'
              ? 'This photo is already saved with another receipt.'
              : photoProblem
                ? 'The scanned photo is no longer on the server (the demo may have been reset).'
                : saveError.message}
          </p>
          {photoProblem && draft.imageId && (
            <button
              type="button"
              className="btn"
              onClick={(e) => {
                set('imageId', null)
                // This button disappears once the photo is dropped; move focus first so it isn't lost: to Save, or,
                // when Save is disabled by an invalid draft, to the first marked field (else the first input).
                const form = e.currentTarget.form
                const target = check.input
                  ? submitButton.current
                  : (form?.querySelector<HTMLElement>('[aria-describedby]') ?? form?.querySelector<HTMLElement>('input'))
                target?.focus()
              }}
            >
              Save without the photo
            </button>
          )}
        </div>
      )}

      <div className="savebar">
        <button ref={submitButton} type="submit" className="btn btn--primary" disabled={!check.input || saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
        <button type="button" className="btn btn--quiet" onClick={onCancel}>
          Cancel
        </button>
        {!check.input && <span className="savebar__why">Fix the marked fields to save.</span>}
      </div>
    </form>
  )
}
