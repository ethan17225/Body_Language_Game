import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function CabinDialog({
  open,
  title,
  subtitle,
  leading,
  headerActions,
  footer,
  maxWidthClass = 'w-[min(calc(100%-1.5rem),32rem)]',
  onClose,
  children,
}: {
  open: boolean
  title: string
  subtitle?: string
  leading?: ReactNode
  headerActions?: ReactNode
  footer?: ReactNode
  maxWidthClass?: string
  onClose: () => void
  children: ReactNode
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [open])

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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = ''
        onClose()
      }}
      className={`m-auto ${maxWidthClass} max-h-[min(90dvh,48rem)] rounded-3xl border-[3px] border-frost/30 bg-ink p-0 text-cream shadow-[0_14px_0_var(--ink-shadow),0_24px_64px_rgb(10_22_32/0.65)]`}
    >
      {open ? (
        <div className="flex max-h-[min(90dvh,48rem)] flex-col">
          <div className="flex items-center gap-3 border-b border-frost/20 px-5 py-4">
            {leading ? <div className="shrink-0">{leading}</div> : null}
            <div className="min-w-0 flex-1">
              <h1 id={titleId} className="truncate font-display text-2xl leading-tight font-extrabold">
                {title}
              </h1>
              {subtitle ? <p className="mt-0.5 truncate text-xs font-semibold text-frost/80">{subtitle}</p> : null}
            </div>
            {headerActions ? <div className="flex shrink-0 items-center gap-1.5">{headerActions}</div> : null}
            <button
              type="button"
              aria-label={`Close ${title}`}
              onClick={() => dialogRef.current?.close()}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-2 border-frost/25 bg-ink-surface/75 text-cream hover:bg-ink-surface"
            >
              <X aria-hidden size={20} strokeWidth={2.75} />
            </button>
          </div>

          <div className="stage-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

          {footer ? <div className="border-t border-frost/20 px-5 py-3.5">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  )
}
