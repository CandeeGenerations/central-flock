import {PageHeader} from '@/components/page-header'
import {Button} from '@/components/ui/button'
import {Link} from '@tanstack/react-router'

/** Any URL no route matches, shown inside the app shell (src/routes/_app/$.tsx). */
export function NotFoundPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="Page not found" />
      <p className="text-sm text-muted-foreground">Nothing lives at this address. It may have moved or been deleted.</p>
      <Button variant="outline" size="sm" asChild>
        <Link to="/">Go home</Link>
      </Button>
    </div>
  )
}
