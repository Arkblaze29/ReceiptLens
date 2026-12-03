import { useRef, useState, type DragEvent } from 'react'

const MAX_BYTES = 10 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** Same wording as the server, so the user sees one message whichever side catches it. */
function precheck(file: File): string | null {
  if (!TYPES.includes(file.type)) {
    return /heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
      ? 'iPhone HEIC photos aren\'t supported. Set the camera to Most Compatible (Settings → Camera → Formats) or upload a screenshot.'
      : 'Only JPG, PNG or WebP photos are supported.'
  }
  if (file.size > MAX_BYTES) return 'This photo is over 10 MB. Retake it at a lower resolution or upload a screenshot.'
  return null
}

/** Pick, photograph or drop one receipt photo. The server checks the file again; this only saves a wasted upload. */
export function Upload({ onFile, onManual }: { onFile: (file: File) => void; onManual: () => void }) {
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  const take = (file: File | undefined) => {
    if (!file) return
    const p = precheck(file)
    setProblem(p)
    if (!p) onFile(file)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    take(e.dataTransfer.files[0])
  }

  return (
    <section className="upload">
      <div
        className={`slip slip--blank${dragging ? ' slip--drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <h1 className="upload__title">Scan a receipt</h1>
        <p className="upload__hint">Photograph it flat, in good light, with the total in view. JPG, PNG or WebP, up to 10 MB.</p>
        <div className="upload__actions">
          <button type="button" className="btn btn--primary" onClick={() => camera.current?.click()}>
            Take photo
          </button>
          <button type="button" className="btn" onClick={() => picker.current?.click()}>
            Choose file
          </button>
        </div>
        <p className="upload__drop">or drop a photo here</p>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => {
          take(e.target.files?.[0])
          e.target.value = '' // so choosing the same file again still works
        }} />
        <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => {
          take(e.target.files?.[0])
          e.target.value = '' // so choosing the same file again still works
        }} />
      </div>
      {problem && (
        <p className="alert alert--error" role="alert">
          {problem}
        </p>
      )}
      <button type="button" className="link" onClick={onManual}>
        No photo? Enter a receipt by hand
      </button>
    </section>
  )
}
