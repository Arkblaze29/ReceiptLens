// Fictional receipts and stats for screen tests.
import type { Receipt, Stats } from '../../shared/types'

export const kopi: Receipt = {
  id: 'r-kopi',
  createdAt: '2026-12-02T01:00:00.000Z',
  merchant: 'Kopi Corner (Demo)',
  date: '2026-12-02',
  currency: 'SGD',
  items: [
    { name: 'Kaya toast set', quantity: 1, unitPriceCents: 560, totalCents: 560 },
    { name: 'Kopi C', quantity: 2, unitPriceCents: 180, totalCents: 360 },
  ],
  subtotalCents: null,
  taxCents: null,
  totalCents: 920,
  paymentMethod: 'Cash',
  category: 'Dining',
  imageId: '0b6f5a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.png',
  note: 'Fictional demo receipt',
}

/** No total, no date, a name that must render as text. */
export const odd: Receipt = {
  id: 'r-odd',
  createdAt: '2026-12-01T01:00:00.000Z',
  merchant: '<b>x</b> Mart',
  date: null,
  currency: 'SGD',
  items: [{ name: 'Thing', quantity: null, unitPriceCents: null, totalCents: 300 }],
  subtotalCents: null,
  taxCents: null,
  totalCents: null,
  paymentMethod: null,
  category: 'Other',
  imageId: null,
  note: null,
}

export const ringgit: Receipt = {
  ...kopi,
  id: 'r-myr',
  merchant: 'Kedai Contoh (Demo)',
  date: '2026-11-20',
  currency: 'MYR',
  items: [{ name: 'Teh tarik', quantity: 1, unitPriceCents: null, totalCents: 1500 }],
  totalCents: 1500,
  category: 'Dining',
  imageId: null,
  note: null,
}

export const seedFour: Receipt[] = ['Greenleaf Mart (Demo)', 'Kopi Corner (Demo)', 'Metro Cab (Demo)', 'Page Turner Books (Demo)'].map(
  (merchant, i) => ({ ...kopi, id: `seed-${i}`, merchant, imageId: null }),
)

export const stats = (over: Partial<Stats> = {}): Stats => ({
  range: 'this-month',
  totalCents: 3100,
  count: 2,
  byCategory: [
    { category: 'Groceries', totalCents: 2180 },
    { category: 'Dining', totalCents: 920 },
  ],
  topMerchants: [
    { merchant: 'Greenleaf Mart (Demo)', totalCents: 2180, count: 1 },
    { merchant: 'Kopi Corner (Demo)', totalCents: 920, count: 1 },
  ],
  recent: [kopi],
  excludedNonSgd: 0,
  missingTotal: 0,
  ...over,
})
