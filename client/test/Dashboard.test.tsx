// Screen tests for the Task 9 dashboard. fetch is stubbed; no server, no Gemini.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { kopi, odd, stats } from './fixtures'
import { held, json, stubFetch } from './stub'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const flush = () => act(() => new Promise((r) => setTimeout(r, 0)))
const main = () => screen.getByRole('main').textContent!
const rangeButton = (name: string) => within(screen.getByRole('group', { name: 'Period' })).getByRole('button', { name })

async function openDashboard() {
  render(<App />)
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: 'Dashboard' }))
  await flush()
}

describe('dashboard', () => {
  it('asks for this month explicitly and shows the total, category bars, top merchants and recent receipts', async () => {
    const calls = stubFetch({ 'GET /api/stats?range=this-month': json(200, stats()) })
    await openDashboard()

    expect(calls.map((c) => c.url)).toEqual(['/api/stats?range=this-month'])
    expect(rangeButton('This month').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('$31.00')).toBeTruthy()
    expect(main()).toContain('2 receipts')

    const bars = within(screen.getByRole('list', { name: 'Spending by category' })).getAllByRole('listitem')
    expect(bars.map((b) => b.textContent)).toEqual([expect.stringContaining('Groceries'), expect.stringContaining('Dining')])
    expect(bars[0]!.textContent).toContain('$21.80')
    const fill = (b: HTMLElement) => (b.querySelector('.bars__fill') as HTMLElement).style.width
    expect(fill(bars[0]!)).toBe('100%')
    expect(Number.parseFloat(fill(bars[1]!))).toBeCloseTo((920 / 2180) * 100, 3)

    const merchants = within(screen.getByRole('list', { name: 'Top shops' })).getAllByRole('listitem')
    expect(merchants[0]!.textContent).toContain('Greenleaf Mart (Demo)')
    expect(merchants[0]!.textContent).toContain('$21.80')

    expect(screen.getByRole('button', { name: 'Open Kopi Corner (Demo)' })).toBeTruthy()
    expect(main()).not.toContain('not counted')
    expect(main()).not.toContain("isn't counted")
  })

  it('each period sends its own explicit range', async () => {
    const calls = stubFetch({
      'GET /api/stats?range=this-month': json(200, stats()),
      'GET /api/stats?range=last-month': json(200, stats({ range: 'last-month', totalCents: 500 })),
      'GET /api/stats?range=all': json(200, stats({ range: 'all', totalCents: 9900 })),
    })
    await openDashboard()
    fireEvent.click(rangeButton('Last month'))
    await flush()
    expect(screen.getByText('$5.00')).toBeTruthy()
    expect(rangeButton('Last month').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(rangeButton('All time'))
    await flush()
    expect(screen.getByText('$99.00')).toBeTruthy()
    expect(calls.map((c) => c.url)).toEqual([
      '/api/stats?range=this-month',
      '/api/stats?range=last-month',
      '/api/stats?range=all',
    ])
  })

  it('says why receipts are missing from the totals: other currencies and no total', async () => {
    stubFetch({
      'GET /api/stats?range=this-month': json(200, stats({ count: 5, excludedNonSgd: 1, missingTotal: 2, recent: [kopi, odd] })),
    })
    await openDashboard()
    expect(main()).toContain("1 receipt in another currency isn't counted. Amounts are never converted to SGD.")
    expect(main()).toContain("2 receipts have no total and aren't counted.")
    // A recent receipt with no total reads "No total", not $0.00.
    expect(screen.getByRole('button', { name: 'Open <b>x</b> Mart' }).textContent).toContain('No total')
  })

  it('empty state names the period', async () => {
    const empty = { totalCents: 0, count: 0, byCategory: [], topMerchants: [], recent: [] }
    stubFetch({
      'GET /api/stats?range=this-month': json(200, stats(empty)),
      'GET /api/stats?range=last-month': json(200, stats({ ...empty, range: 'last-month' })),
      'GET /api/stats?range=all': json(200, stats({ ...empty, range: 'all' })),
    })
    await openDashboard()
    expect(main()).toContain('No receipts this month.')
    fireEvent.click(rangeButton('Last month'))
    await flush()
    expect(main()).toContain('No receipts last month.')
    fireEvent.click(rangeButton('All time'))
    await flush()
    expect(main()).toContain('No receipts yet — scan one.')
    expect(screen.queryByRole('list', { name: 'Spending by category' })).toBeNull()
  })

  it("a slow answer for the previous period doesn't replace the period now chosen", async () => {
    const slow = held()
    stubFetch({
      'GET /api/stats?range=this-month': slow.promise,
      'GET /api/stats?range=last-month': json(200, stats({ range: 'last-month', totalCents: 500 })),
    })
    await openDashboard()
    fireEvent.click(rangeButton('Last month'))
    await flush()
    expect(screen.getByText('$5.00')).toBeTruthy()

    await act(async () => {
      slow.release(json(200, stats({ totalCents: 777700 })))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(screen.getByText('$5.00')).toBeTruthy()
    expect(main()).not.toContain('$7,777.00')
  })

  it("while a new period loads, the previous period's figures aren't shown under its label", async () => {
    const slow = held()
    stubFetch({
      'GET /api/stats?range=this-month': json(200, stats()),
      'GET /api/stats?range=last-month': slow.promise,
    })
    await openDashboard()
    expect(screen.getByText('$31.00')).toBeTruthy()
    fireEvent.click(rangeButton('Last month'))
    await flush()
    expect(main()).toContain('Loading…')
    expect(main()).not.toContain('$31.00')
    expect(main()).not.toContain('Spent last month')
  })

  it('a failed load says so and can be retried', async () => {
    stubFetch({
      'GET /api/stats?range=this-month': [json(503, { error: { code: 'X', message: 'Try later.' } }), json(200, stats())],
    })
    await openDashboard()
    expect(screen.getByRole('alert').textContent).toContain('Try later.')
    const retry = screen.getByRole('button', { name: 'Try again' })
    retry.focus()
    fireEvent.click(retry)
    // The button goes while the dashboard reloads; keyboard focus moves to the heading, not the top of the page.
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'Dashboard' }))
    await flush()
    expect(screen.getByText('$31.00')).toBeTruthy()
  })

  it('a recent receipt opens its detail', async () => {
    stubFetch({ 'GET /api/stats?range=this-month': json(200, stats()) })
    await openDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Open Kopi Corner (Demo)' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Kopi Corner (Demo)')
  })
})
