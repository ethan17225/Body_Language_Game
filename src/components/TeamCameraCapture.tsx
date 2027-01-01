import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Camera, Check, Loader2, RefreshCw, RotateCcw, SwitchCamera } from 'lucide-react'
import {
  captureVideoFrameToFile,
  formatCameraError,
  isFrontFacingLabel,
  pickNextVideoDevice,
  stopMediaStream,
  type VideoDeviceSummary,
} from '../lib/cameraCapture.ts'

interface CapturedPreview {
  file: File
  previewUrl: string
}

export function TeamCameraCapture({
  uploading,
  onConfirmFile,
  onCancel,
}: {
  uploading: boolean
  onConfirmFile: (file: File) => Promise<void>
  onCancel: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const fallbackInputRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const previewUrlRef = useRef<string | null>(null)
  const mountedRef = useRef(true)
  const requestIdRef = useRef(0)

  const canUseLiveCamera =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'

  const [starting, setStarting] = useState(canUseLiveCamera)
  const [streamReady, setStreamReady] = useState(false)
  const [error, setError] = useState<string | null>(
    canUseLiveCamera
      ? null
      : 'Live camera preview needs a secure (HTTPS) connection. You can still use your device camera below.',
  )
  const [isFront, setIsFront] = useState(true)
  const [videoDevices, setVideoDevices] = useState<VideoDeviceSummary[]>([])
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null)
  const [captured, setCaptured] = useState<CapturedPreview | null>(null)

  const clearPreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
  }, [])

  const startCamera = useCallback(
    async (target: { deviceId?: string; facingMode: 'user' | 'environment' }) => {
      if (!canUseLiveCamera) return

      const myRequestId = ++requestIdRef.current
      stopMediaStream(streamRef.current)
      streamRef.current = null

      const requestStream = async (): Promise<MediaStream> => {
        if (target.deviceId) {
          try {
            return await navigator.mediaDevices.getUserMedia({
              video: { deviceId: { exact: target.deviceId } },
              audio: false,
            })
          } catch {
            // Fall back to default camera if exact deviceId is no longer available
          }
        }
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: target.facingMode } },
            audio: false,
          })
        } catch (err) {
          if (err instanceof Error && err.name === 'OverconstrainedError') {
            return navigator.mediaDevices.getUserMedia({ video: true, audio: false })
          }
          throw err
        }
      }

      try {
        const stream = await requestStream()
        if (!mountedRef.current || myRequestId !== requestIdRef.current) {
          stopMediaStream(stream)
          return
        }

        streamRef.current = stream
        const track = stream.getVideoTracks()[0]
        const settings = track?.getSettings?.()

        let resolvedFront = target.facingMode === 'user'
        if (settings?.facingMode === 'environment') {
          resolvedFront = false
        } else if (settings?.facingMode === 'user') {
          resolvedFront = true
        } else {
          const fromLabel = isFrontFacingLabel(track?.label ?? '')
          if (fromLabel !== null) resolvedFront = fromLabel
        }
        setIsFront(resolvedFront)
        setActiveDeviceId(settings?.deviceId ?? target.deviceId ?? null)

        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          void video.play().catch(() => {})
        }

        if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
          try {
            const allDevices = await navigator.mediaDevices.enumerateDevices()
            if (!mountedRef.current || myRequestId !== requestIdRef.current) return
            const seen = new Set<string>()
            const inputs: VideoDeviceSummary[] = []
            for (const device of allDevices) {
              if (device.kind === 'videoinput' && device.deviceId && !seen.has(device.deviceId)) {
                seen.add(device.deviceId)
                inputs.push({ deviceId: device.deviceId, label: device.label })
              }
            }
            setVideoDevices(inputs)
          } catch {
            // Device enumeration is optional; single-camera capture still works
          }
        }
      } catch (err) {
        if (!mountedRef.current || myRequestId !== requestIdRef.current) return
        setError(formatCameraError(err))
      } finally {
        if (mountedRef.current && myRequestId === requestIdRef.current) {
          setStarting(false)
        }
      }
    },
    [canUseLiveCamera],
  )

  useEffect(() => {
    mountedRef.current = true
    void startCamera({ facingMode: 'user' })
    return () => {
      mountedRef.current = false
      requestIdRef.current += 1
      stopMediaStream(streamRef.current)
      streamRef.current = null
      clearPreviewUrl()
    }
  }, [clearPreviewUrl, startCamera])

  const beginCameraSwitch = (target: { deviceId?: string; facingMode: 'user' | 'environment' }) => {
    setStarting(true)
    setStreamReady(false)
    setError(null)
    void startCamera(target)
  }

  const handleSwitchCamera = () => {
    const next = pickNextVideoDevice(videoDevices, activeDeviceId)
    if (next) {
      const nextFront = isFrontFacingLabel(next.label) ?? !isFront
      beginCameraSwitch({
        deviceId: next.deviceId,
        facingMode: nextFront ? 'user' : 'environment',
      })
      return
    }
    beginCameraSwitch({ facingMode: isFront ? 'environment' : 'user' })
  }

  const handleSnap = async () => {
    const video = videoRef.current
    if (!video || uploading) return
    try {
      const file = await captureVideoFrameToFile(video, { mirror: isFront })
      clearPreviewUrl()
      const url = URL.createObjectURL(file)
      previewUrlRef.current = url
      setCaptured({ file, previewUrl: url })
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not capture photo.')
    }
  }

  const handleRetake = () => {
    clearPreviewUrl()
    setCaptured(null)
  }

  const handleUsePhoto = async () => {
    if (!captured || uploading) return
    await onConfirmFile(captured.file)
  }

  const handleFallbackInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await onConfirmFile(file)
  }

  return (
    <div className="space-y-4">
      <input
        ref={fallbackInputRef}
        type="file"
        accept="image/*"
        capture="user"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFallbackInputChange}
        className="sr-only"
      />

      {error ? (
        <div className="space-y-3 rounded-2xl border-2 border-coral-light/50 bg-coral/20 p-4 text-center">
          <p role="alert" className="text-sm font-semibold text-cream">
            {error}
          </p>
          <div className="flex flex-wrap gap-2.5">
            {canUseLiveCamera ? (
              <button
                type="button"
                disabled={uploading}
                onClick={() =>
                  beginCameraSwitch({ facingMode: isFront ? 'user' : 'environment' })
                }
                className="tactile-btn tactile-btn-sm inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-amber px-3 font-display text-sm font-extrabold text-ink"
                style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
              >
                <RefreshCw aria-hidden size={16} strokeWidth={2.75} />
                <span>Try Again</span>
              </button>
            ) : null}
            <button
              type="button"
              disabled={uploading}
              onClick={() => fallbackInputRef.current?.click()}
              className="tactile-btn tactile-btn-sm inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-ink bg-cream px-3 font-display text-sm font-extrabold text-ink"
            >
              <Camera aria-hidden size={16} strokeWidth={2.75} />
              <span>Device Camera</span>
            </button>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onCancel}
            className="inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-frost/30 bg-ink-surface/80 px-3 text-xs font-bold text-cream hover:bg-ink-surface"
          >
            Back to team look
          </button>
        </div>
      ) : (
        <>
          <div className="relative mx-auto aspect-square w-full max-w-[19rem] overflow-hidden rounded-3xl border-[3px] border-frost/35 bg-ink-shadow shadow-[0_8px_0_var(--ink-shadow)]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={() => setStreamReady(true)}
              onCanPlay={() => setStreamReady(true)}
              className={`h-full w-full object-cover ${isFront ? '-scale-x-100' : ''}`}
            />

            {/* Subtle square framing corners */}
            {!captured && streamReady ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-2xl border-2 border-dashed border-cream/35"
              />
            ) : null}

            {/* Captured freeze-frame preview */}
            {captured ? (
              <img
                src={captured.previewUrl}
                alt="Captured team photo preview"
                className="absolute inset-0 z-10 h-full w-full object-cover"
              />
            ) : null}

            {/* Loading overlay while browser opens camera */}
            {(starting || !streamReady) && !captured ? (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-ink-shadow/85 text-cream">
                <Loader2 aria-hidden size={28} className="animate-spin text-amber" />
                <span className="text-xs font-bold tracking-wide text-frost/90">
                  Starting camera…
                </span>
              </div>
            ) : null}

            {/* Flip camera button when device has 2+ cameras */}
            {!captured && videoDevices.length > 1 ? (
              <button
                type="button"
                aria-label="Switch camera"
                disabled={starting || uploading}
                onClick={handleSwitchCamera}
                className="tactile-btn tactile-btn-sm absolute top-3 right-3 z-20 grid h-11 w-11 place-items-center rounded-xl border-2 border-ink bg-cream/95 text-ink"
              >
                <SwitchCamera aria-hidden size={19} strokeWidth={2.5} />
              </button>
            ) : null}
          </div>

          <p className="text-center text-xs font-semibold text-frost/80">
            {captured
              ? 'Happy with this team shot?'
              : 'Frame everyone inside the square and snap!'}
          </p>

          {captured ? (
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={uploading}
                onClick={handleRetake}
                className="tactile-btn tactile-btn-sm inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border-2 border-frost/30 bg-ink-surface px-3 font-display text-sm font-extrabold text-cream"
              >
                <RotateCcw aria-hidden size={16} strokeWidth={2.75} />
                <span>Retake</span>
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleUsePhoto()}
                className="tactile-btn col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald px-4 font-display text-base font-extrabold text-cream"
                style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
              >
                {uploading ? (
                  <>
                    <Loader2 aria-hidden size={18} className="animate-spin" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <>
                    <Check aria-hidden size={18} strokeWidth={3} />
                    <span>Use Photo</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={uploading}
                onClick={onCancel}
                className="tactile-btn tactile-btn-sm min-h-12 rounded-2xl border-2 border-frost/30 bg-ink-surface px-3 font-display text-sm font-extrabold text-cream"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={starting || !streamReady || uploading}
                onClick={() => void handleSnap()}
                className="tactile-btn col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-amber px-4 font-display text-base font-extrabold text-ink"
                style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
              >
                <Camera aria-hidden size={19} strokeWidth={2.75} />
                <span>Snap Photo</span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
