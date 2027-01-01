import { useRef, useState, type ChangeEvent } from 'react'
import { Check, Copy, FileJson, Upload } from 'lucide-react'

export interface JsonPreviewSummary {
  headline: string
  details: string[]
  canImport: boolean
}

export function JsonBatchUploadPanel<T>({
  description,
  sampleJson,
  sampleLabel = 'Sample JSON structure',
  importButtonLabel = 'Import',
  parse,
  summarize,
  onConfirm,
}: {
  description: string
  sampleJson: string
  sampleLabel?: string
  importButtonLabel?: string
  parse: (rawText: string) => { ok: true; data: T } | { ok: false; error: string }
  summarize: (data: T) => JsonPreviewSummary
  onConfirm: (data: T) => string
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const [fileName, setFileName] = useState<string | null>(null)
  const [parsedData, setParsedData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [successNote, setSuccessNote] = useState<string | null>(null)

  const handleCopySample = async () => {
    try {
      await navigator.clipboard.writeText(sampleJson)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setFileName(file.name)
    setError(null)
    setSuccessNote(null)
    setParsedData(null)

    try {
      const text = await file.text()
      const result = parse(text)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setParsedData(result.data)
    } catch {
      setError('Could not read the selected file.')
    }
  }

  const preview = parsedData ? summarize(parsedData) : null

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-frost">{description}</p>

      <div className="rounded-2xl border-2 border-frost/25 bg-ink-surface/80 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-amber uppercase">
            <FileJson aria-hidden size={14} strokeWidth={2.5} />
            <span>{sampleLabel}</span>
          </span>
          <button
            type="button"
            onClick={() => void handleCopySample()}
            className="tactile-btn tactile-btn-sm inline-flex min-h-8 items-center gap-1 rounded-lg border border-frost/30 bg-ink px-2.5 text-xs font-bold text-cream"
          >
            {copied ? (
              <>
                <Check aria-hidden size={13} strokeWidth={3} className="text-emerald-bright" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy aria-hidden size={13} strokeWidth={2.5} />
                <span>Copy sample</span>
              </>
            )}
          </button>
        </div>
        <pre className="stage-scroll max-h-52 overflow-auto rounded-xl border border-ink bg-ink p-3 font-mono text-xs leading-relaxed text-cream/95">
          <code>{sampleJson}</code>
        </pre>
      </div>

      <div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => void handleFileChange(event)}
          className="sr-only"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="tactile-btn tactile-btn-sm inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-cream px-4 font-display text-base font-extrabold text-ink"
        >
          <Upload aria-hidden size={18} strokeWidth={2.75} />
          <span>{fileName ? `Selected: ${fileName} (choose another)` : 'Choose .json file'}</span>
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-2xl border-2 border-coral-light/60 bg-coral/20 px-3.5 py-2.5 text-sm font-semibold text-cream"
        >
          {error}
        </p>
      ) : null}

      {preview && parsedData ? (
        <div className="space-y-3 rounded-2xl border-2 border-emerald-bright/45 bg-emerald/15 p-3.5">
          <div>
            <p className="font-display text-base font-extrabold text-cream">{preview.headline}</p>
            {preview.details.length > 0 ? (
              <ul className="mt-1.5 space-y-1 text-xs font-medium text-frost">
                {preview.details.map((line, index) => (
                  <li key={index}>{line}</li>
                ))}
              </ul>
            ) : null}
          </div>
          <button
            type="button"
            disabled={!preview.canImport}
            onClick={() => {
              const message = onConfirm(parsedData)
              setSuccessNote(message)
              setParsedData(null)
              setFileName(null)
            }}
            className="tactile-btn inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border-[2.5px] border-ink bg-emerald px-4 font-display text-lg font-extrabold text-cream"
            style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
          >
            <Check aria-hidden size={20} strokeWidth={3} />
            <span>{importButtonLabel}</span>
          </button>
        </div>
      ) : null}

      {successNote ? (
        <p
          role="status"
          className="rounded-2xl border-2 border-emerald-bright/60 bg-emerald/25 px-3.5 py-2.5 text-sm font-semibold text-cream"
        >
          {successNote}
        </p>
      ) : null}
    </div>
  )
}
