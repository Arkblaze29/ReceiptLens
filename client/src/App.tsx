import { useRef, useState } from 'react'
import type { Receipt, ScanResult } from '../../shared/types'
import { formatCents } from '../../shared/money'
import { DemoNotice } from './components/DemoNotice'
import { ReceiptForm } from './components/ReceiptForm'
import { Upload } from './components/Upload'
import { api, ApiFailure } from './lib/api'
import { draftFromScan, emptyDraft } from './lib/receiptForm'

type View =
  | { name: 'start' }
  | { name: 'scanning'; file: File; preview: string }
  | { name: 'failed'; file: File; preview: string; message: string }
  | { name: 'verify'; scan: ScanResult; preview: string }
  | { name: 'manual' }
  | { name: 'saved'; receipt: Receipt }

export default function App() {
  const [view, setView] = useState<View>({ name: 'start' })
  // One local preview URL at a time: the previous one is released when another photo is chosen.
  const localPreview = useRef<{ file: File; url: string } | null>(null)
  const previewOf = (f: File) => {
    if (localPreview.current?.file !== f) {
      if (localPreview.current) URL.revokeObjectURL(localPreview.current.url)
      localPreview.current = { file: f, url: URL.createObjectURL(f) }
    }
    return localPreview.current.url
  }

  const scan = async (f: File) => {
    const preview = previewOf(f)
    setView({ name: 'scanning', file: f, preview })
    try {
      const result = await api.scan(f)
      setView({ name: 'verify', scan: result, preview: api.imageUrl(result.imageId) })
    } catch (e) {
      const message = e instanceof ApiFailure ? e.message : 'Scanning failed. Try again.'
      setView({ name: 'failed', file: f, preview, message })
    }
  }

  const saved = async (input: Parameters<typeof api.createReceipt>[0]) => {
    const receipt = await api.createReceipt(input)
    setView({ name: 'saved', receipt })
  }

  return (
    <div className="app">
      <header className="masthead">
        <button type="button" className="masthead__name" onClick={() => setView({ name: 'start' })}>
          ReceiptLens
        </button>
      </header>
      <DemoNotice />

      <main>
        {view.name === 'start' && <Upload onFile={scan} onManual={() => setView({ name: 'manual' })} />}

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
                  <button type="button" className="btn btn--primary" onClick={() => void scan(view.file)}>
                    Try again
                  </button>
                  <button type="button" className="btn" onClick={() => setView({ name: 'manual' })}>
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
              onCancel={() => setView({ name: 'start' })}
            />
          </>
        )}

        {view.name === 'manual' && (
          <>
            <h1 className="page-title">Enter a receipt</h1>
            <ReceiptForm initial={emptyDraft()} submitLabel="Save receipt" onSave={saved} onCancel={() => setView({ name: 'start' })} />
          </>
        )}

        {view.name === 'saved' && (
          <section className="saved" role="status">
            <h1 className="page-title">Receipt saved</h1>
            <p>
              {view.receipt.merchant ?? 'Receipt'}
              {view.receipt.totalCents !== null && `, ${formatCents(view.receipt.totalCents, view.receipt.currency)}`}
              {view.receipt.date && ` on ${view.receipt.date}`}.
            </p>
            <button type="button" className="btn btn--primary" onClick={() => setView({ name: 'start' })}>
              Scan another
            </button>
          </section>
        )}
      </main>
    </div>
  )
}
