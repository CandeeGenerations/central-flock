import {ConnectionsCard} from '@/components/settings/connections-card'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {PersonPicker} from '@/components/ui/person-picker'
import {SearchableSelect} from '@/components/ui/searchable-select'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PRAYER_REQUEST_GROUP_KEY, PRAYER_REQUEST_TEMPLATE_KEY} from '@/hooks/use-prayer-request'
import {fetchAvailableCalendars, fetchGroups, fetchSettings, fetchTemplates, updateSetting} from '@/lib/api'
import {queryKeys} from '@/lib/query-keys'
import {type ThemeMode, useTheme} from '@/lib/theme-context'
import {cn} from '@/lib/utils'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {Monitor, Moon, RefreshCw, Settings, Sun} from 'lucide-react'
import {useMemo, useState} from 'react'
import {toast} from 'sonner'

export function SettingsPage() {
  const queryClient = useQueryClient()
  const {data: settings} = useQuery({
    queryKey: queryKeys.settings,
    queryFn: fetchSettings,
  })

  const mutation = useMutation({
    mutationFn: ({key, value}: {key: string; value: string}) => updateSetting(key, value),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: queryKeys.settings})
      toast.success('Setting updated')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const {data: groups} = useQuery({queryKey: queryKeys.groups, queryFn: fetchGroups})
  const {data: templates} = useQuery({queryKey: queryKeys.templates(), queryFn: () => fetchTemplates()})

  const [testingWebhook, setTestingWebhook] = useState(false)
  const [testingAlert, setTestingAlert] = useState(false)

  const testAlert = async () => {
    setTestingAlert(true)
    try {
      const res = await fetch('/api/sermons/test-alert', {method: 'POST'})
      const text = await res.text()
      let data: {error?: string} = {}
      try {
        data = JSON.parse(text)
      } catch {
        throw new Error(text || `Server returned ${res.status}`)
      }
      if (!res.ok) throw new Error(data.error || 'Test failed')
      toast.success('Test alert posted to Mattermost')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Alert test failed')
    } finally {
      setTestingAlert(false)
    }
  }

  const testWebhook = async () => {
    setTestingWebhook(true)
    try {
      const res = await fetch('/api/settings/test-webhook', {method: 'POST'})
      const text = await res.text()
      let data: {error?: string; success?: boolean} = {}
      try {
        data = JSON.parse(text)
      } catch {
        throw new Error(text || `Server returned ${res.status}`)
      }
      if (!res.ok) throw new Error(data.error || 'Test failed')
      toast.success('Webhook test successful')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Webhook test failed')
    } finally {
      setTestingWebhook(false)
    }
  }

  const defaultAiModel = settings?.defaultAiModel ?? 'sonnet'
  const webhookUrl = settings?.webhookUrl ?? ''
  const alertWebhookUrl = settings?.alertWebhookUrl ?? ''
  const gwendolynPersonId = settings?.gwendolynPersonId ? Number(settings.gwendolynPersonId) : null
  const prayerGroupId = settings?.[PRAYER_REQUEST_GROUP_KEY] ?? ''
  const prayerTemplateId = settings?.[PRAYER_REQUEST_TEMPLATE_KEY] ?? ''
  const sendTime = settings?.birthdaySendTime ?? '07:00'
  const preNotifyDays = settings?.birthdayPreNotifyDays ?? ''
  const {mode, setMode} = useTheme()

  const churchCalendarNames: string[] = useMemo(() => {
    const raw = settings?.churchCalendarNames
    if (!raw) return []
    try {
      return JSON.parse(raw) as string[]
    } catch {
      return []
    }
  }, [settings])

  const preNotifySet = new Set(preNotifyDays ? preNotifyDays.split(',') : [])

  const togglePreNotifyDay = (day: string) => {
    const next = new Set(preNotifySet)
    if (next.has(day)) next.delete(day)
    else next.add(day)
    const value = [...next].join(',')
    mutation.mutate({key: 'birthdayPreNotifyDays', value})
    mutation.mutate({key: 'anniversaryPreNotifyDays', value})
  }

  const sendTimeHour = parseInt(sendTime.split(':')[0])
  const sendTimeMinute = parseInt(sendTime.split(':')[1])
  const displayHour = sendTimeHour === 0 ? 12 : sendTimeHour > 12 ? sendTimeHour - 12 : sendTimeHour
  const displayAmPm = sendTimeHour < 12 ? 'AM' : 'PM'

  const updateSendTime = (hour12: number, minute: number, amPm: string) => {
    let hour24 = hour12
    if (amPm === 'AM' && hour12 === 12) hour24 = 0
    else if (amPm === 'PM' && hour12 !== 12) hour24 = hour12 + 12
    const hh = String(hour24).padStart(2, '0')
    const mm = String(minute).padStart(2, '0')
    const value = `${hh}:${mm}`
    mutation.mutate({key: 'birthdaySendTime', value})
    mutation.mutate({key: 'anniversarySendTime', value})
  }

  const themeOptions: {key: ThemeMode; label: string; icon: typeof Sun}[] = [
    {key: 'light', label: 'Light', icon: Sun},
    {key: 'dark', label: 'Dark', icon: Moon},
    {key: 'system', label: 'System', icon: Monitor},
  ]

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex items-center gap-3 mb-6">
        <Settings className="h-6 w-6" />
        <h1 className="text-2xl font-bold">Settings</h1>
      </div>

      <div className="space-y-4 max-w-2xl">
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
          </CardHeader>
          <CardContent>
            <Label className="mb-3 block">Theme</Label>
            <div className="flex gap-2">
              {themeOptions.map(({key, label, icon: Icon}) => (
                <button
                  key={key}
                  onClick={() => setMode(key)}
                  className={cn(
                    'flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-colors cursor-pointer',
                    mode === key
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-border bg-card hover:bg-muted/50',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>AI Model</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Generation Model</Label>
              <Select value={defaultAiModel} onValueChange={(value) => mutation.mutate({key: 'defaultAiModel', value})}>
                <SelectTrigger className="w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sonnet">Claude Sonnet (Recommended)</SelectItem>
                  <SelectItem value="opus">Claude Opus</SelectItem>
                  <SelectItem value="haiku">Claude Haiku</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Default model used for AI features (devotions, quote research). Sonnet is fast and capable, Opus is the
                most capable, and Haiku is the fastest and cheapest.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Devotions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Gwendolyn</Label>
              <PersonPicker
                value={gwendolynPersonId}
                onChange={(personId) =>
                  mutation.mutate({key: 'gwendolynPersonId', value: personId ? String(personId) : ''})
                }
                placeholder="Select person..."
              />
              <p className="text-xs text-muted-foreground">
                Used when scheduling a Gwendolyn clip text from a Gwendolyn devotional page.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Prayer Request</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Group</Label>
              <SearchableSelect
                value={prayerGroupId}
                onValueChange={(value) => mutation.mutate({key: PRAYER_REQUEST_GROUP_KEY, value})}
                options={(groups ?? []).map((g) => ({value: String(g.id), label: g.name}))}
                placeholder="Choose a group..."
                className="w-full"
              />
            </div>
            <div className="space-y-2">
              <Label>Template</Label>
              <SearchableSelect
                value={prayerTemplateId}
                onValueChange={(value) => mutation.mutate({key: PRAYER_REQUEST_TEMPLATE_KEY, value})}
                options={[...(templates ?? [])]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((t) => ({value: String(t.id), label: t.name}))}
                placeholder="Choose a template..."
                className="w-full"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              The Prayer Request shortcut opens a new message with this group and template already chosen. It stays
              hidden on Home, the sidebar and the command palette until both point at a group and template that still
              exist.
            </p>
          </CardContent>
        </Card>

        <ConnectionsCard />

        <ChurchCalendarsCard
          selectedNames={churchCalendarNames}
          onSave={(names) => mutation.mutate({key: 'churchCalendarNames', value: JSON.stringify(names)})}
        />

        <Card>
          <CardHeader>
            <CardTitle>Send-me-a-text Webhook</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Label>Webhook URL</Label>
              <Input
                type="url"
                placeholder="https://..."
                value={webhookUrl}
                onChange={(e) => mutation.mutate({key: 'webhookUrl', value: e.target.value})}
                className="w-full"
              />
              <p className="text-xs text-muted-foreground">
                Used for birthday reminders, RSVP responses, and other admin notifications. n8n receives{' '}
                <code>{'{message: string}'}</code> and sends an SMS.
              </p>
              {webhookUrl && (
                <Button variant="outline" size="sm" onClick={testWebhook} disabled={testingWebhook}>
                  {testingWebhook ? 'Testing...' : 'Test Webhook'}
                </Button>
              )}
            </div>
            <div className="mt-6 space-y-2">
              <Label>Mattermost Alert Webhook URL</Label>
              <Input
                type="url"
                placeholder="https://..."
                value={alertWebhookUrl}
                onChange={(e) => mutation.mutate({key: 'alertWebhookUrl', value: e.target.value})}
                className="w-full"
              />
              <p className="text-xs text-muted-foreground">
                Used for sermon-ready alerts. The n8n <code>Send Mattermost Alert</code> workflow posts them to{' '}
                <code>n8n-alerts</code>. If it fails, the alert goes to the Mattermost hook directly, then by text.
              </p>
              {alertWebhookUrl && (
                <Button variant="outline" size="sm" onClick={testAlert} disabled={testingAlert}>
                  {testingAlert ? 'Sending...' : 'Send Test Alert'}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Birthdays & Anniversaries</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Send Time</Label>
              <div className="flex gap-2">
                <Select
                  value={String(displayHour)}
                  onValueChange={(v) => updateSendTime(Number(v), sendTimeMinute, displayAmPm)}
                >
                  <SelectTrigger className="w-20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({length: 12}, (_, i) => (
                      <SelectItem key={i + 1} value={String(i + 1)}>
                        {i + 1}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={String(sendTimeMinute)}
                  onValueChange={(v) => updateSendTime(displayHour, Number(v), displayAmPm)}
                >
                  <SelectTrigger className="w-20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({length: 12}, (_, i) => (
                      <SelectItem key={i * 5} value={String(i * 5)}>
                        {String(i * 5).padStart(2, '0')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={displayAmPm} onValueChange={(v) => updateSendTime(displayHour, sendTimeMinute, v)}>
                  <SelectTrigger className="w-20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AM">AM</SelectItem>
                    <SelectItem value="PM">PM</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Pre-notification Days</Label>
              <div className="flex gap-4">
                {['3', '7', '10'].map((day) => (
                  <label key={day} className="flex items-center gap-2 cursor-pointer">
                    <Checkbox checked={preNotifySet.has(day)} onCheckedChange={() => togglePreNotifyDay(day)} />
                    <span className="text-sm">{day} days before</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Example Messages</Label>
              <div className="rounded-lg border bg-muted/50 p-3 space-y-2 text-sm">
                <div>
                  <span className="text-muted-foreground">
                    Daily reminders to you (via webhook, one text listing everything):
                  </span>
                  <p className="font-mono text-xs mt-0.5 whitespace-pre-line">
                    {'Birthday & anniversary reminders:\n' +
                      '• Today – Jane Doe’s birthday (no phone #, not texted)\n' +
                      (preNotifySet.size > 0
                        ? `• Thu 9/17 (${[...preNotifySet][0]} days) – John & Mary Smith’s 5th anniversary`
                        : '')}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Sunday mornings to you (the week ahead, Sun–Sat):</span>
                  <p className="font-mono text-xs mt-0.5 whitespace-pre-line">
                    {'Birthdays & anniversaries this week:\n' +
                      '• Mon 9/14 – John Smith’s 30th birthday\n' +
                      '• Wed 9/16 – Jane Doe’s birthday (no phone #)'}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Birthday (to person):</span>
                  <p className="font-mono text-xs mt-0.5">&quot;Happy 30th birthday to you!&quot;</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Anniversary (to person):</span>
                  <p className="font-mono text-xs mt-0.5">&quot;Happy 5th anniversary!&quot;</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function ChurchCalendarsCard({selectedNames, onSave}: {selectedNames: string[]; onSave: (names: string[]) => void}) {
  const {data, isLoading, error, refetch, isFetching} = useQuery({
    queryKey: ['available-calendars'],
    queryFn: fetchAvailableCalendars,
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
          <RefreshCw className={cn('h-4 w-4', isFetching && 'animate-spin')} />
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Select which Apple Calendar calendars to show in the Calendar section and on the Home page.
        </p>
        {isLoading && <p className="text-sm text-muted-foreground">Loading calendars…</p>}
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
