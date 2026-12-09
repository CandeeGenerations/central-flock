import {ConnectionsCard} from '@/components/settings/connections-card'
import {ShepherdsAssistantCard} from '@/components/settings/shepherds-assistant-card'

// Settings → Connections: other apps linked to Central Flock, both ways. Connections are services
// Central Flock signs in to (Canva, Metricool); the Shepherd's Assistant lists AI assistants signed
// in to Central Flock.
export function ConnectionsSettingsSection() {
  return (
    <div className="space-y-4">
      <ConnectionsCard />
      <ShepherdsAssistantCard />
    </div>
  )
}
