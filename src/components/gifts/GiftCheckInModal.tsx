import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { Camera, Check, ImagePlus, Loader2, Lock, Plus, X } from 'lucide-react'
import { GIFT_WRAP_LIST } from '../../data/giftPrompts.ts'
import { uploadGiftPhoto } from '../../lib/avatarUpload.ts'
import type { GiftPlayer, GiftWrapStyle } from '../../types/gifts.ts'
import { TeamAvatar } from '../TeamAvatar.tsx'
import { GiftBoxIllustration } from './GiftBoxArt.tsx'

type CheckInStep = 'pick-giver' | 'details' | 'locked'

export function GiftCheckInModal({
  open,
  players,
  giftCount,
  initialGiverId,
  onClose,
  onAddGift,
}: {
  open: boolean
  players: readonly GiftPlayer[]
  giftCount: number
  initialGiverId?: string | null | 'choose'
  onClose: () => void
  onAddGift: (payload: {
    giverId: string | null
    photoUrl?: string
    wrapStyle: GiftWrapStyle
    clue: string
    label: string
  }) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const galleryInputRef = useRef<HTMLInputElement>(null)
  const titleId = useId()

  const [step, setStep] = useState<CheckInStep>('pick-giver')
  const [giverId, setGiverId] = useState<string | null>(null)
  const [wrapStyle, setWrapStyle] = useState<GiftWrapStyle>('crimson')
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined)
  const [clue, setClue] = useState('')
  const [label, setLabel] = useState('')
  const [lockedNumber, setLockedNumber] = useState<number>(giftCount + 1)
  const [uploading, setUploading] = useState(false)
  const [uploadNote, setUploadNote] = useState<{ tone: 'ok' | 'info' | 'error'; text: string } | null>(
    null,
  )

  const resetDraft = (nextStep: CheckInStep = 'pick-giver', nextGiver: string | null = null) => {
    setStep(nextStep)
    setGiverId(nextGiver)
    setPhotoUrl(undefined)
    setClue('')
    setLabel('')
    setUploadNote(null)
    const cycle = GIFT_WRAP_LIST[giftCount % GIFT_WRAP_LIST.length]
    setWrapStyle(cycle?.id ?? 'crimson')
  }

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open) {
      if (initialGiverId === null) {
        resetDraft('details', null)
      } else if (typeof initialGiverId === 'string' && initialGiverId !== 'choose') {
        resetDraft('details', initialGiverId)
      } else {
        resetDraft('pick-giver', null)
      }
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialGiverId])

  // Safari fallback for closedby="any" light dismiss
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect()
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
    }
    let pressedOutside = false
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event)
    }
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event) && dialog.open) {
        dialog.close()
      }
    }
    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [])

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setUploading(true)
    setUploadNote(null)
    try {
      const result = await uploadGiftPhoto(file)
      setPhotoUrl(result.url)
      setUploadNote(
        result.storage === 'cloudflare'
          ? { tone: 'ok', text: 'Photo ready! Only the box photo will show on the tree.' }
          : { tone: 'info', text: 'Saved offline on this device.' },
      )
    } catch (error) {
      setUploadNote({
        tone: 'error',
        text: error instanceof Error ? error.message : 'Could not load photo.',
      })
    } finally {
      setUploading(false)
    }
  }

  const submitGift = () => {
    const nextNum = giftCount + 1
    setLockedNumber(nextNum)
    onAddGift({
      giverId,
      ...(photoUrl ? { photoUrl } : {}),
      wrapStyle,
      clue: clue.trim(),
      label: label.trim(),
    })
    // Immediately clear draft so nobody peeking sees previous clue/giver
    setPhotoUrl(undefined)
    setClue('')
    setLabel('')
    setUploadNote(null)
    setGiverId(null)
    setStep('locked')
  }

  const activeGiver = giverId ? (players.find((p) => p.id === giverId) ?? null) : null

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = ''
        onClose()
      }}
      className="m-auto max-h-[min(92dvh,48rem)] w-[min(calc(100%-1.5rem),28rem)] rounded-3xl border-[3px] border-frost/30 bg-ink p-0 text-cream shadow-[0_14px_0_var(--ink-shadow),0_24px_64px_rgb(10_22_32/0.65)]"
    >
      <div className="flex max-h-[min(92dvh,48rem)] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-frost/20 px-5 py-4">
          <div className="min-w-0">
            <h1 id={titleId} className="font-display text-2xl leading-tight font-extrabold">
              {step === 'pick-giver'
                ? 'Secret Gift Check-In'
                : step === 'details'
                  ? activeGiver
                    ? `${activeGiver.name}'s Gift`
                    : '🎅 Santa Bonus Gift'
                  : 'Gift Locked!'}
            </h1>
            <p className="text-xs font-semibold text-frost/80">
              {step === 'pick-giver'
                ? 'Pass the phone privately — tap your name'
                : step === 'details'
                  ? 'Snap your wrapped box so nobody picks their own'
                  : 'Hand the phone to the next friend'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close check-in dialog"
            onClick={() => dialogRef.current?.close()}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-frost/25 bg-ink-surface/75 text-cream"
          >
            <X aria-hidden size={20} strokeWidth={2.75} />
          </button>
        </div>

        <div className="stage-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {step === 'pick-giver' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                {players.map((player) => (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => {
                      setGiverId(player.id)
                      setUploadNote(null)
                      setStep('details')
                    }}
                    className="tactile-btn tactile-btn-sm flex min-h-14 items-center gap-2.5 rounded-2xl border-2 border-ink bg-cream px-3 py-2 text-left text-ink"
                  >
                    <TeamAvatar team={player} size="sm" />
                    <span className="truncate font-display text-base font-extrabold">
                      {player.name}
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setGiverId(null)
                  setUploadNote(null)
                  setStep('details')
                }}
                className="tactile-btn tactile-btn-sm flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-amber/70 bg-ink-surface/90 px-4 font-display text-base font-extrabold text-amber"
              >
                <span aria-hidden>🎅</span>
                <span>Santa Bonus Gift (no giver)</span>
              </button>
            </div>
          ) : step === 'details' ? (
            <div className="space-y-5">
              {/* Photo Capture Preview */}
              <div className="flex flex-col items-center gap-3">
                <div className="relative h-40 w-40 overflow-hidden rounded-3xl border-[3px] border-ink bg-ink-surface shadow-[0_6px_0_var(--ink-shadow)]">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt="Wrapped gift preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center p-4">
                      <GiftBoxIllustration wrapStyle={wrapStyle} className="h-full w-full" />
                    </div>
                  )}
                  {photoUrl ? (
                    <button
                      type="button"
                      aria-label="Remove gift photo"
                      onClick={() => setPhotoUrl(undefined)}
                      className="absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full border-2 border-ink bg-coral text-cream shadow-[0_2px_0_var(--ink-shadow)]"
                    >
                      <X size={15} strokeWidth={3} />
                    </button>
                  ) : null}
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={handleFile}
                  className="sr-only"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={handleFile}
                  className="sr-only"
                />

                <div className="grid w-full grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => cameraInputRef.current?.click()}
                    className="tactile-btn tactile-btn-sm inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-amber px-3 font-display text-sm font-extrabold text-ink"
                    style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
                  >
                    {uploading ? (
                      <Loader2 aria-hidden size={17} className="animate-spin" />
                    ) : (
                      <Camera aria-hidden size={17} strokeWidth={2.75} />
                    )}
                    <span>Take Photo</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => galleryInputRef.current?.click()}
                    className="tactile-btn tactile-btn-sm inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-frost/35 bg-ink-surface px-3 font-display text-sm font-extrabold text-cream"
                  >
                    <ImagePlus aria-hidden size={17} strokeWidth={2.5} />
                    <span>Upload</span>
                  </button>
                </div>

                {uploadNote ? (
                  <p
                    role={uploadNote.tone === 'error' ? 'alert' : 'status'}
                    className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold ${
                      uploadNote.tone === 'error'
                        ? 'border-coral-light/60 bg-coral/25 text-cream'
                        : uploadNote.tone === 'ok'
                          ? 'border-emerald-bright/60 bg-emerald/25 text-cream'
                          : 'border-amber/60 bg-amber/20 text-cream'
                    }`}
                  >
                    {uploadNote.text}
                  </p>
                ) : null}
              </div>

              {/* Wrap Color Style */}
              <div>
                <p className="text-xs font-bold tracking-wider text-frost/80 uppercase">
                  Ribbon Style
                </p>
                <div className="mt-2 grid grid-cols-6 gap-2">
                  {GIFT_WRAP_LIST.map((palette) => {
                    const selected = wrapStyle === palette.id
                    return (
                      <button
                        key={palette.id}
                        type="button"
                        aria-label={palette.label}
                        aria-pressed={selected}
                        onClick={() => setWrapStyle(palette.id)}
                        className={`tactile-btn tactile-btn-sm grid h-11 place-items-center rounded-xl border-2 ${
                          selected ? 'border-cream ring-2 ring-amber' : 'border-ink'
                        }`}
                        style={{ backgroundColor: palette.bg }}
                      >
                        {selected ? (
                          <Check
                            size={16}
                            strokeWidth={3.5}
                            style={{ color: palette.text }}
                          />
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Clue + Short Label */}
              <label className="block">
                <span className="text-xs font-bold tracking-wider text-frost/80 uppercase">
                  Funny Mystery Clue (optional)
                </span>
                <input
                  type="text"
                  maxLength={100}
                  value={clue}
                  onChange={(e) => setClue(e.target.value)}
                  placeholder="e.g. Smells amazing, or heavy & weird!"
                  className="mt-1.5 min-h-12 w-full rounded-2xl border-2 border-ink bg-cream px-3.5 text-sm font-semibold text-ink placeholder:text-ink/45 outline-none shadow-[0_3px_0_var(--ink-shadow)]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-bold tracking-wider text-frost/80 uppercase">
                  Short Box Tag (optional)
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Red polka bag under left branch"
                  className="mt-1.5 min-h-12 w-full rounded-2xl border-2 border-ink bg-cream px-3.5 text-sm font-semibold text-ink placeholder:text-ink/45 outline-none shadow-[0_3px_0_var(--ink-shadow)]"
                />
              </label>

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStep('pick-giver')}
                  className="tactile-btn tactile-btn-sm min-h-13 rounded-2xl border-2 border-frost/30 bg-ink-surface font-display text-sm font-extrabold text-cream"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={submitGift}
                  className="tactile-btn col-span-2 inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl border-[3px] border-ink bg-emerald font-display text-base font-extrabold text-cream"
                  style={{ ['--btn-shadow' as string]: 'var(--emerald-shadow)' }}
                >
                  <Lock aria-hidden size={18} strokeWidth={2.75} />
                  <span>Hide & Lock Gift</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center py-6 text-center">
              <div className="grid h-24 w-24 place-items-center rounded-[28px] border-[3px] border-ink bg-emerald text-cream shadow-[0_6px_0_var(--emerald-shadow)]">
                <Lock aria-hidden size={42} strokeWidth={2.5} />
              </div>
              <h2 className="mt-5 font-display text-3xl font-extrabold text-cream">
                Gift #{lockedNumber} tucked under the tree!
              </h2>
              <p className="mt-2 max-w-xs text-sm text-frost/85">
                Who brought this gift is now sealed. Pass the phone to the next friend so they can
                check in theirs!
              </p>
              <div className="mt-6 grid w-full grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => resetDraft('pick-giver', null)}
                  className="tactile-btn inline-flex min-h-13 items-center justify-center gap-1.5 rounded-2xl border-[3px] border-ink bg-amber font-display text-base font-extrabold text-ink"
                  style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
                >
                  <Plus aria-hidden size={18} strokeWidth={3} />
                  <span>Next Friend</span>
                </button>
                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  className="tactile-btn inline-flex min-h-13 items-center justify-center rounded-2xl border-[3px] border-ink bg-cream font-display text-base font-extrabold text-ink"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}
