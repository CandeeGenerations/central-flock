import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Label} from '@/components/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {settingsQueries} from '@/lib/queries/settings'
import {type ThemeMode, useTheme} from '@/lib/theme-context'
import {cn} from '@/lib/utils'
import {useQuery} from '@tanstack/react-query'
import {Monitor, Moon, Sun} from 'lucide-react'

import {useSettingMutation} from './use-setting-mutation'

const themeOptions: {key: ThemeMode; label: string; icon: typeof Sun}[] = [
  {key: 'light', label: 'Light', icon: Sun},
  {key: 'dark', label: 'Dark', icon: Moon},
  {key: 'system', label: 'System', icon: Monitor},
]

// Settings → General: appearance and the default Claude model.
export function GeneralSettingsSection() {
  const {data: settings} = useQuery(settingsQueries.all())
  const mutation = useSettingMutation()
  const {mode, setMode} = useTheme()
  const defaultAiModel = settings?.defaultAiModel ?? 'sonnet'

  return (
    <div className="space-y-4">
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
                  mode === key ? 'border-primary bg-primary/5 text-primary' : 'border-border bg-card hover:bg-muted/50',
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
    </div>
  )
}
