import { useEffect, useRef, useState } from 'react'
import type { Receipt, ReceiptInput, ScanResult } from '../../shared/types'
import { formatCents } from '../../shared/money'
import { Dashboard } from './components/Dashboard'
import { DemoNotice } from './components/DemoNotice'
import { ReceiptDetail } from './components/ReceiptDetail'
import { ReceiptForm } from './components/ReceiptForm'
import { ReceiptList } from './components/ReceiptList'
import { Upload } from './components/Upload'
import { api, ApiFailure } from './lib/api'
import { createLatest, runLatest } from './lib/latest'
import { draftFromReceipt, draftFromScan, emptyDraft } from './lib/receiptForm'

type View =
  | { name: 'start' }
  | { name: 'scanning'; file: File; preview: string }
  | { name: 'failed'; file: File; preview: string; message: string }
  | { name: 'verify'; scan: ScanResult; preview: string }
  | { name: 'manual' }
  | { name: 'saved'; receipt: Receipt }
  | { name: 'receipts' }
  | { name: 'detail'; receipt: Receipt }
  | { name: 'edit'; receipt: Receipt }
  | { name: 'dashboard' }

type Tab = 'scan' | 'receipts' | 'dashboard'
const TABS: { tab: Tab; label: string; view: View }[] = [
  { tab: 'scan', label: 'Scan', view: { name: 'start' } },
  { tab: 'receipts', label: 'Receipts', view: { name: 'receipts' } },
  { tab: 'dashboard', label: 'Dashboard', view: { name: 'dashboard' } },
]
const tabOf = (v: View): Tab =>
  v.name === 'dashboard' ? 'dashboard' : v.name === 'receipts' || v.name === 'detail' || v.name === 'edit' ? 'receipts' : 'scan'

export default function App() {
  const [view, setView] = useState<View>({ name: 'start' })
  // Only the newest scan or save may change the screen; navigating makes pending ones stale (review task-08 S1).
  const [latest] = useState(createLatest)
  const go = (next: View) => {
    latest.invalidate()
    setAnnouncement('')
    setView(next)
  }
  // One local preview URL at a time: the previous one is released when another photo is chosen.
  const localPreview = useRef<{ file: File; url: string } | null>(null)
  const previewOf = (f: File) => {
    if (localPreview.current?.file !== f) {
      if (localPreview.current) URL.revokeObjectURL(localPreview.current.url)
      localPreview.current = { file: f, url: URL.createObjectURL(f) }
    }
    return localPreview.current.url
  }

  const mainRef = useRef<HTMLElement>(null)
  // True when the user has put focus somewhere other than the reading screen (<main>), e.g. on a tab.
  const focusMovedAway = () => {
    const active = document.activeElement
    return active !== null && active !== document.body && active !== mainRef.current
  }
  // The view a scan result opened, so the focus effect can tell it from one the user asked for.
  const scanResultView = useRef<View | null>(null)
  // Said by a screen-reader-only live region when a scan result leaves focus where the user moved it, so they
  // still learn the result is ready; empty otherwise, so a focused heading isn't announced twice. Cleared when the
  // user moves on (go, or a save), so later screens don't keep an old message.
  const [announcement, setAnnouncement] = useState('')
  const showScanResult = (next: View, said: string) => {
    scanResultView.current = next
    setAnnouncement(focusMovedAway() ? said : '')
    setView(next)
  }

  const scan = (f: File) => {
    const preview = previewOf(f)
    setAnnouncement('')
    setView({ name: 'scanning', file: f, preview })
    return runLatest(
      latest,
      () => api.scan(f),
      (result) =>
        showScanResult(
          { name: 'verify', scan: result, preview: api.imageUrl(result.imageId) },
          'Receipt read. Check what was read.',
        ),
      (e) => {
        const message = e instanceof ApiFailure ? e.message : 'Scanning failed. Try again.'
        // The failed view's role="alert" already reads out the message; the live region only says what happened.
        showScanResult({ name: 'failed', file: f, preview, message }, 'Scanning failed.')
      },
    )
  }

  // A save error is thrown back to the form, which shows it; success moves on only if the user is still here.
  const saved = async (input: ReceiptInput) => {
    const token = latest.begin()
    const receipt = await api.createReceipt(input)
    if (latest.isCurrent(token)) {
      setAnnouncement('')
      setView({ name: 'saved', receipt })
    }
  }

  // Edit and delete follow the same rule: errors go back to the screen that asked, success moves on only if the
  // user hasn't gone elsewhere meanwhile.
  const updated = async (id: string, input: ReceiptInput) => {
    const token = latest.begin()
    const receipt = await api.updateReceipt(id, input)
    if (latest.isCurrent(token)) setView({ name: 'detail', receipt })
  }
  const deleted = async (id: string) => {
    const token = latest.begin()
    await api.deleteReceipt(id)
    if (latest.isCurrent(token)) setView({ name: 'receipts' })
  }
  const open = (receipt: Receipt) => go({ name: 'detail', receipt })

  // Every view change after the first render moves focus to the new view's heading, so keyboard and screen-reader
  // users start at the top of the new screen. A failed scan has no heading: focus goes to its "Try again" button
  // (marked data-focus-on-view), else to <main>. A failed save keeps the view, so focus stays in the form.
  // Compared by identity, not a "first run" flag, so StrictMode's double effect run doesn't count as a change.
  const focusedView = useRef(view)
  useEffect(() => {
    if (focusedView.current === view) return
    focusedView.current = view
    const main = mainRef.current
    if (!main) return
    // A scan result arrives on its own after 5–15 s: if the user has moved focus elsewhere meanwhile (say, to a
    // tab), leave it there. Focus still on <main> (where the reading screen put it), the body or nowhere moves on.
    if (scanResultView.current === view && focusMovedAway()) return
    const control = main.querySelector<HTMLElement>('[data-focus-on-view]')
    const target = main.querySelector<HTMLElement>('h1') ?? control ?? main
    // Only the heading or <main> need tabIndex -1; a button is focusable already and must stay in the tab order.
    if (target !== control) target.tabIndex = -1
    target.focus()
  }, [view])

  return (
    <div className="app">
      <header className="masthead">
        <button type="button" className="masthead__name" onClick={() => go({ name: 'start' })}>
          ReceiptLens
        </button>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button
              key={t.tab}
              type="button"
              className="tabs__tab"
              aria-current={tabOf(view) === t.tab ? 'page' : undefined}
              onClick={() => go(t.view)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <DemoNotice />
      <p className="sr-only" role="status">
        {announcement}
      </p>

      <main ref={mainRef}>
        {view.name === 'start' && <Upload onFile={scan} onManual={() => go({ name: 'manual' })} />}

        {(view.name === 'scanning' || view.name === 'failed') && (
          <section className="scanning">
            <img className="scanning__photo" src={view.preview} alt="The receipt you chose" />
            {view.name === 'scanning' ? (
              <p className="scanning__status" role="status">
                <span className="spinner" aria-hidden="true" />
                Reading receipt… (5–15 s)
              </p>
            ) : (
              <div className="alert alert--error" role="alert">
                <p>{view.message}</p>
                <div className="alert__actions">
                  <button type="button" className="btn btn--primary" data-focus-on-view onClick={() => void scan(view.file)}>
                    Try again
                  </button>
                  <button type="button" className="btn" onClick={() => go({ name: 'manual' })}>
                    Enter manually
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {view.name === 'verify' && (
          <>
            <h1 className="page-title">Check what was read</h1>
            <ReceiptForm
              initial={draftFromScan(view.scan)}
              warnings={view.scan.warnings}
              photoUrl={view.preview}
              submitLabel="Save receipt"
              onSave={saved}
              onCancel={() => go({ name: 'start' })}
            />
          </>
        )}

        {view.name === 'manual' && (
          <>
            <h1 className="page-title">Enter a receipt</h1>
            <ReceiptForm initial={emptyDraft()} submitLabel="Save receipt" onSave={saved} onCancel={() => go({ name: 'start' })} />
          </>
        )}

        {view.name === 'saved' && (
          <section className="saved">
            {/* No role="status": focus moves to the heading, which announces it; a live region would read it twice. */}
            <h1 className="page-title">Receipt saved</h1>
            <p>
              {view.receipt.merchant ?? 'Receipt'}
              {view.receipt.totalCents !== null && `, ${formatCents(view.receipt.totalCents, view.receipt.currency)}`}
              {view.receipt.date && ` on ${view.receipt.date}`}.
            </p>
            <div className="alert__actions">
              <button type="button" className="btn btn--primary" onClick={() => go({ name: 'start' })}>
                Scan another
              </button>
              <button type="button" className="btn" onClick={() => go({ name: 'dashboard' })}>
                See the dashboard
              </button>
            </div>
          </section>
        )}

        {view.name === 'receipts' && <ReceiptList onOpen={open} onScan={() => go({ name: 'start' })} />}

        {view.name === 'detail' && (
          <ReceiptDetail
            key={view.receipt.id}
            receipt={view.receipt}
            onEdit={() => go({ name: 'edit', receipt: view.receipt })}
            onDelete={() => deleted(view.receipt.id)}
            onBack={() => go({ name: 'receipts' })}
          />
        )}

        {view.name === 'edit' && (
          <>
            <h1 className="page-title">Edit receipt</h1>
            <ReceiptForm
              key={view.receipt.id}
              initial={draftFromReceipt(view.receipt)}
              photoUrl={view.receipt.imageId ? api.imageUrl(view.receipt.imageId) : null}
              submitLabel="Save changes"
              onSave={(input) => updated(view.receipt.id, input)}
              onCancel={() => go({ name: 'detail', receipt: view.receipt })}
            />
          </>
        )}

        {view.name === 'dashboard' && <Dashboard onOpen={open} onScan={() => go({ name: 'start' })} />}
      </main>
    </div>
  )
}
