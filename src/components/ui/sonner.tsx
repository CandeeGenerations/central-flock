import {Spinner} from '@/components/ui/spinner'
import {useTheme} from '@/lib/theme-context'
import {CircleCheckIcon, InfoIcon, OctagonXIcon, TriangleAlertIcon} from 'lucide-react'
import {Toaster as Sonner, type ToasterProps} from 'sonner'

const Toaster = ({...props}: ToasterProps) => {
  const {mode} = useTheme()

  return (
    <Sonner
      theme={mode as ToasterProps['theme']}
      className="toaster group"
      // Rich colours only for the two that should stand out: errors and warnings. Success and info keep the
      // plain popover look (they set the same variables as normal toasts).
      richColors
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Spinner size="sm" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          '--success-bg': 'var(--popover)',
          '--success-text': 'var(--popover-foreground)',
          '--success-border': 'var(--border)',
          '--info-bg': 'var(--popover)',
          '--info-text': 'var(--popover-foreground)',
          '--info-border': 'var(--border)',
          '--error-bg': 'color-mix(in srgb, var(--destructive) 12%, var(--popover))',
          '--error-text': 'var(--destructive)',
          '--error-border': 'color-mix(in srgb, var(--destructive) 45%, var(--popover))',
          '--warning-bg': 'color-mix(in srgb, var(--warning) 14%, var(--popover))',
          '--warning-text': 'var(--warning)',
          '--warning-border': 'color-mix(in srgb, var(--warning) 50%, var(--popover))',
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: 'cn-toast',
        },
      }}
      {...props}
    />
  )
}

export {Toaster}
