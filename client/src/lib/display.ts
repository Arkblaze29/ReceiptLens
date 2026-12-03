// Display text for the receipts list, detail and dashboard. Money stays integer cents until formatCents.
import { formatCents } from '../../../shared/money'
import type { Stats } from '../../../shared/types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-12-03" → "3 Dec 2026", read from the string itself so no time zone can shift the day. Anything else is shown as is. */
export function formatDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined
  return m && month ? `${Number(m[3])} ${month} ${m[1]}` : iso
}

/** A receipt amount in its own currency; a blank total is "No total", never $0.00. */
export const amountText = (cents: number | null, currency: string): string =>
  cents === null ? 'No total' : formatCents(cents, currency)

/** Bar length as a percentage of the largest category; negative or zero amounts draw no bar. Display only. */
export function barPercent(cents: number, maxCents: number): number {
  if (maxCents <= 0 || cents <= 0) return 0
  return Math.min(100, (cents / maxCents) * 100)
}

export const receiptsCount = (n: number) => `${n} ${n === 1 ? 'receipt' : 'receipts'}`

/** Why receipts in range are missing from the sums (plan Task 7: each receipt is in exactly one bucket). */
export function uncountedNotes({ excludedNonSgd, missingTotal }: Pick<Stats, 'excludedNonSgd' | 'missingTotal'>): string[] {
  const notes: string[] = []
  if (excludedNonSgd > 0) {
    notes.push(
      excludedNonSgd === 1
        ? "1 receipt in another currency isn't counted. Amounts are never converted to SGD."
        : `${excludedNonSgd} receipts in other currencies aren't counted. Amounts are never converted to SGD.`,
    )
  }
  if (missingTotal > 0) {
    notes.push(
      missingTotal === 1 ? "1 receipt has no total and isn't counted." : `${missingTotal} receipts have no total and aren't counted.`,
    )
  }
  return notes
}
