---
status: accepted
---

# Passkeys and emailed Sign-in Codes replace the shared password

The **Owner** signs in with a **Passkey** (iCloud Keychain, Bitwarden or any other authenticator,
user verification required) or, without one, with a **Sign-in Code** emailed to `OWNER_EMAIL`
through Resend. The shared password (`AUTH_PASSWORD_HASH`) is removed. Each church runs its own
instance with exactly one Owner, so there are no user accounts: Passkeys all sign in as that Owner,
and the session stays the existing 7-day JWT cookie.

Typing the password, mostly on the iPhone home-screen app, was the slow part of signing in. A
password kept as a fallback would keep that weakest way in open, phishable and sharing the one
login rate-limit bucket behind Railway's proxy. A setup link generated on the server would have
covered bootstrap and recovery without email, but it asks every new pastor to run a command on
Railway. An emailed code covers first sign-in and lost-device recovery with one mechanism and one
setting.

## Considered options

- **Password kept as a fallback** (opt-in by leaving `AUTH_PASSWORD_HASH` set). Rejected: the
  password stays the weakest way in, and new instances still need a bcrypt hash pasted into Railway.
- **Passkeys only, with an operator setup link** for bootstrap and recovery. Rejected: recovery and
  onboarding both need Railway access and a command.
- **Codes texted through Messages.** Rejected: they depend on the Mac, so a Mac outage locks the
  Owner out.

## Consequences

- **The Owner's email account is the master key.** Whoever controls that inbox can sign in; it
  should have two-factor sign-in.
- **Sign-in fails closed.** Outside a sandbox the app refuses to start without `OWNER_EMAIL`,
  `JWT_SECRET` and `RESEND_API_KEY`; only a sandbox (PR environments, local) may run with no login.
  Previously a missing variable silently turned the login off.
- **The email client is an outbound client** (`docs/conventions/outbound-calls.md`). In a sandbox it
  sends only to `OWNER_EMAIL`, so staging, which keeps a login because it holds real data, can still
  be signed in to while church members can never be emailed. With no key it logs the code.
- **Passkeys are bound to the instance's domain.** The production-copy import into staging drops
  them, as it drops Bots; staging gets its own after a Sign-in Code.
- **A stranger can't lock the Owner out.** The limits share one bucket (the client IP is hidden behind
  Railway's proxy), so they are built so nobody else can spend them against the Owner: a new code
  never cancels the one in the inbox, a wrong guess never uses a code up, and only failed Passkey
  sign-ins are counted, so a Passkey always works. The worst a stranger can do is make ten wrong
  guesses and pause codes for 15 minutes.
- **Removing a Passkey signs out everywhere.** A session counter in the JWT, bumped by "Sign out
  everywhere" or by removing a Passkey, revokes every session at once. With one Owner that costs a
  Face ID on each device and saves a sessions table.
