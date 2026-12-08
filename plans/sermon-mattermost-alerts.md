# Central Flock: sermon Outcome alerts to Mattermost

Status: implemented on `feat/sermon-mattermost-alerts` (2026-12-03); production setting still to set after merge.

## Goal

The "sermon ready" message (and its generation-failed twin) becomes a formatted post in
Mattermost `n8n-alerts` instead of a text. A text stays as the fallback, so the message is never
lost.

Today, `server/routes/sermons-webhook.ts` → `generateAndNotify()` builds three lines and calls
`sendNotifyMeTextWithFallback()` (`server/services/notify-me.ts`): the text webhook, retried for
about 10 minutes, then the raw Mattermost hook in the `mattermostFallbackUrl` setting.

## What already exists (built 2026-12-03)

n8n workflow **Send Mattermost Alert** (`MI8TKozh9wiwH1Af`, published, Error Handler set):

- `POST` to its production webhook URL. Copy it from the Webhook node in n8n: it is not kept in
  this repo, since anyone with it can post to the channel.
- It answers only after the post, so a 200 means it is in Mattermost. Any failure comes back as a
  5xx, so the caller can fall back.
- Body, either shape:
  - `{message}`: the same body as "Send Myself a Text". The first line is the title, the rest is
    the body.
  - `{title, text?, level?, link?, fields?, source?, channel?}`
    - `level` is `success | info | warning | error` and sets the color (default `warning`, or
      `success` when the title starts with ✅).
    - `link` becomes the title link.
    - `fields` is `[{title, value, short?}]` (`short` defaults to true).
    - `source` sets the author and username.
    - `channel` defaults to `n8n-alerts`.
- The sermon pipeline already uses it for its own alerts. When n8n is down, the pipeline falls
  back to the hook directly, then to a text.

## Changes

1. **Setting.** Add `alertWebhookUrl` to `DEFAULTS` in `server/routes/settings.ts` (empty
   default), with a field next to `webhookUrl` in `src/pages/settings-page.tsx`. Add it to the
   allow-list near line 100 if that list gates the test button. Keep `mattermostFallbackUrl` as
   the n8n-down fallback.
2. **Client.** Add `sendAlert(alert)` to `server/services/notify-me.ts`:
   - Return `false` in a sandbox (`isSandbox()`), with no fetch. This follows
     `docs/conventions/outbound-calls.md`.
   - POST the alert to `alertWebhookUrl`, retrying with the existing `RETRY_DELAYS_MS`
     (1, 3 and 6 minutes).
   - If that never succeeds, post the same attachment straight to `mattermostFallbackUrl`, then
     fall back to `sendNotifyMeText()` with a plain-text version (title, link and a "Mattermost
     unreachable" note).
   - Never throw. Log each failed step.
   - Then delete `sendNotifyMeTextWithFallback()`. `sermons-webhook.ts` is its only caller.
     `sendNotifyMeText()` stays, because RSVP, birthdays and fair-booth reminders still use it.
3. **Call sites** in `generateAndNotify()`:
   - Success:
     `{title: "✅ ${label} sermon ready — ${quotes} quotes, ${reflections} reflections", text: "**Big Idea:** …" (only when there is one), level: 'success', link: "${PUBLIC_URL}/sermons/social/${id}", fields: [Quotes, Reflections], source: 'Central Flock'}`
   - Failure:
     `{title: "⚠️ ${label} transcript saved, but generation failed", text: "Error: ${reason}\n\nRegenerate it in Central Flock.", level: 'error', link, source: 'Central Flock'}`
4. **Tests.** In `server/lib/sandbox.test.ts`, replace the `sendNotifyMeTextWithFallback` case with
   `sendAlert` (returns `false`, fetch never called). Add a unit test with a stubbed fetch for
   three cases:
   - n8n 200: one call.
   - n8n 500 then hook 200: fallback used.
   - Everything failing: the text is sent.

   Use fake timers so the retries don't wait.

5. **Docs.**
   - `docs/conventions/outbound-calls.md`: update the table row.
   - `docs/conventions/seed-data.md`: add `alertWebhookUrl` to the settings that must never be
     seeded.
   - `sermon-pipeline/RUNBOOK.md` step 4 and "Pieces in other repos", and `CONTEXT.md` "Outcome
     Text": say the success message is a Mattermost post.

## Rollout

1. PR as usual. CI runs Prettier and `pnpm lint`. PR environments are sandboxes, so nothing posts
   from them.
2. After the merge and deploy, set `alertWebhookUrl` in production Settings to the n8n
   workflow's webhook URL. Check that `mattermostFallbackUrl` holds the Mattermost incoming hook.
   Until `alertWebhookUrl` is set, `sendAlert` falls back to the hook and then a text, so the
   order of these steps doesn't matter.
3. Verify with **Send Test Alert** in Settings, or the next real sermon. Regenerating a sermon
   does not send the alert: only the pipeline hand-off and boot recovery do. Expect a green post
   in `n8n-alerts` with Quotes and Reflections fields and the Big Idea, and no text. In n8n, Send
   Mattermost Alert's executions should show `Central Flock` as the source.

## Out of scope

The other `sendNotifyMeText()` users (RSVP diffs, birthday digests, fair-booth reminders) stay as
texts. They could switch to `sendAlert` later, one at a time.
