// Screen tests for review task-08 S1: a scan or save that finishes after the user moved on must not replace what
// they are doing now. fetch is stubbed and held open by hand; no server, no Gemini.
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'

type Held = { resolve: (r: Response) => void }
let held: Record<'scan' | 'save', Held | null>

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const scanResult = {
  imageId: '00000000-0000-4000-8000-000000000000.png',
  extraction: {
    merchant: 'Old Synthetic Scan',
    date: null,
    currency: 'SGD',
    items: [{ name: 'X', quantity: null, unitPriceCents: null, totalCents: 999 }],
    subtotalCents: null,
    taxCents: null,
    totalCents: 999,
    paymentMethod: null,
  },
  category: 'Other',
  warnings: [],
  totals: { status: 'match', note: '' },
}

const savedReceipt = {
  ...scanResult.extraction,
  merchant: 'Saved Earlier',
  id: 'r1',
  createdAt: '2026-12-03T00:00:00.000Z',
  category: 'Other',
  imageId: null,
  note: null,
}

beforeEach(() => {
  held = { scan: null, save: null }
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const kind = url === '/api/scan' ? 'scan' : url === '/api/receipts' && init?.method === 'POST' ? 'save' : null
      if (!kind) return Promise.resolve(json(404, { error: { code: 'NOT_FOUND', message: 'not stubbed' } }))
      return new Promise<Response>((resolve) => {
        held[kind] = { resolve }
      })
    }),
  )
  // jsdom has no object URLs; the scanning view only needs a string.
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function chooseFile() {
  const picker = document.querySelectorAll<HTMLInputElement>('input[type=file]')[1]
  const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'fictional.png', { type: 'image/png' })
  fireEvent.change(picker, { target: { files: [file] } })
}

const goHome = () => fireEvent.click(screen.getByRole('button', { name: 'ReceiptLens' }))
const enterByHand = () => fireEvent.click(screen.getByRole('button', { name: /Enter a receipt by hand/ }))
const shop = () => screen.getByRole('textbox', { name: /^Shop/ }) as HTMLInputElement

async function release(kind: 'scan' | 'save', body: unknown) {
  expect(held[kind]).not.toBeNull()
  await act(async () => {
    held[kind]!.resolve(json(kind === 'save' ? 201 : 200, body))
    await new Promise((r) => setTimeout(r, 0))
  })
}

describe('late results after navigation (review task-08 S1)', () => {
  it("a scan that finishes after the user started a manual receipt doesn't replace it", async () => {
    render(<App />)
    chooseFile()
    expect(screen.getByText(/Reading receipt/).getAttribute('role')).toBe('status')
    goHome()
    enterByHand()
    fireEvent.change(shop(), { target: { value: 'New manual work' } })

    await release('scan', scanResult)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Enter a receipt')
    expect(shop().value).toBe('New manual work')
  })

  it('a scan the user waits for still opens the check screen', async () => {
    render(<App />)
    chooseFile()
    await release('scan', scanResult)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Check what was read')
    expect(shop().value).toBe('Old Synthetic Scan')
  })

  it("a save that finishes after the user moved on doesn't replace the new screen", async () => {
    render(<App />)
    enterByHand()
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '9.99' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save receipt' }))
    expect(held.save).not.toBeNull()
    goHome()
    enterByHand()
    fireEvent.change(shop(), { target: { value: 'Second receipt' } })

    await release('save', savedReceipt)

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Enter a receipt')
    expect(shop().value).toBe('Second receipt')
  })

  it('a save the user waits for shows "Receipt saved"', async () => {
    render(<App />)
    enterByHand()
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '9.99' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save receipt' }))
    await release('save', savedReceipt)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Receipt saved')
  })
})

// Task 11 (carried from task-09): a view change moves focus to the new view's heading, so keyboard and
// screen-reader users land at the top of what they asked for instead of on a button that may be gone.
describe('focus on navigation', () => {
  const h1 = () => screen.getByRole('heading', { level: 1 })

  it("doesn't move focus on first load, even under StrictMode's double effect run", () => {
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
    expect(document.activeElement).toBe(document.body)
  })

  it.each(['Receipts', 'Dashboard'])('moves focus to the %s heading after its tab is pressed', (tab) => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: tab }))
    expect(h1().textContent).toBe(tab)
    expect(document.activeElement).toBe(h1())
  })

  it('moves focus to the heading when the user goes back to the start', () => {
    render(<App />)
    enterByHand()
    goHome()
    expect(h1().textContent).toBe('Scan a receipt')
    expect(document.activeElement).toBe(h1())
  })

  it('moves focus to the check screen heading when a scan finishes', async () => {
    render(<App />)
    chooseFile()
    // The reading screen has no heading; focus goes to the main region, whose status line is announced.
    expect(document.activeElement).toBe(screen.getByRole('main'))
    await release('scan', scanResult)
    expect(h1().textContent).toBe('Check what was read')
    expect(document.activeElement).toBe(h1())
  })

  it('leaves focus on a control the user moved to while the scan was reading', async () => {
    render(<App />)
    chooseFile()
    const dashboardTab = within(screen.getByRole('navigation')).getByRole('button', { name: 'Dashboard' })
    dashboardTab.focus()
    await release('scan', scanResult)
    expect(h1().textContent).toBe('Check what was read')
    expect(document.activeElement).toBe(dashboardTab)
    // Focus didn't move, so a live region says the result is ready.
    expect(screen.getByText('Receipt read. Check what was read.').getAttribute('role')).toBe('status')
    // Moving on clears it, so a later screen doesn't keep an old message.
    goHome()
    expect(screen.queryByText('Receipt read. Check what was read.')).toBeNull()
  })

  it('says only "Scanning failed." when a failed scan leaves focus where the user moved it (the alert has the message)', async () => {
    render(<App />)
    chooseFile()
    within(screen.getByRole('navigation')).getByRole('button', { name: 'Dashboard' }).focus()
    await act(async () => {
      held.scan!.resolve(json(422, { error: { code: 'UNREADABLE', message: 'Synthetic unreadable photo.' } }))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(screen.getByText('Scanning failed.').getAttribute('role')).toBe('status')
    expect(screen.getByRole('alert').textContent).toContain('Synthetic unreadable photo.')
  })

  it('keeps focus in the form after "Save without the photo"', async () => {
    render(<App />)
    chooseFile()
    await release('scan', scanResult)
    fireEvent.click(screen.getByRole('button', { name: 'Save receipt' }))
    await act(async () => {
      held.save!.resolve(json(409, { error: { code: 'IMAGE_IN_USE', message: 'Synthetic conflict' } }))
      await new Promise((r) => setTimeout(r, 0))
    })
    const withoutPhoto = screen.getByRole('button', { name: 'Save without the photo' })
    withoutPhoto.focus()
    fireEvent.click(withoutPhoto)
    expect(screen.queryByRole('button', { name: 'Save without the photo' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save receipt' }))
  })

  it('moves focus to the marked field after "Save without the photo" when the draft is invalid (review task-11 N3)', async () => {
    render(<App />)
    chooseFile()
    await release('scan', scanResult)
    fireEvent.click(screen.getByRole('button', { name: 'Save receipt' }))
    await act(async () => {
      held.save!.resolve(json(409, { error: { code: 'IMAGE_IN_USE', message: 'Synthetic conflict' } }))
      await new Promise((r) => setTimeout(r, 0))
    })
    const amount = screen.getByRole('textbox', { name: 'Amount' })
    fireEvent.change(amount, { target: { value: 'not money' } })
    expect((screen.getByRole('button', { name: 'Save receipt' }) as HTMLButtonElement).disabled).toBe(true)
    const withoutPhoto = screen.getByRole('button', { name: 'Save without the photo' })
    withoutPhoto.focus()
    fireEvent.click(withoutPhoto)
    expect(screen.queryByRole('button', { name: 'Save without the photo' })).toBeNull()
    expect(document.activeElement).toBe(amount)
  })

  it("doesn't take focus away from the form when a save fails", async () => {
    render(<App />)
    enterByHand()
    const save = screen.getByRole('button', { name: 'Save receipt' })
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '9.99' } })
    save.focus()
    fireEvent.click(save)
    // A browser drops focus from the disabled Save button; make that explicit rather than rely on jsdom doing it.
    save.blur()
    expect(document.activeElement).toBe(document.body)
    await act(async () => {
      held.save!.resolve(json(500, { error: { code: 'INTERNAL', message: 'Synthetic failure' } }))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(h1().textContent).toBe('Enter a receipt')
    expect(document.activeElement).toBe(save)
  })

  it('leaves focus in a field the user moved to while the save was pending (review task-11 N2)', async () => {
    render(<App />)
    enterByHand()
    const save = screen.getByRole('button', { name: 'Save receipt' })
    fireEvent.change(screen.getByRole('textbox', { name: 'Amount' }), { target: { value: '9.99' } })
    save.focus()
    fireEvent.click(save)
    shop().focus()
    fireEvent.change(shop(), { target: { value: 'Edited while saving' } })
    await act(async () => {
      held.save!.resolve(json(500, { error: { code: 'INTERNAL', message: 'Synthetic failure' } }))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(screen.getByRole('alert').textContent).toContain('Synthetic failure')
    expect(document.activeElement).toBe(shop())
    expect(shop().value).toBe('Edited while saving')
  })

  it('moves focus to "Try again" when a scan fails', async () => {
    render(<App />)
    chooseFile()
    await act(async () => {
      held.scan!.resolve(json(422, { error: { code: 'UNREADABLE', message: 'Synthetic unreadable photo.' } }))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(screen.getByRole('alert').textContent).toContain('Synthetic unreadable photo.')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }))
  })
})
