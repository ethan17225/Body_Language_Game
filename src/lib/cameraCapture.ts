export interface SquareCropRect {
  sx: number
  sy: number
  side: number
}

export interface VideoDeviceSummary {
  deviceId: string
  label: string
}

/**
 * Computes a centered square crop rectangle for a video frame.
 * Returns null if the dimensions are missing or non-positive.
 */
export function computeSquareCrop(width: number, height: number): SquareCropRect | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null
  }
  const side = Math.min(width, height)
  return {
    sx: Math.floor((width - side) / 2),
    sy: Math.floor((height - side) / 2),
    side,
  }
}

/**
 * Infers whether a camera label describes a front-facing camera (`true`),
 * a rear-facing camera (`false`), or is ambiguous (`null`).
 */
export function isFrontFacingLabel(label: string): boolean | null {
  const normalized = label.trim().toLowerCase()
  if (!normalized) return null
  if (/\b(back|rear|environment|world|ultra\s*wide|telephoto)\b/.test(normalized)) {
    return false
  }
  if (/\b(front|user|selfie|facetime|truedepth)\b/.test(normalized)) {
    return true
  }
  return null
}

/**
 * Returns the next video input device when cycling cameras, or null if fewer than 2 exist.
 */
export function pickNextVideoDevice(
  devices: readonly VideoDeviceSummary[],
  activeDeviceId: string | null,
): VideoDeviceSummary | null {
  if (devices.length < 2) return null
  const currentIndex = activeDeviceId
    ? devices.findIndex((device) => device.deviceId === activeDeviceId)
    : -1
  const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % devices.length : 1
  return devices[nextIndex] ?? null
}

/**
 * Maps browser camera / MediaDevices errors into concise user-facing guidance.
 */
export function formatCameraError(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Camera permission was denied. Allow camera access in your browser settings or use the options below.'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No camera was found on this device. You can still upload a photo instead.'
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your camera is busy in another app. Close other camera apps and try again.'
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return 'This camera mode is unavailable on your device. Try again or upload a photo.'
    case 'SecurityError':
      return 'Live camera requires a secure (HTTPS) connection. You can still use the device camera or upload below.'
    default:
      return error instanceof Error && error.message.trim()
        ? error.message
        : 'Could not start the camera. Try again or upload a photo.'
  }
}

/** Stops every track on a MediaStream so hardware camera indicators turn off immediately. */
export function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return
  for (const track of stream.getTracks()) {
    track.stop()
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: 'image/jpeg' | 'image/png',
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

/**
 * Captures a centered square frame from a playing HTMLVideoElement into an image File.
 */
export async function captureVideoFrameToFile(
  video: HTMLVideoElement,
  options?: { mirror?: boolean; maxSize?: number },
): Promise<File> {
  const crop = computeSquareCrop(video.videoWidth, video.videoHeight)
  if (!crop) {
    throw new Error('Camera feed is not ready yet. Wait a moment and try again.')
  }

  const maxSize = options?.maxSize ?? 512
  const outputSize = Math.min(crop.side, maxSize)

  const canvas = document.createElement('canvas')
  canvas.width = outputSize
  canvas.height = outputSize
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas is unavailable in this browser.')
  }

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  if (options?.mirror) {
    ctx.translate(outputSize, 0)
    ctx.scale(-1, 1)
  }

  ctx.drawImage(
    video,
    crop.sx,
    crop.sy,
    crop.side,
    crop.side,
    0,
    0,
    outputSize,
    outputSize,
  )

  const jpeg = await canvasToBlob(canvas, 'image/jpeg', 0.92)
  if (jpeg) {
    return new File([jpeg], 'team-photo.jpg', { type: jpeg.type || 'image/jpeg' })
  }

  const png = await canvasToBlob(canvas, 'image/png')
  if (png) {
    return new File([png], 'team-photo.png', { type: png.type || 'image/png' })
  }

  throw new Error('Could not capture photo from camera.')
}
