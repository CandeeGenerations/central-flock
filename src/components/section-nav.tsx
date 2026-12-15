import type {AppPath} from '@/lib/navigate-href'
import {Link} from '@tanstack/react-router'
import type {ComponentType} from 'react'

export interface SectionNavItem {
  to: AppPath
  label: string
  icon: ComponentType<{className?: string}>
}

/**
 * The left rail of a settings area (Settings, Schedules settings, Ministry Stats settings): one routed link
 * per section, a row of tabs on a phone. The active link is styled like the app sidebar's, because in light
 * mode `bg-muted` matches the page background and would not show.
 */
export function SectionNav({sections}: {sections: readonly SectionNavItem[]}) {
  return (
    <nav className="flex shrink-0 gap-1 overflow-x-auto lg:w-52 lg:flex-col lg:overflow-visible">
      {sections.map(({to, label, icon: Icon}) => (
        <Link
          key={to}
          to={to}
          className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm whitespace-nowrap transition-colors"
          activeProps={{
            className:
              'bg-card border-border font-medium shadow-sm dark:bg-muted dark:border-transparent dark:shadow-none',
          }}
          inactiveProps={{
            className: 'border-transparent text-muted-foreground hover:bg-card/60 dark:hover:bg-muted/50',
          }}
        >
          <Icon className="h-4 w-4 shrink-0" />
          {label}
        </Link>
      ))}
    </nav>
  )
}
