import {useAppForm} from '@/components/form/app-form'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {InlineSpinner} from '@/components/ui/spinner'
import {signInQueries} from '@/lib/queries/sign-in'
import {queryKeys} from '@/lib/query-keys'
import {
  type PasskeySummary,
  addPasskey,
  browserSupportsWebAuthn,
  isPasskeyCancel,
  removePasskey,
  renamePasskey,
  signOutEverywhere,
} from '@/lib/sign-in-api'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {KeyRound, LogOut, Pencil, Plus, Trash2} from 'lucide-react'
import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

// Settings → Sign-in (ADR 0046): the Owner's Passkeys, and "Sign out everywhere". Removing a Passkey
// cuts it off on every device that syncs it and signs out every other session.

export function SignInSettingsSection() {
  const queryClient = useQueryClient()
  const {data, isLoading} = useQuery(signInQueries.overview())
  const [renaming, setRenaming] = useState<PasskeySummary | null>(null)
  const [removing, setRemoving] = useState<PasskeySummary | null>(null)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const supported = typeof window !== 'undefined' && browserSupportsWebAuthn()
  const signInOn = data?.signInOn ?? false

  const refresh = () => queryClient.invalidateQueries({queryKey: queryKeys.signIn})

  const add = useMutation({
    mutationFn: addPasskey,
    onSuccess: (passkey) => {
      toast.success(`Added “${passkey.name}”`)
      refresh()
    },
    onError: (error) => {
      if (!isPasskeyCancel(error)) toast.error(error.message)
    },
  })

  const rename = useMutation({
    mutationFn: ({id, name}: {id: string; name: string}) => renamePasskey(id, name),
    onSuccess: () => {
      setRenaming(null)
      refresh()
    },
    onError: (error) => toast.error(error.message),
  })

  const remove = useMutation({
    mutationFn: (id: string) => removePasskey(id),
    onSuccess: () => {
      setRemoving(null)
      toast.success('Passkey removed. Every other device has been signed out.')
      refresh()
    },
    onError: (error) => toast.error(error.message),
  })

  const signOutAll = useMutation({
    mutationFn: signOutEverywhere,
    onSuccess: () => queryClient.invalidateQueries({queryKey: queryKeys.authStatus}),
    onError: (error) => toast.error(error.message),
  })

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Passkeys</CardTitle>
          <Button
            size="sm"
            onClick={() => add.mutate()}
            disabled={!signInOn || !supported || add.isPending}
            title={!supported ? "This browser can't hold a passkey" : undefined}
          >
            <Plus className="h-4 w-4 mr-1" />
            {add.isPending ? 'Adding…' : 'Add a passkey'}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Sign in with Face ID, Touch ID or a password manager such as Bitwarden. A passkey in iCloud Keychain or a
            password manager works on every device that syncs it. Without one, sign in with a code emailed to you.
          </p>
          {!isLoading && !signInOn && (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
              Sign-in is off in this copy of Central Flock, so passkeys can&rsquo;t be added here.
            </p>
          )}
          {isLoading && <InlineSpinner className="p-0 text-sm" />}
          {data?.passkeys.length === 0 && (
            <p className="text-sm text-muted-foreground">No passkeys yet. You sign in with an emailed code.</p>
          )}
          {data?.passkeys.map((passkey) => (
            <div
              key={passkey.id}
              className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <KeyRound className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{passkey.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Added {when(passkey.createdAt)} · last used {when(passkey.lastUsedAt)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button variant="outline" size="sm" onClick={() => setRenaming(passkey)}>
                  <Pencil className="h-4 w-4 mr-1" />
                  Rename
                </Button>
                <Button variant="outline" size="sm" onClick={() => setRemoving(passkey)}>
                  <Trash2 className="h-4 w-4 mr-1" />
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sessions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            A sign-in lasts 7 days on each device. Signing out everywhere ends every one of them, this device&rsquo;s
            included; each needs a passkey or a code to get back in.
          </p>
          <Button variant="outline" onClick={() => setConfirmSignOut(true)} disabled={!signInOn}>
            <LogOut className="h-4 w-4 mr-2" />
            Sign out everywhere
          </Button>
        </CardContent>
      </Card>

      <RenameDialog
        passkey={renaming}
        saving={rename.isPending}
        onCancel={() => setRenaming(null)}
        onSave={(name) => renaming && rename.mutate({id: renaming.id, name})}
      />

      <Dialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove “{removing?.name}”?</DialogTitle>
            <DialogDescription>
              It stops working on every device that syncs it, and every other device is signed out. You stay signed in
              here.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => removing && remove.mutate(removing.id)}
              disabled={remove.isPending}
            >
              {remove.isPending ? 'Removing…' : 'Remove'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmSignOut} onOpenChange={setConfirmSignOut}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sign out everywhere?</DialogTitle>
            <DialogDescription>
              Every device is signed out, this one included. Sign back in with a passkey or an emailed code.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmSignOut(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => signOutAll.mutate()} disabled={signOutAll.isPending}>
              Sign out everywhere
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RenameDialog({
  passkey,
  saving,
  onCancel,
  onSave,
}: {
  passkey: PasskeySummary | null
  saving: boolean
  onCancel: () => void
  onSave: (name: string) => void
}) {
  return (
    <Dialog open={!!passkey} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        {passkey && (
          <RenameForm key={passkey.id} passkey={passkey} saving={saving} onCancel={onCancel} onSave={onSave} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function RenameForm({
  passkey,
  saving,
  onCancel,
  onSave,
}: {
  passkey: PasskeySummary
  saving: boolean
  onCancel: () => void
  onSave: (name: string) => void
}) {
  const form = useAppForm({
    defaultValues: {name: passkey.name},
    validators: {onChange: z.object({name: z.string().trim().min(1, 'Give the passkey a name')})},
    onSubmit: ({value}) => onSave(value.name.trim()),
  })
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <DialogHeader>
        <DialogTitle>Rename passkey</DialogTitle>
        <DialogDescription>Name it for where it&rsquo;s kept, such as iCloud Keychain or Bitwarden.</DialogDescription>
      </DialogHeader>
      <form.AppField name="name">{(f) => <f.TextField maxLength={60} autoFocus aria-label="Name" />}</form.AppField>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <form.AppForm>
          <form.SubmitButton disabled={saving}>{saving ? 'Saving…' : 'Save'}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}

/** SQLite's datetime('now') is UTC without a zone ("2026-12-09 21:00:00"); show it in local time. */
function when(value: string | null): string {
  if (!value) return 'never'
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, {dateStyle: 'medium'})
}
