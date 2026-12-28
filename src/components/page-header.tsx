import {Button} from '@/components/ui/button'
import {ConfirmButton, ConfirmMenuItem} from '@/components/ui/confirm-button'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import type {AppPath} from '@/lib/navigate-href'
import {cn} from '@/lib/utils'
import {Link} from '@tanstack/react-router'
import {ArrowLeft, MoreHorizontal} from 'lucide-react'
import type {ComponentType, ReactNode} from 'react'

export interface HeaderAction {
  label: string
  icon: ComponentType<{className?: string}>
  onClick?: () => void
  to?: AppPath
  disabled?: boolean
  /** Makes it a Confirm Button (a Confirm Menu Item when folded into ⋯): two presses to run `onClick`. */
  confirm?: {armedLabel?: string; warning?: string}
}

/**
 * A page's title row. On a phone the secondary actions fold into a ⋯ menu so
 * the row never runs off screen; from sm up they sit inline before the primary.
 * Detail pages pass `onBack` for the ← button, `badges` for status next to the title and
 * `subtitle` for a line under it;
 * `actions` holds anything that isn't a plain HeaderAction (a toggle, a menu, a field).
 */
export function PageHeader({
  title,
  onBack,
  backLabel = 'Back',
  badges,
  subtitle,
  actions,
  primary,
  secondary = [],
}: {
  title: ReactNode
  onBack?: () => void
  backLabel?: string
  badges?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  primary?: HeaderAction
  secondary?: HeaderAction[]
}) {
  return (
    // With free-form `actions` the row wraps under the title when it runs out of room; the
    // HeaderAction buttons stay on the title row and fold into ⋯ on a phone instead.
    <div className={cn('flex items-center gap-2', actions && 'flex-wrap')}>
      {onBack ? (
        <Button variant="ghost" size="icon" className="shrink-0" aria-label={backLabel} onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
      ) : null}
      <div className={cn('min-w-0 flex-1', actions && 'basis-56')}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="min-w-0 truncate text-2xl font-bold">{title}</h2>
          {badges}
        </div>
        {subtitle ? <p className="text-muted-foreground text-sm">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div> : null}
      {secondary.map((a) => (
        <HeaderButton key={a.label} action={a} variant="outline" className="hidden sm:inline-flex" />
      ))}
      {secondary.length ? <OverflowMenu actions={secondary} className="sm:hidden" /> : null}
      {primary ? <HeaderButton action={primary} className="shrink-0" /> : null}
    </div>
  )
}

function HeaderButton({
  action: a,
  variant = 'default',
  className,
}: {
  action: HeaderAction
  variant?: 'default' | 'outline'
  className?: string
}) {
  const body = (
    <>
      <a.icon className="mr-2 h-4 w-4" />
      {a.label}
    </>
  )
  if (a.confirm && a.onClick)
    return (
      <ConfirmButton
        variant={variant}
        className={className}
        disabled={a.disabled}
        onConfirm={a.onClick}
        armedLabel={a.confirm.armedLabel ?? `${a.label}?`}
        warning={a.confirm.warning}
      >
        {body}
      </ConfirmButton>
    )
  return a.to ? (
    <Button variant={variant} className={className} disabled={a.disabled} asChild>
      <Link to={a.to}>{body}</Link>
    </Button>
  ) : (
    <Button variant={variant} className={className} disabled={a.disabled} onClick={a.onClick}>
      {body}
    </Button>
  )
}

/** A ⋯ button holding actions that don't fit inline. */
export function OverflowMenu({
  actions,
  className,
  size = 'icon',
}: {
  actions: HeaderAction[]
  className?: string
  size?: 'icon' | 'icon-sm'
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={size} aria-label="More actions" className={className}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {actions.map((a) =>
          a.to ? (
            <DropdownMenuItem key={a.label} disabled={a.disabled} asChild>
              <Link to={a.to}>
                <a.icon className="mr-2 h-4 w-4" />
                {a.label}
              </Link>
            </DropdownMenuItem>
          ) : a.confirm && a.onClick ? (
            <ConfirmMenuItem
              key={a.label}
              disabled={a.disabled}
              onConfirm={a.onClick}
              armedLabel={a.confirm.armedLabel ?? `${a.label}?`}
              warning={a.confirm.warning}
            >
              <a.icon className="mr-2 h-4 w-4" />
              {a.label}
            </ConfirmMenuItem>
          ) : (
            <DropdownMenuItem key={a.label} disabled={a.disabled} onSelect={a.onClick}>
              <a.icon className="mr-2 h-4 w-4" />
              {a.label}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
