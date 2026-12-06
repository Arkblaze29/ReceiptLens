// Screen tests for Task 9: receipts list, detail, edit, delete and the demo reset. fetch is stubbed; no server, no Gemini.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { kopi, odd, ringgit, seedFour } from './fixtures'
import { held, json, noContent, stubFetch } from './stub'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const nav = (name: 'Scan' | 'Receipts' | 'Dashboard') =>
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name }))
const heading = () => screen.getByRole('heading', { level: 1 }).textContent
const rows = () => screen.getAllByRole('button', { name: /^Open / })
const flush = () => act(() => new Promise((r) => setTimeout(r, 0)))

async function openList() {
  render(<App />)
  nav('Receipts')
  await screen.findByRole('heading', { level: 1, name: 'Receipts' })
  await flush()
}

describe('receipts list', () => {
  it('shows receipts in the order the server sends (newest first), "No total" for a blank total, and text literally', async () => {
    stubFetch({ 'GET /api/receipts': json(200, [kopi, odd, ringgit]) })
    await openList()

    const [a, b, c] = rows()
    expect(a!.textContent).toContain('Kopi Corner (Demo)')
    expect(a!.textContent).toContain('2 Dec 2026')
    expect(a!.textContent).toContain('Dining')
    expect(a!.textContent).toContain('$9.20')
    expect(b!.textContent).toContain('<b>x</b> Mart')
    expect(b!.querySelector('b')).toBeNull()
    expect(b!.textContent).toContain('No total')
    expect(b!.textContent).toContain('No date')
    expect(b!.textContent).not.toContain('$0.00')
    expect(c!.textContent).toContain('MYR 15.00')
  })

  it('offers the receipts as a CSV download once there are some', async () => {
    stubFetch({ 'GET /api/receipts': json(200, [kopi]) })
    await openList()
    const link = screen.getByRole('link', { name: 'Download CSV' }) as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/api/receipts.csv')
    expect(link.hasAttribute('download')).toBe(true)
  })

  it('empty state offers a scan', async () => {
    stubFetch({ 'GET /api/receipts': json(200, []) })
    await openList()
    expect(screen.getByText('No receipts yet — scan one.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Download CSV' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Scan a receipt' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Scan a receipt')
  })

  it('a failed load says so and can be retried', async () => {
    stubFetch({
      'GET /api/receipts': [json(500, { error: { code: 'INTERNAL', message: 'Something went wrong.' } }), json(200, [kopi])],
    })
    await openList()
    expect(screen.getByRole('alert').textContent).toContain('Something went wrong.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await flush()
    expect(rows()).toHaveLength(1)
  })
})

describe('receipt detail', () => {
  it('shows the fields, the photo and the amounts; a blank total reads "No total"', async () => {
    stubFetch({ 'GET /api/receipts': json(200, [kopi, odd]) })
    await openList()

    fireEvent.click(rows()[0]!)
    expect(heading()).toBe('Kopi Corner (Demo)')
    const photo = screen.getByRole('img', { name: 'The receipt photo' }) as HTMLImageElement
    expect(photo.getAttribute('src')).toBe(`/api/images/${kopi.imageId}`)
    const page = screen.getByRole('main').textContent!
    for (const text of ['2 Dec 2026', 'Dining', 'SGD', 'Cash', 'Kaya toast set', 'Kopi C', '$5.60', '$3.60', '$9.20', 'Fictional demo receipt']) {
      expect(page).toContain(text)
    }

    nav('Receipts')
    await flush()
    fireEvent.click(rows()[1]!)
    expect(heading()).toBe('<b>x</b> Mart')
    expect(screen.getByRole('main').textContent).toContain('No total')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('Edit opens the receipt form filled in; saving sends PUT with nulls kept and shows the updated receipt', async () => {
    const calls = stubFetch({
      'GET /api/receipts': json(200, [kopi]),
      [`PUT /api/receipts/${kopi.id}`]: json(200, { ...kopi, merchant: 'Kopi Corner Renamed' }),
    })
    await openList()
    fireEvent.click(rows()[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))

    expect(heading()).toBe('Edit receipt')
    const shop = screen.getByRole('textbox', { name: /^Shop/ }) as HTMLInputElement
    expect(shop.value).toBe('Kopi Corner (Demo)')
    fireEvent.change(shop, { target: { value: 'Kopi Corner Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await flush()

    const put = calls.find((c) => c.method === 'PUT')!
    const { id: _id, createdAt: _c, ...input } = kopi
    expect(put.body).toEqual({ ...input, merchant: 'Kopi Corner Renamed' })
    expect(heading()).toBe('Kopi Corner Renamed')
  })

  it('a failed edit save stays on the form with the server message', async () => {
    stubFetch({
      'GET /api/receipts': json(200, [kopi]),
      [`PUT /api/receipts/${kopi.id}`]: json(404, { error: { code: 'NOT_FOUND', message: 'No receipt with that id.' } }),
    })
    await openList()
    fireEvent.click(rows()[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await flush()
    expect(heading()).toBe('Edit receipt')
    expect(screen.getByRole('alert').textContent).toContain('No receipt with that id.')
  })

  it('Cancel on the edit form goes back to the unchanged receipt', async () => {
    stubFetch({ 'GET /api/receipts': json(200, [kopi]) })
    await openList()
    fireEvent.click(rows()[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByRole('textbox', { name: /^Shop/ }), { target: { value: 'Not saved' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(heading()).toBe('Kopi Corner (Demo)')
  })

  it('Delete asks first; only "Yes, delete" sends DELETE, then the list reloads', async () => {
    const calls = stubFetch({
      'GET /api/receipts': [json(200, [kopi, odd]), json(200, [odd])],
      [`DELETE /api/receipts/${kopi.id}`]: noContent(),
    })
    await openList()
    fireEvent.click(rows()[0]!)

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText(/Delete this receipt and its photo\? This can't be undone\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
    await flush()
    await flush()

    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url)).toEqual([`/api/receipts/${kopi.id}`])
    expect(heading()).toBe('Receipts')
    expect(rows()).toHaveLength(1)
    expect(rows()[0]!.textContent).toContain('<b>x</b> Mart')
  })

  it('a failed delete keeps the receipt on screen with the message', async () => {
    stubFetch({
      'GET /api/receipts': json(200, [kopi]),
      [`DELETE /api/receipts/${kopi.id}`]: json(404, { error: { code: 'NOT_FOUND', message: 'No receipt with that id.' } }),
    })
    await openList()
    fireEvent.click(rows()[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
    await flush()
    expect(heading()).toBe('Kopi Corner (Demo)')
    expect(screen.getByRole('alert').textContent).toContain('No receipt with that id.')
  })
})

describe('late results after navigation (carried from review task-08 S1)', () => {
  it("a delete that finishes after the user moved on doesn't pull them back to the list", async () => {
    const del = held()
    stubFetch({
      'GET /api/receipts': json(200, [kopi]),
      [`DELETE /api/receipts/${kopi.id}`]: del.promise,
    })
    await openList()
    fireEvent.click(rows()[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }))
    nav('Scan')

    await act(async () => {
      del.release(noContent())
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(heading()).toBe('Scan a receipt')
  })

  it("an edit save that finishes after the user moved on doesn't replace the new screen", async () => {
    const put = held()
    stubFetch({
      'GET /api/receipts': json(200, [kopi]),
      [`PUT /api/receipts/${kopi.id}`]: put.promise,
    })
    await openList()
    fireEvent.click(rows()[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    nav('Scan')

    await act(async () => {
      put.release(json(200, kopi))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(heading()).toBe('Scan a receipt')
  })

  it("a list load that finishes after a reset doesn't bring back the old receipts", async () => {
    const slowList = held()
    stubFetch({
      'GET /api/receipts': [slowList.promise],
      'POST /api/demo/reset': json(200, seedFour),
    })
    render(<App />)
    nav('Receipts')
    fireEvent.click(screen.getByRole('button', { name: 'Reset demo data' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, reset' }))
    await flush()
    expect(rows()).toHaveLength(4)

    await act(async () => {
      slowList.release(json(200, [kopi, odd]))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(rows()).toHaveLength(4)
  })
})

describe('reset demo data', () => {
  it('says what it does, asks first, then shows the 4 sample receipts', async () => {
    const calls = stubFetch({
      'GET /api/receipts': json(200, [kopi, odd, ringgit]),
      'POST /api/demo/reset': json(200, seedFour),
    })
    await openList()
    expect(screen.getByText('Deletes all receipts and restores the 4 sample receipts.')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Reset demo data' }))
    expect(calls.some((c) => c.url === '/api/demo/reset')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(calls.some((c) => c.url === '/api/demo/reset')).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Reset demo data' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, reset' }))
    await flush()

    expect(calls.filter((c) => c.url === '/api/demo/reset').map((c) => c.method)).toEqual(['POST'])
    expect(rows().map((r) => r.textContent)).toEqual(seedFour.map((r) => expect.stringContaining(r.merchant!)))
    expect(screen.getByText('Demo data restored.').getAttribute('role')).toBe('status')
  })

  it('a failed reset shows the message and keeps the list', async () => {
    stubFetch({
      'GET /api/receipts': json(200, [kopi]),
      'POST /api/demo/reset': json(500, { error: { code: 'INTERNAL', message: 'Something went wrong.' } }),
    })
    await openList()
    fireEvent.click(screen.getByRole('button', { name: 'Reset demo data' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, reset' }))
    await flush()
    expect(screen.getByRole('alert').textContent).toContain('Something went wrong.')
    expect(rows()).toHaveLength(1)
  })
})

// Pressing a button that then disappears must not leave keyboard focus nowhere (Claude Code review, Task 11).
describe('focus stays in place when a pressed button goes', () => {
  const press = (name: string) => {
    const button = screen.getByRole('button', { name })
    button.focus()
    fireEvent.click(button)
  }
  const focused = () => document.activeElement

  it('delete confirm: Delete → "Keep it", "Keep it" → Delete, and a failed delete → Delete', async () => {
    stubFetch({
      'GET /api/receipts': json(200, [kopi]),
      [`DELETE /api/receipts/${kopi.id}`]: json(404, { error: { code: 'NOT_FOUND', message: 'No receipt with that id.' } }),
    })
    await openList()
    fireEvent.click(rows()[0]!)
    press('Delete')
    expect(focused()).toBe(screen.getByRole('button', { name: 'Keep it' }))
    press('Keep it')
    expect(focused()).toBe(screen.getByRole('button', { name: 'Delete' }))
    press('Delete')
    press('Yes, delete')
    await flush()
    expect(screen.getByRole('alert').textContent).toContain('No receipt with that id.')
    expect(focused()).toBe(screen.getByRole('button', { name: 'Delete' }))
  })

  it('a photo that fails to load while "Show the photo" has focus → the receipt heading (review task-11 N4)', async () => {
    stubFetch({ 'GET /api/receipts': json(200, [kopi]) })
    await openList()
    fireEvent.click(rows()[0]!)
    const summary = screen.getByText('Show the photo')
    summary.focus()
    expect(focused()).toBe(summary)
    fireEvent.error(screen.getByAltText('The receipt photo'))
    expect(screen.getByText('The photo is no longer available.')).toBeTruthy()
    expect(focused()).toBe(screen.getByRole('heading', { level: 1, name: 'Kopi Corner (Demo)' }))
  })

  it('demo reset: open → Cancel, Cancel → "Reset demo data", and a finished reset → "Reset demo data"', async () => {
    stubFetch({ 'GET /api/receipts': json(200, [kopi]), 'POST /api/demo/reset': json(200, seedFour) })
    await openList()
    press('Reset demo data')
    expect(focused()).toBe(screen.getByRole('button', { name: 'Cancel' }))
    press('Cancel')
    expect(focused()).toBe(screen.getByRole('button', { name: 'Reset demo data' }))
    press('Reset demo data')
    press('Yes, reset')
    await flush()
    expect(screen.getByText('Demo data restored.')).toBeTruthy()
    expect(focused()).toBe(screen.getByRole('button', { name: 'Reset demo data' }))
  })

  it('list "Try again" → the Receipts heading', async () => {
    stubFetch({
      'GET /api/receipts': [json(500, { error: { code: 'INTERNAL', message: 'Something went wrong.' } }), json(200, [kopi])],
    })
    await openList()
    press('Try again')
    expect(focused()).toBe(screen.getByRole('heading', { level: 1, name: 'Receipts' }))
    await flush()
    expect(rows()).toHaveLength(1)
  })

  it('removing an item row → the next row, else the previous row, else "Add item"; bulk removal → "Add item"', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Enter a receipt by hand/ }))
    const add = screen.getByRole('button', { name: 'Add item' })
    fireEvent.click(add)
    fireEvent.click(add)
    const names = () => screen.getAllByRole('textbox', { name: 'Item' }) as HTMLInputElement[]
    names().forEach((input, i) => fireEvent.change(input, { target: { value: `Row ${i + 1}` } }))
    expect(names()).toHaveLength(3)
    press('Remove Row 1')
    expect(focused()).toBe(names()[0])
    expect(names()[0]!.value).toBe('Row 2')
    press('Remove Row 3')
    expect(focused()).toBe(names()[0])
    press('Remove Row 2')
    expect(focused()).toBe(screen.getByRole('button', { name: 'Add item' }))

    fireEvent.click(add)
    fireEvent.click(add)
    press('Remove the 2 rows with no amount')
    expect(focused()).toBe(screen.getByRole('button', { name: 'Add item' }))
  })
})

describe('a list retry during a reset (review task-09 S1)', () => {
  const fail = json(500, { error: { code: 'INTERNAL', message: 'Something went wrong.' } })
  const resetPanelSettled = () => {
    expect(screen.queryByRole('button', { name: 'Resetting…' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Reset demo data' })).toBeTruthy()
  }
  const startResetThenRetry = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Reset demo data' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, reset' }))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  }

  it("a retry that answers first doesn't strand the reset; the reset's list replaces it", async () => {
    const reset = held()
    const calls = stubFetch({ 'GET /api/receipts': [fail, json(200, [kopi])], 'POST /api/demo/reset': reset.promise })
    await openList()
    startResetThenRetry()
    await flush()
    expect(rows()).toHaveLength(1)

    await act(async () => {
      reset.release(json(200, seedFour))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['GET /api/receipts', 'POST /api/demo/reset', 'GET /api/receipts'])
    expect(rows()).toHaveLength(4)
    expect(screen.getByText('Demo data restored.').getAttribute('role')).toBe('status')
    resetPanelSettled()
  })

  it('a retry that answers after the reset finished doesn\'t bring the old list back', async () => {
    const reset = held()
    const retry = held()
    stubFetch({ 'GET /api/receipts': [fail, retry.promise], 'POST /api/demo/reset': reset.promise })
    await openList()
    startResetThenRetry()
    await act(async () => {
      reset.release(json(200, seedFour))
      await new Promise((r) => setTimeout(r, 0))
    })
    await act(async () => {
      retry.release(json(200, [kopi]))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(rows()).toHaveLength(4)
    resetPanelSettled()
  })

  it('a reset that fails after a retry shows its error, settles, and reloads the list', async () => {
    const reset = held()
    const calls = stubFetch({
      'GET /api/receipts': [fail, json(200, [kopi]), json(200, [odd])],
      'POST /api/demo/reset': reset.promise,
    })
    await openList()
    startResetThenRetry()
    await flush()
    await act(async () => {
      reset.release(json(500, { error: { code: 'INTERNAL', message: 'Reset broke.' } }))
      await new Promise((r) => setTimeout(r, 0))
    })
    await flush()
    expect(screen.getByRole('alert').textContent).toContain('Reset broke.')
    resetPanelSettled()
    expect(calls.filter((c) => c.method === 'GET')).toHaveLength(3)
    expect(rows().map((r) => r.textContent)).toEqual([expect.stringContaining('<b>x</b> Mart')])
  })
})

describe('editing a receipt with an extreme saved quantity (review task-09 S2)', () => {
  it('an unrelated change stays savable and the quantity is sent back unchanged', async () => {
    const tiny = { ...kopi, items: [{ name: 'Dust', quantity: 1e-7, unitPriceCents: null, totalCents: 100 }], totalCents: 100 }
    const calls = stubFetch({
      'GET /api/receipts': json(200, [tiny]),
      [`PUT /api/receipts/${kopi.id}`]: json(200, { ...tiny, note: 'Checked' }),
    })
    await openList()
    fireEvent.click(rows()[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByRole('textbox', { name: /^Note/ }), { target: { value: 'Checked' } })

    const save = screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement
    expect(save.disabled).toBe(false)
    fireEvent.click(save)
    await flush()
    const put = calls.find((c) => c.method === 'PUT')!.body as { items: { quantity: number }[]; note: string }
    expect(put.items[0]!.quantity).toBe(1e-7)
    expect(put.note).toBe('Checked')
  })
})
