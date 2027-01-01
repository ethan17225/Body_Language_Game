import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { Camera, Check, Loader2, Pipette, Trash2, Upload, X } from 'lucide-react'
import { uploadTeamAvatar } from '../lib/avatarUpload.ts'
import {
  TEAM_AVATAR_PRESETS,
  getPresetAvatar,
  makePresetAvatar,
} from '../lib/teamAvatars.ts'
import {
  DEFAULT_TEAM_COLORS,
  TEAM_COLOR_PRESETS,
  getContrastTextColor,
  normalizeHexColor,
} from '../lib/teamTheme.ts'
import type { PartyTeam } from '../types/game.ts'
import { TeamAvatar } from './TeamAvatar.tsx'
import { TeamCameraCapture } from './TeamCameraCapture.tsx'

export function TeamCustomizeDialog({
  team,
  onClose,
  onUpdate,
}: {
  team: PartyTeam | null
  onClose: () => void
  onUpdate: (
    teamId: string,
    patch: { name?: string; color?: string; avatar?: string | null },
  ) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const [cameraTeamId, setCameraTeamId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadNotice, setUploadNotice] = useState<{
    teamId: string
    tone: 'ok' | 'info' | 'error'
    text: string
  } | null>(null)

  const teamId = team?.id ?? null
  const cameraOpen = teamId !== null && cameraTeamId === teamId
  const visibleNotice =
    teamId !== null && uploadNotice?.teamId === teamId ? uploadNotice : null

  // Keep native modal open state synced with active team selection
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (teamId !== null) {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      dialog.close()
    }
  }, [teamId])

  // Safari fallback for `closedby="any"` light-dismiss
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

  const saveAvatarFile = async (file: File) => {
    if (!team) return

    setUploading(true)
    setUploadNotice(null)
    try {
      const result = await uploadTeamAvatar(file)
      onUpdate(team.id, { avatar: result.url })
      setUploadNotice(
        result.storage === 'cloudflare'
          ? { teamId: team.id, tone: 'ok', text: 'Uploaded to Cloudflare R2' }
          : { teamId: team.id, tone: 'info', text: 'Saved locally (offline fallback)' },
      )
    } catch (error) {
      setUploadNotice({
        teamId: team.id,
        tone: 'error',
        text: error instanceof Error ? error.message : 'Could not upload image.',
      })
    } finally {
      setCameraTeamId(null)
      setUploading(false)
    }
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await saveAvatarFile(file)
  }

  const normalizedColor = team
    ? (normalizeHexColor(team.color) ?? DEFAULT_TEAM_COLORS[0])
    : DEFAULT_TEAM_COLORS[0]
  const activePreset = team ? getPresetAvatar(team.avatar) : null
  const customBtnText = getContrastTextColor(normalizedColor)

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = ''
        setCameraTeamId(null)
        setUploadNotice(null)
        onClose()
      }}
      className="m-auto w-[min(calc(100%-1.5rem),28rem)] max-h-[min(90dvh,46rem)] rounded-3xl border-[3px] border-frost/30 bg-ink p-0 text-cream shadow-[0_14px_0_var(--ink-shadow),0_24px_64px_rgb(10_22_32/0.65)]"
    >
      {team ? (
        <div className="flex max-h-[min(90dvh,46rem)] flex-col">
          {/* Header */}
          <div className="flex items-center gap-3.5 border-b border-frost/20 px-5 py-4">
            <TeamAvatar
              team={team}
              size="lg"
              className="shadow-[0_4px_0_var(--ink-shadow)]"
            />
            <div className="min-w-0 flex-1">
              <h1
                id={titleId}
                className="truncate font-display text-2xl leading-tight font-extrabold"
              >
                {team.name.trim() || 'Customize team'}
              </h1>
              <span className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-frost/25 bg-ink-surface/75 px-2.5 py-0.5 font-mono text-xs font-bold text-cream/90">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full border border-ink"
                  style={{ backgroundColor: normalizedColor }}
                />
                {normalizedColor}
              </span>
            </div>
            <button
              type="button"
              aria-label="Close customize dialog"
              onClick={() => dialogRef.current?.close()}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-frost/25 bg-ink-surface/75 text-cream hover:bg-ink-surface"
            >
              <X aria-hidden size={20} strokeWidth={2.75} />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="stage-scroll min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {cameraOpen ? (
              <TeamCameraCapture
                uploading={uploading}
                onConfirmFile={saveAvatarFile}
                onCancel={() => setCameraTeamId(null)}
              />
            ) : (
              <>
                {/* Color Section */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-extrabold">Team Color</h2>
                    <label className="tactile-btn tactile-btn-sm relative inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border-2 border-frost/30 bg-ink-surface/75 px-3 text-xs font-extrabold text-cream">
                      <Pipette aria-hidden size={14} strokeWidth={2.5} />
                      <span>Custom color</span>
                      <input
                        type="color"
                        aria-label="Pick custom team color"
                        value={normalizedColor}
                        onChange={(event) => onUpdate(team.id, { color: event.target.value })}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <div className="mt-3 grid grid-cols-6 gap-2.5">
                    {TEAM_COLOR_PRESETS.map((preset) => {
                      const selected = normalizedColor === preset.hex
                      const checkColor = getContrastTextColor(preset.hex)
                      return (
                        <button
                          key={preset.hex}
                          type="button"
                          aria-label={`${preset.name} (${preset.hex})`}
                          aria-pressed={selected}
                          onClick={() => onUpdate(team.id, { color: preset.hex })}
                          className={`tactile-btn tactile-btn-sm grid h-11 w-full place-items-center rounded-xl border-[2.5px] ${
                            selected ? 'border-cream ring-2 ring-amber' : 'border-ink'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        >
                          {selected ? (
                            <Check
                              aria-hidden
                              size={18}
                              strokeWidth={3.5}
                              style={{ color: checkColor }}
                            />
                          ) : null}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Picture Section */}
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-extrabold">Team Picture</h2>
                    {team.avatar ? (
                      <button
                        type="button"
                        onClick={() => {
                          setUploadNotice(null)
                          onUpdate(team.id, { avatar: null })
                        }}
                        className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-coral/50 bg-coral/15 px-2.5 text-xs font-bold text-cream hover:bg-coral/25"
                      >
                        <Trash2 aria-hidden size={13} strokeWidth={2.5} />
                        <span>Remove</span>
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      tabIndex={-1}
                      aria-hidden="true"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => {
                        setUploadNotice(null)
                        setCameraTeamId(team.id)
                      }}
                      className="tactile-btn tactile-btn-sm inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-amber px-3 font-display text-sm font-extrabold text-ink sm:text-base"
                      style={{ ['--btn-shadow' as string]: 'var(--amber-shadow)' }}
                    >
                      <Camera aria-hidden size={18} strokeWidth={2.75} />
                      <span>Take Photo</span>
                    </button>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="tactile-btn tactile-btn-sm inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-cream px-3 font-display text-sm font-extrabold text-ink sm:text-base"
                    >
                      {uploading ? (
                        <>
                          <Loader2 aria-hidden size={18} className="animate-spin" />
                          <span>Uploading…</span>
                        </>
                      ) : (
                        <>
                          <Upload aria-hidden size={18} strokeWidth={2.75} />
                          <span>Upload Photo</span>
                        </>
                      )}
                    </button>
                  </div>

                  {visibleNotice ? (
                    <p
                      role={visibleNotice.tone === 'error' ? 'alert' : 'status'}
                      className={`mt-2.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                        visibleNotice.tone === 'error'
                          ? 'border-coral-light/60 bg-coral/25 text-cream'
                          : visibleNotice.tone === 'ok'
                            ? 'border-emerald-bright/60 bg-emerald/25 text-cream'
                            : 'border-amber/60 bg-amber/20 text-cream'
                      }`}
                    >
                      {visibleNotice.text}
                    </p>
                  ) : null}

                  <p className="mt-4 text-xs font-bold tracking-wider text-cream/65 uppercase">
                    Quick Mascots
                  </p>
                  <div className="mt-2.5 grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {TEAM_AVATAR_PRESETS.map((preset) => {
                      const selected = activePreset?.id === preset.id
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-label={preset.label}
                          aria-pressed={selected}
                          onClick={() => {
                            setUploadNotice(null)
                            onUpdate(team.id, {
                              avatar: selected ? null : makePresetAvatar(preset.id),
                            })
                          }}
                          className={`tactile-btn tactile-btn-sm grid h-11 w-full place-items-center rounded-xl border-2 text-xl ${
                            selected
                              ? 'border-amber bg-cream text-ink ring-2 ring-amber'
                              : 'border-frost/25 bg-ink-surface/75 text-cream hover:bg-ink-surface'
                          }`}
                        >
                          <span aria-hidden>{preset.emoji}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          {!cameraOpen ? (
            <div className="border-t border-frost/20 px-5 py-3.5">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="tactile-btn inline-flex h-13 w-full items-center justify-center rounded-2xl border-[3px] border-ink font-display text-xl font-extrabold"
                style={{
                  backgroundColor: normalizedColor,
                  color: customBtnText,
                  ['--btn-shadow' as string]: 'var(--ink-shadow)',
                }}
              >
                Done
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  )
}
