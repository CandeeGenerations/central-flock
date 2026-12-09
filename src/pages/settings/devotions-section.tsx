import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Label} from '@/components/ui/label'
import {PersonPicker} from '@/components/ui/person-picker'
import {settingsQueries} from '@/lib/queries/settings'
import {useQuery} from '@tanstack/react-query'

import {useSettingMutation} from './use-setting-mutation'

// Settings → Devotions.
export function DevotionsSettingsSection() {
  const {data: settings} = useQuery(settingsQueries.all())
  const mutation = useSettingMutation()
  const gwendolynPersonId = settings?.gwendolynPersonId ? Number(settings.gwendolynPersonId) : null

  return (
    <div className="space-y-4">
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
    </div>
  )
}
