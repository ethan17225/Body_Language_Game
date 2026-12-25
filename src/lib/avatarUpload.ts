import { normalizeTeamAvatar } from './teamAvatars.ts'

export const DEFAULT_AVATAR_WORKER_URL =
  'https://blg-team-avatars.thehai-nguyen-dev.workers.dev'

const MAX_SOURCE_BYTES = 15 * 1024 * 1024
const FALLBACK_MAX_DATA_URL_LEN = 24_000
const UPLOAD_TIMEOUT_MS = 12_000

export interface PreparedAvatarImage {
  blob: Blob
  contentType: 'image/webp' | 'image/jpeg'
}

export interface UploadTeamAvatarResult {
  url: string
  storage: 'cloudflare' | 'local-fallback'
}

function getWorkerBaseUrl(): string {
  const configured = import.meta.env.VITE_AVATAR_UPLOAD_URL
  const base =
    typeof configured === 'string' && configured.trim().length > 0
      ? configured.trim()
      : DEFAULT_AVATAR_WORKER_URL
  return base.replace(/\/+$/, '')
}

async function decodeImage(
  file: File,
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, size: number) => void; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, sx, sy, sw, sh, size) => {
        ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, size, size)
      },
      close: () => bitmap.close(),
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not decode image file.'))
      el.src = objectUrl
    })
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, sx, sy, sw, sh, size) => {
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size)
      },
      close: () => URL.revokeObjectURL(objectUrl),
    }
  } catch (error) {
    URL.revokeObjectURL(objectUrl)
    throw error
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: 'image/webp' | 'image/jpeg',
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

export async function prepareAvatarImage(
  file: File,
  options?: { size?: number; quality?: number },
): Promise<PreparedAvatarImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (PNG, JPG, or WebP).')
  }
  if (file.size === 0) {
    throw new Error('The selected image file is empty.')
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('Image must be smaller than 15 MB.')
  }

  const size = options?.size ?? 256
  const quality = options?.quality ?? 0.82

  const decoded = await decodeImage(file)
  try {
    const { width, height } = decoded
    if (width <= 0 || height <= 0) {
      throw new Error('Could not read image dimensions.')
    }
    const side = Math.min(width, height)
    const sx = Math.floor((width - side) / 2)
    const sy = Math.floor((height - side) / 2)

    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas is unavailable in this browser.')
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    decoded.draw(ctx, sx, sy, side, side, size)

    const webp = await canvasToBlob(canvas, 'image/webp', quality)
    if (webp && webp.type === 'image/webp') {
      return { blob: webp, contentType: 'image/webp' }
    }

    const jpegQuality = Math.min(0.92, quality + 0.02)
    const jpeg = await canvasToBlob(canvas, 'image/jpeg', jpegQuality)
    if (jpeg && jpeg.type === 'image/jpeg') {
      return { blob: jpeg, contentType: 'image/jpeg' }
    }

    throw new Error('Could not encode avatar image.')
  } finally {
    decoded.close()
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Could not convert image to data URL.'))
    }
    reader.onerror = () => reject(new Error('Could not read image data.'))
    reader.readAsDataURL(blob)
  })
}

export async function uploadTeamAvatar(file: File): Promise<UploadTeamAvatarResult> {
  return uploadPreparedImage(file, {
    size: 256,
    quality: 0.82,
    fallbackSize: 160,
    fallbackQualities: [0.72, 0.55],
    maxFallbackLen: FALLBACK_MAX_DATA_URL_LEN,
  })
}

export async function uploadGiftPhoto(file: File): Promise<UploadTeamAvatarResult> {
  return uploadPreparedImage(file, {
    size: 384,
    quality: 0.8,
    fallbackSize: 200,
    fallbackQualities: [0.68, 0.5],
    maxFallbackLen: 28_000,
  })
}

async function uploadPreparedImage(
  file: File,
  opts: {
    size: number
    quality: number
    fallbackSize: number
    fallbackQualities: readonly [number, number]
    maxFallbackLen: number
  },
): Promise<UploadTeamAvatarResult> {
  const prepared = await prepareAvatarImage(file, { size: opts.size, quality: opts.quality })
  const endpoint = `${getWorkerBaseUrl()}/upload`

  try {
    const signal =
      typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(UPLOAD_TIMEOUT_MS)
        : undefined
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': prepared.contentType,
      },
      body: prepared.blob,
      signal,
    })

    if (!response.ok) {
      throw new Error(`Upload failed with status ${response.status}.`)
    }

    const payload = (await response.json()) as { url?: unknown }
    const normalized = normalizeTeamAvatar(payload.url)
    if (!normalized) {
      throw new Error('Upload service returned an invalid URL.')
    }

    return { url: normalized, storage: 'cloudflare' }
  } catch {
    const first = await prepareAvatarImage(file, {
      size: opts.fallbackSize,
      quality: opts.fallbackQualities[0],
    })
    const firstUrl = await blobToDataUrl(first.blob)
    if (firstUrl.length <= opts.maxFallbackLen) {
      const valid = normalizeTeamAvatar(firstUrl)
      if (valid) return { url: valid, storage: 'local-fallback' }
    }

    const second = await prepareAvatarImage(file, {
      size: opts.fallbackSize,
      quality: opts.fallbackQualities[1],
    })
    const secondUrl = await blobToDataUrl(second.blob)
    if (secondUrl.length <= opts.maxFallbackLen) {
      const valid = normalizeTeamAvatar(secondUrl)
      if (valid) return { url: valid, storage: 'local-fallback' }
    }

    throw new Error('Image is too complex to save offline. Try a simpler photo.')
  }
}
