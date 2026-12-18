import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {InlineSpinner, Spinner} from '@/components/ui/spinner'
import {settingsQueries} from '@/lib/queries/settings'
import {useQuery} from '@tanstack/react-query'
import {RefreshCw} from 'lucide-react'
import {useMemo} from 'react'

import {EventTypesCard} from './event-types-card'
import {useSettingMutation} from './use-setting-mutation'

// Settings → Calendar: which Apple Calendar calendars the Calendar section and Home show.
export function CalendarSettingsSection() {
  const {data: settings} = useQuery(settingsQueries.all())
  const mutation = useSettingMutation()

  const churchCalendarNames: string[] = useMemo(() => {
    const raw = settings?.churchCalendarNames
    if (!raw) return []
    try {
      return JSON.parse(raw) as string[]
    } catch {
      return []
    }
  }, [settings])

  return (
    <div className="space-y-6">
      <ChurchCalendarsCard
        selectedNames={churchCalendarNames}
        onSave={(names) => mutation.mutate({key: 'churchCalendarNames', value: JSON.stringify(names)})}
      />
      <EventTypesCard />
    </div>
  )
}

function ChurchCalendarsCard({selectedNames, onSave}: {selectedNames: string[]; onSave: (names: string[]) => void}) {
  const {data, isLoading, error, refetch, isFetching} = useQuery({
    ...settingsQueries.availableCalendars(),
    retry: false,
    staleTime: 60_000,
  })

  const selectedSet = useMemo(() => new Set(selectedNames), [selectedNames])

  const toggle = (name: string) => {
    const next = new Set(selectedSet)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    onSave([...next])
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle>Church Calendars</CardTitle>
        <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? <Spinner size="sm" /> : <RefreshCw className="h-4 w-4" />}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Select which Apple Calendar calendars to show in the Calendar section and on the Home page.
        </p>
        {isLoading && <InlineSpinner label="Loading calendars…" className="p-0 text-sm" />}
        {error && (
          <p className="text-sm text-destructive">
            {error instanceof Error ? error.message : 'Failed to load calendars'}
          </p>
        )}
        {data?.calendars && data.calendars.length === 0 && (
          <p className="text-sm text-muted-foreground">No calendars found in Calendar.app.</p>
        )}
        {data?.calendars && data.calendars.length > 0 && (
          <div className="space-y-2">
            {data.calendars.map((cal) => (
              <label key={cal.name} className="flex items-center gap-3 cursor-pointer">
                <Checkbox checked={selectedSet.has(cal.name)} onCheckedChange={() => toggle(cal.name)} />
                <span className="inline-block h-2.5 w-2.5 rounded-full shrink-0" style={{backgroundColor: cal.color}} />
                <span className="text-sm">{cal.name}</span>
              </label>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
