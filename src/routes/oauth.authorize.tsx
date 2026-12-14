import {EnvBar} from '@/components/env-bar'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {Label} from '@/components/ui/label'
import {Spinner} from '@/components/ui/spinner'
import {type AuthorizeParams, decideConsent} from '@/lib/api'
import {authQueries} from '@/lib/queries/auth'
import {settingsQueries} from '@/lib/queries/settings'
import {ThemeProvider} from '@/lib/theme-context'
import {LoginPage} from '@/pages/login-page'
import {useMutation, useQuery} from '@tanstack/react-query'
import {createFileRoute} from '@tanstack/react-router'
import {useState} from 'react'
import {z} from 'zod'

// /oauth/authorize: the consent page a Bot sends you to when it signs in to Central Flock
// (plans/central-flock-mcp.md decision 18). Behind the normal login; then one checkbox per Area the
// Bot asked for, ticked by default. Allow sends the browser back to the Bot with a one-time code for
// the ticked Areas; Deny sends it back with access_denied. Outside the app shell: no sidebar here.
const param = z.string().optional().catch(undefined)

export const Route = createFileRoute('/oauth/authorize')({
  ssr: false,
  validateSearch: z.object({
    response_type: param,
    client_id: param,
    redirect_uri: param,
    code_challenge: param,
    code_challenge_method: param,
    scope: param,
    state: param,
  }),
  component: AuthorizeRoute,
})

function AuthorizeRoute() {
  const params = Route.useSearch()
  const {data: status, isLoading} = useQuery(authQueries.status())
  const signedIn = !!status && (!status.authRequired || status.authenticated)

  return (
    <>
      <EnvBar />
      <ThemeProvider>
        {isLoading ? (
          <Centered>
            <Spinner size="lg" />
          </Centered>
        ) : signedIn ? (
          <Consent params={params} />
        ) : (
          <LoginPage />
        )}
      </ThemeProvider>
    </>
  )
}

// html and body don't scroll (src/index.css: the app shell owns the only scroller), and this page is outside
// the shell, so it scrolls itself. `m-auto` rather than items-center: it centres short content but lets
// tall content (a long Area list on a phone) start at the top instead of overflowing out of reach.
function Centered({children}: {children: React.ReactNode}) {
  return (
    <div className="flex h-[calc(100dvh-var(--env-bar-h))] overflow-y-auto overscroll-contain bg-background p-4 text-foreground">
      <div className="m-auto flex w-full justify-center">{children}</div>
    </div>
  )
}

function Consent({params}: {params: AuthorizeParams}) {
  const {data: request, isLoading, error} = useQuery(settingsQueries.consentRequest(params))
  const [unticked, setUnticked] = useState<Set<string>>(new Set())

  const decide = useMutation({
    mutationFn: (approved: string[] | null) => decideConsent(params, approved),
    onSuccess: ({redirectTo}) => window.location.assign(redirectTo),
  })

  if (isLoading) {
    return (
      <Centered>
        <Spinner size="lg" />
      </Centered>
    )
  }

  if (error || !request || !request.ok) {
    return (
      <Centered>
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Can&rsquo;t sign in this assistant</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {error?.message ?? (request && !request.ok ? request.error : 'Something went wrong.')}
          </CardContent>
        </Card>
      </Centered>
    )
  }

  const approved = request.areas.filter((a) => !unticked.has(a.id)).map((a) => a.id)
  const toggle = (id: string, on: boolean) =>
    setUnticked((prev) => {
      const next = new Set(prev)
      if (on) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <Centered>
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            The Shepherd&rsquo;s Assistant
          </p>
          <CardTitle>Allow {request.botName} to use Central Flock?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{request.botName} will be able to:</p>
          <div className="space-y-3">
            {request.areas.map((area) => (
              <div key={area.id} className="flex items-start gap-3">
                <Checkbox
                  id={`area-${area.id}`}
                  checked={!unticked.has(area.id)}
                  onCheckedChange={(checked) => toggle(area.id, checked === true)}
                />
                <Label htmlFor={`area-${area.id}`} className="block leading-snug">
                  <span className="font-medium">{area.label}</span>
                  <span className="block text-sm font-normal text-muted-foreground">{area.description}</span>
                </Label>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            It can never send texts or messages. It stays signed in until you switch it off in Settings, or after 90
            days unused. You&rsquo;ll return to {new URL(request.redirectUri).host}.
          </p>
          {decide.error && <p className="text-sm text-destructive">{decide.error.message}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate(null)}>
              Deny
            </Button>
            <Button disabled={decide.isPending || approved.length === 0} onClick={() => decide.mutate(approved)}>
              {decide.isPending ? 'Allowing…' : 'Allow'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </Centered>
  )
}
