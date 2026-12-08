import {Badge} from '@/components/ui/badge'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {useServiceTimes} from '@/hooks/use-service-times'
import {formatDate} from '@/lib/date'
import {specialsQueries} from '@/lib/queries/specials'
import {SPECIAL_STATUS_LABELS} from '@/lib/specials-api'
import {useQuery} from '@tanstack/react-query'
import {Link} from '@tanstack/react-router'
import {Music} from 'lucide-react'

export function PersonSpecialsCard({personId}: {personId: number}) {
  const serviceTimes = useServiceTimes()
  const {data} = useQuery(specialsQueries.byPerson(personId))

  if (!data || data.length === 0) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Music className="h-4 w-4" /> Specials performed
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {data.map((s) => (
          <Link
            key={s.id}
            to="/music/specials/$id"
            params={{id: String(s.id)}}
            className="flex items-center justify-between border rounded-md p-2 hover:bg-accent text-sm"
          >
            <div>
              <div className="font-medium">{s.songTitle}</div>
              <div className="text-xs text-muted-foreground">
                {formatDate(s.date)} · {serviceTimes.label(s.serviceTimeId, s.serviceLabel)}
              </div>
            </div>
            <Badge variant="secondary">{SPECIAL_STATUS_LABELS[s.status]}</Badge>
          </Link>
        ))}
      </CardContent>
    </Card>
  )
}
