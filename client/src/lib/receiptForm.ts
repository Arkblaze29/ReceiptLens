// The verify/edit form's state and rules (plan "Field rules"). Inputs are kept as typed text; checkDraft turns
// them into a ReceiptInput only when every field is valid. Money never goes through floats: shared/money parses it.
import type { Category } from '../../../shared/categories'
import { parseMoneyInput, parseOptionalMoneyInput } from '../../../shared/money'
import { checkTotals } from '../../../shared/totals'
import type { LineItem, Receipt, ReceiptInput, ScanResult, TotalsCheck } from '../../../shared/types'

export const MAX_ITEMS = 200
const MAX_TEXT = 200
const MAX_NOTE = 1000

export interface ItemDraft {
  key: string
  name: string
  quantity: string
  unitPrice: string
  total: string
}

export interface ReceiptDraft {
  merchant: string
  date: string
  /** '' until chosen: a scan with an unclear currency leaves it blank (Shang, 3 Dec). */
  currency: string
  category: Category
  paymentMethod: string
  note: string
  subtotal: string
  tax: string
  total: string
  items: ItemDraft[]
  imageId: string | null
}

/** Field path → message, e.g. "currency", "items.2.total". */
export type DraftErrors = Partial<Record<string, string>>

export interface DraftCheck {
  errors: DraftErrors
  /** Only when there are no errors. */
  input: ReceiptInput | null
  /** Live reconciliation of what is valid so far. */
  totals: TotalsCheck
  blankTotal: boolean
}

let nextKey = 0
export const blankItem = (): ItemDraft => ({ key: `item-${++nextKey}`, name: '', quantity: '', unitPrice: '', total: '' })

/** Cents as an editable amount: 1234 → "12.34", -50 → "-0.50", null → "". No symbol, no grouping. */
export function centsText(cents: number | null): string {
  if (cents === null) return ''
  const abs = Math.abs(cents)
  return `${cents < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

/**
 * A quantity as plain decimal text the form accepts back unchanged: 1e-7 → "0.0000001", 1e21 → "1000000000000000000000"
 * (review task-09 S2). Only moves the decimal point in the shortest form String() gives, so Number(text) === q.
 */
export function quantityText(q: number): string {
  const s = String(q)
  const m = /^(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(s)
  if (!m) return s
  const [, whole, frac = '', exp] = m as unknown as [string, string, string | undefined, string]
  const digits = whole + frac
  const point = whole.length + Number(exp)
  // String() uses exponents only below 1e-6 or from 1e21, so the point always falls outside the digits.
  return point <= 0 ? `0.${'0'.repeat(-point)}${digits}` : digits + '0'.repeat(point - digits.length)
}

const itemDrafts = (items: LineItem[]): ItemDraft[] =>
  items.map((i) => ({
    ...blankItem(),
    name: i.name ?? '',
    quantity: i.quantity === null ? '' : quantityText(i.quantity),
    unitPrice: centsText(i.unitPriceCents),
    total: centsText(i.totalCents),
  }))

export function draftFromScan(scan: ScanResult): ReceiptDraft {
  const e = scan.extraction
  return {
    merchant: e.merchant ?? '',
    date: e.date ?? '',
    currency: e.currency ?? '',
    category: scan.suggestedCategory,
    paymentMethod: e.paymentMethod ?? '',
    note: '',
    subtotal: centsText(e.subtotalCents),
    tax: centsText(e.taxCents),
    total: centsText(e.totalCents),
    items: itemDrafts(e.items),
    imageId: scan.imageId,
  }
}

/** For editing a saved receipt: what was stored, including its category, note and photo. */
export function draftFromReceipt(r: Receipt): ReceiptDraft {
  return {
    merchant: r.merchant ?? '',
    date: r.date ?? '',
    currency: r.currency,
    category: r.category,
    paymentMethod: r.paymentMethod ?? '',
    note: r.note ?? '',
    subtotal: centsText(r.subtotalCents),
    tax: centsText(r.taxCents),
    total: centsText(r.totalCents),
    items: itemDrafts(r.items),
    imageId: r.imageId,
  }
}

/** For "Enter manually": SGD, Other, no photo, one row to fill in. */
export const emptyDraft = (): ReceiptDraft => ({
  merchant: '', date: '', currency: 'SGD', category: 'Other', paymentMethod: '', note: '',
  subtotal: '', tax: '', total: '', items: [blankItem()], imageId: null,
})

function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) === s
}

export function checkDraft(d: ReceiptDraft): DraftCheck {
  const errors: DraftErrors = {}

  const text = (key: string, value: string, max: number): string | null => {
    const t = value.trim()
    if (t.length > max) errors[key] = `Keep it under ${max} characters`
    return t || null
  }
  const optionalMoney = (key: string, value: string): number | null => {
    const r = parseOptionalMoneyInput(value)
    if (!r.ok) errors[key] = r.message
    return r.ok ? r.cents : null
  }

  const merchant = text('merchant', d.merchant, MAX_TEXT)
  const paymentMethod = text('paymentMethod', d.paymentMethod, MAX_TEXT)
  const note = text('note', d.note, MAX_NOTE)

  const date = d.date.trim() || null
  if (date !== null && !isRealDate(date)) errors.date = 'Enter a real date'

  const currency = d.currency.trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(currency)) errors.currency = "Choose the receipt's currency"

  const subtotalCents = optionalMoney('subtotal', d.subtotal)
  const taxCents = optionalMoney('tax', d.tax)
  const totalCents = optionalMoney('total', d.total)

  if (d.items.length > MAX_ITEMS) errors.items = `A receipt can have at most ${MAX_ITEMS} items`
  const items: LineItem[] = d.items.map((it, i) => {
    const name = text(`items.${i}.name`, it.name, MAX_TEXT)
    let quantity: number | null = null
    if (it.quantity.trim() !== '') {
      const q = /^\d+(\.\d+)?$/.test(it.quantity.trim()) ? Number(it.quantity) : NaN
      // Finite too: 400 nines parse to Infinity, which JSON would silently send as null.
      if (!(Number.isFinite(q) && q > 0)) errors[`items.${i}.quantity`] = 'Enter a number above 0'
      else quantity = q
    }
    const unitPriceCents = optionalMoney(`items.${i}.unitPrice`, it.unitPrice)
    const total = parseMoneyInput(it.total)
    if (!total.ok) errors[`items.${i}.total`] = total.message
    return { name, quantity, unitPriceCents, totalCents: total.ok ? total.cents : null }
  })

  const valid = Object.keys(errors).length === 0
  return {
    errors,
    input: valid
      ? {
          merchant, date, currency, items, subtotalCents, taxCents, totalCents, paymentMethod,
          category: d.category, imageId: d.imageId, note,
        }
      : null,
    totals: checkTotals(items, subtotalCents, taxCents, totalCents, /^[A-Z]{3}$/.test(currency) ? currency : null),
    blankTotal: d.total.trim() === '',
  }
}

/** Drops rows with a blank amount (e.g. unpriced option lines on a café receipt). A typed amount, even an invalid one, stays for the user to fix. */
export function withoutUnpricedItems(d: ReceiptDraft): ReceiptDraft {
  return { ...d, items: d.items.filter((it) => it.total.trim() !== '') }
}

/** Identical scan warnings shown once with a count, in first-seen order. */
export function groupWarnings(warnings: string[]): string[] {
  const counts = new Map<string, number>()
  for (const w of warnings) counts.set(w, (counts.get(w) ?? 0) + 1)
  return [...counts].map(([w, n]) => (n > 1 ? `${w} (×${n})` : w))
}
