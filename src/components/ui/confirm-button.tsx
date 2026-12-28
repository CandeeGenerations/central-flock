// Confirm Button (CONTEXT.md → Confirmations; docs/conventions/confirmations.md): asks before a
// destructive or overwriting action by arming on the first press. Armed, it turns red and says the
// consequence; only a second press acts. A Confirm Dialog is kept for reviews and surprises.
import {Button} from '@/components/ui/button'
import {DropdownMenuItem} from '@/components/ui/dropdown-menu'
import {useDoubleCheck} from '@/hooks/use-double-check'
import {cn} from '@/lib/utils'
import type * as React from 'react'

const ARMED =
  'border-transparent bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90'

function defaultArmedLabel(children: React.ReactNode) {
  return typeof children === 'string' ? `${children}?` : 'Confirm?'
}

type ConfirmButtonProps = Omit<React.ComponentProps<typeof Button>, 'onClick' | 'asChild'> & {
  onConfirm: () => void
  /** What the armed button says: the consequence, as a question ("Delete?", "Replace passage?"). */
  armedLabel?: string
  /** Something worth knowing before the second press; shown as a warning toast while armed. */
  warning?: string
  /** Act on the first press: for a confirm that only applies sometimes (nothing to overwrite yet). */
  skipConfirm?: boolean
}

/**
 * A `Button` that needs two presses. Text buttons swap their label in place (the width holds, so the
 * second tap lands where the first did); icon buttons grow a red pill to the left of the icon.
 */
export function ConfirmButton({
  onConfirm,
  armedLabel,
  warning,
  skipConfirm,
  children,
  className,
  variant,
  size,
  type = 'button',
  ...props
}: ConfirmButtonProps) {
  const {ref, armed, press} = useDoubleCheck<HTMLButtonElement>({onConfirm, warning})
  const label = armedLabel ?? defaultArmedLabel(children)
  const iconOnly = typeof size === 'string' && size.startsWith('icon')

  return (
    <Button
      {...props}
      ref={ref}
      type={type}
      size={size}
      variant={armed ? 'destructive' : variant}
      data-armed={armed || undefined}
      aria-label={armed ? label : props['aria-label']}
      className={cn(iconOnly && 'relative overflow-visible', armed && ARMED, className)}
      onClick={(e) => {
        // A Confirm Button in a clickable row acts on its own, never on the row.
        e.stopPropagation()
        if (skipConfirm) onConfirm()
        else press()
      }}
    >
      {iconOnly ? (
        <>
          {children}
          {armed ? (
            <span className="absolute inset-y-0 right-0 z-10 flex items-center gap-1.5 rounded-4xl bg-destructive pr-2.5 pl-3 text-xs font-medium whitespace-nowrap text-white shadow-sm [&_svg]:text-white!">
              {label}
              {children}
            </span>
          ) : null}
        </>
      ) : (
        <span className="grid justify-[inherit] gap-[inherit]">
          <span
            className={cn(
              'col-start-1 row-start-1 inline-flex items-center justify-[inherit] gap-[inherit]',
              armed && 'invisible',
            )}
          >
            {children}
          </span>
          <span
            aria-hidden={!armed}
            className={cn('col-start-1 row-start-1 inline-flex items-center justify-[inherit]', !armed && 'invisible')}
          >
            {label}
          </span>
        </span>
      )}
    </Button>
  )
}

type ConfirmMenuItemProps = Omit<React.ComponentProps<typeof DropdownMenuItem>, 'onSelect' | 'asChild'> & {
  onConfirm: () => void
  armedLabel?: string
  warning?: string
}

/**
 * A menu item that needs two presses. The first keeps the menu open and arms the item; the second acts
 * and closes the menu. Closing the menu disarms it.
 */
export function ConfirmMenuItem({
  onConfirm,
  armedLabel,
  warning,
  children,
  className,
  variant = 'destructive',
  ...props
}: ConfirmMenuItemProps) {
  const {ref, armed, press} = useDoubleCheck<HTMLDivElement>({onConfirm, warning})
  const label = armedLabel ?? defaultArmedLabel(children)
  return (
    <DropdownMenuItem
      {...props}
      ref={ref}
      variant={variant}
      data-armed={armed || undefined}
      className={className}
      onSelect={(e) => {
        if (!press()) e.preventDefault()
      }}
    >
      {armed ? (
        // The fill sits on an inner span: some menus style their items with !important, which would win
        // over any class on the item itself.
        <span className="-mx-3 -my-2 flex-1 rounded-2xl bg-destructive px-3 py-2 text-white!">{label}</span>
      ) : (
        children
      )}
    </DropdownMenuItem>
  )
}
