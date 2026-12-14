import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {authQueries} from '@/lib/queries/auth'
import {queryKeys} from '@/lib/query-keys'
import {
  addPasskey,
  browserSupportsWebAuthn,
  dismissPasskeyOffer,
  isPasskeyCancel,
  passkeyOfferDismissedRecently,
  sendSignInCode,
  signInWithPasskey,
  verifySignInCode,
} from '@/lib/sign-in-api'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {Fingerprint, Mail} from 'lucide-react'
import {useState} from 'react'

// Sign in (ADR 0046): a Passkey first; otherwise a Sign-in Code emailed to the Owner. After a code
// sign-in on a device that can hold a Passkey, offer one so next time is Face ID.

type Step = 'start' | 'code' | 'offer'

export function LoginPage() {
  const queryClient = useQueryClient()
  const {data: status} = useQuery(authQueries.status())
  const [step, setStep] = useState<Step>('start')
  const [code, setCode] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<null | 'passkey' | 'send' | 'verify' | 'add'>(null)
  const passkeysSupported = typeof window !== 'undefined' && browserSupportsWebAuthn()

  const isDark =
    typeof window !== 'undefined' &&
    (localStorage.getItem('theme') === 'dark' ||
      (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches))

  const enterApp = () => queryClient.invalidateQueries({queryKey: queryKeys.authStatus})

  async function run(kind: NonNullable<typeof busy>, action: () => Promise<void>) {
    setError('')
    setBusy(kind)
    try {
      await action()
    } catch (err) {
      if (!isPasskeyCancel(err)) setError(err instanceof Error ? err.message : 'Sign-in failed')
    } finally {
      setBusy(null)
    }
  }

  const passkey = () =>
    run('passkey', async () => {
      await signInWithPasskey()
      await enterApp()
    })

  const sendCode = () =>
    run('send', async () => {
      const result = await sendSignInCode()
      setSentTo(result.sentTo)
      setCode('')
      setStep('code')
    })

  const verify = (value: string) =>
    run('verify', async () => {
      await verifySignInCode(value)
      if (passkeysSupported && !passkeyOfferDismissedRecently()) setStep('offer')
      else await enterApp()
    })

  const addThisDevice = () =>
    run('add', async () => {
      try {
        await addPasskey()
      } finally {
        // Signed in either way: a cancelled or failed add shouldn't keep the Owner out.
        await enterApp()
      }
    })

  const notNow = () => {
    dismissPasskeyOffer()
    void enterApp()
  }

  const onCodeChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 6)
    setCode(digits)
    // iOS fills the code from Mail in one go: sign straight in.
    if (digits.length === 6 && busy === null) verify(digits)
  }

  const maskedOwner = sentTo ?? status?.ownerEmailMasked ?? 'your email'

  return (
    <div className={isDark ? 'dark' : ''}>
      {/* html and body don't scroll (src/index.css), so this page scrolls itself; m-auto keeps tall content reachable */}
      <div className="flex h-[calc(100dvh-var(--env-bar-h))] overflow-y-auto overscroll-contain bg-background p-4">
        <Card className="m-auto w-full max-w-sm">
          <CardHeader className="text-center">
            <img src="/logos/default-monochrome.svg" alt="Central Flock" className="h-8 mx-auto dark:hidden" />
            <img
              src="/logos/default-monochrome-white.svg"
              alt="Central Flock"
              className="h-8 mx-auto hidden dark:block"
            />
          </CardHeader>
          <CardContent className="space-y-4">
            {step === 'start' && (
              <>
                {passkeysSupported && (
                  <Button className="w-full" onClick={passkey} disabled={busy !== null}>
                    <Fingerprint className="h-4 w-4 mr-2" />
                    {busy === 'passkey' ? 'Waiting for passkey…' : 'Sign in with passkey'}
                  </Button>
                )}
                <Button
                  variant={passkeysSupported ? 'ghost' : 'default'}
                  className="w-full"
                  onClick={sendCode}
                  disabled={busy !== null}
                >
                  <Mail className="h-4 w-4 mr-2" />
                  {busy === 'send' ? 'Sending…' : passkeysSupported ? 'Email me a code instead' : 'Email me a code'}
                </Button>
                {status?.ownerEmailMasked && (
                  <p className="text-center text-xs text-muted-foreground">Codes go to {status.ownerEmailMasked}</p>
                )}
              </>
            )}

            {step === 'code' && (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  verify(code)
                }}
              >
                <p className="text-sm text-center text-muted-foreground">
                  We emailed a 6-digit code to {maskedOwner}. It works for 10 minutes.
                </p>
                <Input
                  value={code}
                  onChange={(e) => onCodeChange(e.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  aria-label="Sign-in code"
                  className="text-center text-lg tracking-[0.4em]"
                  autoFocus
                />
                <Button type="submit" className="w-full" disabled={busy !== null || code.length !== 6}>
                  {busy === 'verify' ? 'Signing in…' : 'Sign in'}
                </Button>
                <div className="flex justify-between text-sm">
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={() => {
                      setError('')
                      setStep('start')
                    }}
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={sendCode}
                    disabled={busy !== null}
                  >
                    Send a new code
                  </button>
                </div>
              </form>
            )}

            {step === 'offer' && (
              <div className="space-y-4 text-center">
                <Fingerprint className="h-10 w-10 mx-auto text-primary" />
                <div className="space-y-1">
                  <p className="font-medium">Use a passkey next time?</p>
                  <p className="text-sm text-muted-foreground">
                    Sign in on this device with Face ID, Touch ID or your password manager instead of waiting for an
                    email.
                  </p>
                </div>
                <Button className="w-full" onClick={addThisDevice} disabled={busy !== null}>
                  {busy === 'add' ? 'Adding…' : 'Add a passkey'}
                </Button>
                <Button variant="ghost" className="w-full" onClick={notNow} disabled={busy !== null}>
                  Not now
                </Button>
              </div>
            )}

            {error && <p className="text-sm text-center text-destructive">{error}</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
