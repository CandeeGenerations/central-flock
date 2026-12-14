import {useAppForm} from '@/components/form/app-form'
import {validFields} from '@/components/form/valid-fields'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {Label} from '@/components/ui/label'
import {SearchableSelect} from '@/components/ui/searchable-select'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {PRAYER_REQUEST_GROUP_KEY, PRAYER_REQUEST_TEMPLATE_KEY} from '@/hooks/use-prayer-request'
import {sendTestWebhook} from '@/lib/api'
import {groupsQueries} from '@/lib/queries/groups'
import {settingsQueries} from '@/lib/queries/settings'
import {templatesQueries} from '@/lib/queries/templates'
import {sendTestSermonAlert} from '@/lib/sermons-api'
import {useQuery} from '@tanstack/react-query'
import {useEffect, useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

import {useSettingMutation} from './use-setting-mutation'

const optionalUrl = z
  .string()
  .trim()
  .refine((v) => v === '' || /^https?:\/\/\S+$/.test(v), 'Enter a full URL, starting with https://')
const webhookSchema = z.object({webhookUrl: optionalUrl, alertWebhookUrl: optionalUrl})

// Settings → Messaging: the Prayer Request shortcut, birthday and anniversary texts, and the
// webhooks that text and alert the Owner.
export function MessagingSettingsSection() {
  const {data: settings} = useQuery(settingsQueries.all())
  const mutation = useSettingMutation()
  const {data: groups} = useQuery(groupsQueries.list())
  const {data: templates} = useQuery(templatesQueries.list())

  const [testingWebhook, setTestingWebhook] = useState(false)
  const [testingAlert, setTestingAlert] = useState(false)

  const testAlert = async () => {
    setTestingAlert(true)
    try {
      await sendTestSermonAlert()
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
      await sendTestWebhook()
      toast.success('Webhook test successful')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Webhook test failed')
    } finally {
      setTestingWebhook(false)
    }
  }

  const webhookUrl = settings?.webhookUrl ?? ''
  const alertWebhookUrl = settings?.alertWebhookUrl ?? ''
  // The webhook URLs save when a field is left with a change (not on every keystroke).
  const form = useAppForm({
    defaultValues: {webhookUrl, alertWebhookUrl},
    validators: {onChange: webhookSchema},
    // Save the fields that pass on their own: a bad alert URL never blocks the other URL.
    listeners: {onBlur: ({formApi}) => void saveUrls(validFields(webhookSchema, formApi.state.values))},
  })
  const saveUrls = async (value: Partial<{webhookUrl: string; alertWebhookUrl: string}>) => {
    const url = value.webhookUrl?.trim()
    const alertUrl = value.alertWebhookUrl?.trim()
    if (url !== undefined && url !== webhookUrl)
      await mutation.mutateAsync({key: 'webhookUrl', value: url}).catch(() => {})
    if (alertUrl !== undefined && alertUrl !== alertWebhookUrl)
      await mutation.mutateAsync({key: 'alertWebhookUrl', value: alertUrl}).catch(() => {})
  }
  // The settings arrive after the first render: seed the boxes once they do.
  const loaded = settings !== undefined
  useEffect(() => {
    if (loaded) form.reset({webhookUrl, alertWebhookUrl})
    // Only on load: a reseed after each save would drop typing in the other box.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, form])
  const prayerGroupId = settings?.[PRAYER_REQUEST_GROUP_KEY] ?? ''
  const prayerTemplateId = settings?.[PRAYER_REQUEST_TEMPLATE_KEY] ?? ''
  const sendTime = settings?.birthdaySendTime ?? '07:00'
  const preNotifyDays = settings?.birthdayPreNotifyDays ?? ''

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

  return (
    <div className="space-y-4">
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
            The Prayer Request shortcut opens a new message with this group and template already chosen. It stays hidden
            on Home, the sidebar and the command palette until both point at a group and template that still exist.
          </p>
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
      <Card>
        <CardHeader>
          <CardTitle>Send-me-a-text Webhook</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void form.handleSubmit() // shows any error
              void saveUrls(validFields(webhookSchema, form.state.values))
            }}
          >
            <div className="space-y-2">
              <form.AppField name="webhookUrl">
                {(f) => <f.TextField label="Webhook URL" type="url" placeholder="https://..." className="w-full" />}
              </form.AppField>
              <p className="text-xs text-muted-foreground">
                Used for birthday reminders, RSVP responses, and other admin notifications. n8n receives{' '}
                <code>{'{message: string}'}</code> and sends an SMS.
              </p>
              {webhookUrl && (
                <Button type="button" variant="outline" size="sm" onClick={testWebhook} disabled={testingWebhook}>
                  {testingWebhook ? 'Testing...' : 'Test Webhook'}
                </Button>
              )}
            </div>
            <div className="mt-6 space-y-2">
              <form.AppField name="alertWebhookUrl">
                {(f) => (
                  <f.TextField
                    label="Mattermost Alert Webhook URL"
                    type="url"
                    placeholder="https://..."
                    className="w-full"
                  />
                )}
              </form.AppField>
              <p className="text-xs text-muted-foreground">
                Used for sermon-ready alerts. The n8n <code>Send Mattermost Alert</code> workflow posts them to{' '}
                <code>n8n-alerts</code>. If it fails, the alert goes to the Mattermost hook directly, then by text.
              </p>
              {alertWebhookUrl && (
                <Button type="button" variant="outline" size="sm" onClick={testAlert} disabled={testingAlert}>
                  {testingAlert ? 'Sending...' : 'Send Test Alert'}
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
