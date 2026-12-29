# Central Flock MCP server

Status: **Design settled 2026-11-24, revisited 2026-12-08 (decisions 15–20), expanded 2026-12-10 (decisions 21–35). Release 1: PR 1 (sign-in, Bots,
`/mcp`, nursery tool) merged; PR 2 (reference resolver and overlap check) merged; PR 3 (devotion tools) built.**

## Goal

Let outside AI assistants work with Central Flock data through one MCP server, starting with:

1. **The Grok devotion bot** (a grok.com project) reads which scripture references have been used,
   so new **Passages** don't overlap, and adds new Passages to the **Passage Pool**, where they show
   up in the scan page's picker when a month's schedule is added. In time this may replace
   generating Passages inside Central Flock with Claude.
2. **Nursery schedule** tools matching today's nursery day API, so a bot like Roo can use MCP
   instead of the REST route.

Terms: **Passage** and **Passage Pool** are defined in [CONTEXT.md](../CONTEXT.md).

## What exists today

- **Passage Pool:** `generated_passages` table (`server/db/schema-devotions.ts`): title, KJV
  reference, talking points, notes, subcode, `recorded`, `used`, `devotionId`. Endpoints under
  `/api/devotions/pool` (list, generate, assign, pull-for-scan, update, delete). The scan page pulls
  available Passages for Tyler's devotions — recorded first, then oldest — or one is picked by hand.
- **Repeat avoidance today:** `server/services/devotion-generation.ts` sends Claude the references
  and titles of Tyler's last 80 devotions plus the last 50 pool Passages.
- **Data size (2026-11-24, read-only count):** 2,336 devotions (445 Tyler, 576 original, 1,113
  revisit, 140 favorite, 50 Gabe, 12 Ed), 1,053 distinct references, 2020-03-29 to 2026-12-31.
  Pool: 94 Passages, 6 still available.
- **Nursery day:** `GET /webhooks/nursery/day?date=` (`server/routes/nursery-webhook.ts`, logic in
  `server/services/nursery-day.ts`), reached by Roo through cgen-api's `GET /api/nursery/day` with
  its own scoped key (`NURSERY_API_KEY`, 20 calls/minute). _(Uncommitted work at the time of writing.)_
- **MCP SDK:** `@modelcontextprotocol/sdk` 1.32.2 is already a dependency (used as a client for
  Canva/Metricool). It includes the server side: `McpServer`, the streamable HTTP transport, and
  OAuth server handlers (metadata, dynamic client registration, authorize, token, revoke).

## How grok.com connects (checked 2026-11-24)

grok.com → Connectors → New Connector → Custom, with a public MCP server URL over streamable HTTP.
OAuth sign-in in a popup is the one documented way to authenticate in the grok.com connector;
static API-key headers are documented for xAI's "Grok Bots" product and the API, not clearly for grok.com. Custom
connectors reportedly need a paid plan. Whether a connector can be scoped to a single Grok project
is not documented. Sources: [xAI connectors](https://docs.x.ai/grok/connectors),
[catalog](https://docs.x.ai/grok/connectors/catalog), [custom MCP tunneling](https://docs.x.ai/grok/connectors/custom-mcp-tunneling).

## Decisions

1. **The MCP server lives in Central Flock**, at `flock.cgen.cc/mcp` once the app is on Railway
   ([ADR 0043](../docs/adr/0043-railway-hosting-with-mac-work-behind-cgen-api.md)). The OAuth sign-in
   page is Central Flock's own login, so there is one password, and the server works when the Mac
   is off. This narrows the cloud plan's decision 8 to: _public, unauthenticated callers go through
   cgen-api; a signed-in agent may connect to Central Flock directly._ Recorded in [ADR 0045](../docs/adr/0045-signed-in-agents-connect-to-central-flock-directly.md). ADR 0014's reasoning (no
   public unauthenticated routes) still holds.
2. **One general server, tools grouped by area.** Each Bot gets its own OAuth
   grant limited to the areas approved on the consent screen (e.g. "Devotions: read and add
   passages", "Nursery: read schedule") — the same idea as cgen-api's one-key-per-bot scoped keys.
   A Settings list shows Bots and can switch any one off. No tool sends texts or
   messages.
3. **Nursery tools from the start**, matching the existing nursery day API (same input: optional
   `YYYY-MM-DD`, default the coming Sunday Eastern; same output: schedule, assignments, unfilled),
   built on `loadNurseryDay`. Roo's REST route through cgen-api stays as it is; Roo can switch to
   MCP whenever its platform supports it.

4. **The devotion bot sees the full history, minus revisits.** Every reference used in any
   **Devotion** except revisits (originals, favorites, and every guest speaker's) plus every
   **Passage** in the pool, used or not — each with its date,
   number, type, speaker, title and used/recorded state. Optional filters: speaker, type, date
   range. About 1,053 distinct references, small enough for one call. A second tool checks a list
   of candidate references against that history, so Grok can confirm before proposing.
   - Note for the overlap check: the old `parseReference`/`referenceKeys` (`server/lib/bible-reference.ts`)
     drop comma lists (`John 10:11, 30` yields only 10:11). The check uses `resolveReference`
     (`server/lib/bible-text.ts`, the Bible Text resolver Scripture Check already uses) through
     `server/lib/scripture-overlap.ts`; PR 2 taught it the hand-typed forms (`*`, `&`/`and`, `/`, a
     trailing full stop, "Jude 3"). `scripts/reference-audit.ts` lists any stored reference it can't read.
5. **An overlap is any shared verse.** References are expanded to individual verses (ranges and
   comma lists, e.g. `Luke 2:25-26, 30-34`) after normalising book names; two references overlap if
   they share one verse. A reference with no verse (`Psalm 23`) covers the whole chapter.
   _Same chapter, no shared verse_ is reported as a warning, not an overlap. Every result names
   what it overlaps — devotion number and date, or pool Passage — so Grok can explain or move on.
6. **Revisits are left out of everything here** — history, overlap checks and counts. A revisit
   repeats an earlier devotion by design (all 1,113 link back through `referenced_devotions`), so
   counting it would make one use look like many: 443 references appear more than once with
   revisits, 167 without.
7. **A reused verse is allowed; repeated talking points are what get flagged.** One verse can carry
   several different devotions, so the add tool never refuses a Passage for its verse. When the
   verse overlaps an earlier use, the new talking points are compared with that use's points:
   - **Different points:** no warning at all.
   - **Similar points:** the Passage is still added, with a warning naming the earlier devotion or
     Passage and its points, so Grok can rewrite them and you can see it when picking.
   - Applies however many times the verse has been used before.
8. **The add tool refuses only what is broken:** a reference that doesn't parse or names a verse
   that doesn't exist in the AKJV Bible text, a missing title, or not 3–4 talking points. The rest
   of a batch is still added. References are normalised to the canonical form (full book name,
   `Chapter:Verse`, hyphen for ranges, "Psalm" for one psalm) before saving.

9. **Claude judges "similar talking points", with a word-overlap fallback.** Runs only when a
   verse overlaps an earlier use. A small, cheap Claude call compares the new points with each
   earlier use's points by meaning and returns `similar` or `different` with a one-line reason.
   It goes through `createMessage` (model configured in `server/lib/ai-models.ts`) and gets a case
   in `server/test/ai-smoke.ai.test.ts`, per CLAUDE.md. In sandbox mode, or if Claude is
   unreachable, a word-overlap check runs instead (key words after dropping common words); the
   warning records which method decided.
10. **Up to 10 Passages per add call** (a default; easy to change).
11. **Every Passage records where it came from; no review step.** A `source` on each Passage —
    `grok`, `claude` (the in-app generator) or `manual` — plus its stored warnings, shown on the
    pool page and in the scan page picker. Passages from Grok are pickable as soon as they're added.
    - **Why no review step:** the back-and-forth happens in the Grok conversation, using the
      history and check tools, before anything is sent. The add call is the final, agreed version.
    - Scan-page auto-fill still skips a Passage that carries a warning, so a repeated set of
      talking points is only ever used by choosing it.
    - Schema: two new columns on `generated_passages` (`source`, `warnings`); existing rows get
      `source = 'claude'`. This is an ordinary additive migration — it must land outside the Start
      rewrite branch, which allows no schema changes (cloud plan decision 22).

12. **Built after the TanStack Start rewrite merges**, Start-first: tools and OAuth routes as Start
    server routes, no Express version. Slots in after Phase 4 of
    [tanstack-migration.md](./tanstack-migration.md), alongside Phase 5, now that the `main` freeze has ended;
    the `source`/`warnings` migration lands then too.
13. **In test copies and staging** (decided without asking — follows the cloud plan's sandbox rules):
    the MCP server runs, so it can be tested, and its writes go to that environment's own database.
    The Claude similarity check is blocked by sandbox mode, so the word-overlap fallback runs.
    OAuth grants and tokens are environment-local: the sandbox-only import that copies production
    into staging **clears every MCP grant and token**, so a production token never works against
    staging, and Grok is only ever connected to production.
    - **Confirmed 2026-12-08:** Grok connects to production only, never to a PR environment, so
      there is one connection to keep track of. Before a release, the OAuth flow and every tool are
      tested on the PR environment with our own MCP client (a script using the SDK's client), not
      with Grok.

14. **The in-app Claude generator stays, alongside Grok.** Both add to the same **Passage Pool**,
    tagged by `source`. The generator's repeat avoidance switches from "Tyler's last 80 devotions +
    last 50 pool Passages" to the same full-history, shared-verse and talking-point rules as the
    MCP tools (revisits excluded), so both sources follow one rule. Revisit retiring it after a few
    months of using Grok.
    - **Built:** the generator reads the full history (as a cached prompt block) and every
      generated Passage goes through `checkPassageRepeats` in `server/services/passage-bots.ts`,
      the add tool's check. A one-off Passage on a devotion shows its warning in a toast; scan
      auto-fill keeps a warned Passage in the pool and tries one more round for its place.

15. **Two releases, read-only first** (decided 2026-12-08). Grok connects only to production, so
    its first use is on real data, and the first release can't change anything:
    - **Release 1:** OAuth sign-in and consent screen, the Settings list of Bots,
      the nursery tool, and the two devotion read tools (history, check references).
    - **Release 2:** the add-Passages tool, the `source`/`warnings` migration, the similarity check,
      and the source and warning badges on the pool and scan pages. Its "add Passages" area needs a
      new consent, so Grok reconnects once.

16. **A Bot stays signed in until it's switched off** (decided 2026-12-08). Access tokens last 1
    hour. Refresh tokens rotate on every use and last until the Bot is switched off in Settings or
    goes 90 days unused, so the devotion bot doesn't break on a schedule. Settings shows each Bot's
    last use, so a forgotten one stands out.

17. **Names** (decided 2026-12-08). An outside AI signed in through MCP is a **Bot** (see
    [CONTEXT.md](../CONTEXT.md)); the UI calls the feature **the Shepherd's Assistant**. Not
    "Connection", which is Central Flock signing in to Canva or Metricool.

18. **The consent screen has a checkbox per Area** (decided 2026-12-08). It lists the Areas the Bot
    asked for, ticked by default ("Devotions — read history and check references", "Nursery — read
    the schedule"); you untick any it shouldn't have. Every tool checks the Bot's Areas on each call.
    Release 2's "Devotions — add Passages" is a separate Area, so read access never implies write.

19. **The check tool returns the earlier talking points** (decided 2026-12-08). The history tool
    stays small (references, dates, titles, no points). For each overlap, the check tool returns
    the earlier use's title and talking points: the devotion's number and date, or the pool Passage.
    Grok sees what was said on a verse before proposing new points, so in release 1 it can avoid
    repeats on its own; release 2's similar-points warning is the backstop.

20. **Release 1 is three PRs into `staging`** (decided 2026-12-08), each tested on its preview with
    our own MCP client script:
    1. OAuth sign-in, the consent screen, the Bots table, the Shepherd's Assistant settings page,
       `/mcp`, and the nursery tool (small, and proves the whole path);
    2. the fuller reference parser (comma lists, whole chapters, book names, verses checked against
       the AKJV text);
    3. the devotion history and check tools.

## Expansion: more jobs for Bots (grilled 2026-12-10)

Jobs Tyler wants a Bot to do: switch people on the music schedule, draft prayer chains and see which
are waiting, create or update calendar Events, and read calendar events to copy onto his personal
calendar.

21. **Prayer chains: Drafts only, never a send** (decided 2026-12-10). A Bot creates a **Prayer
    Request** as a **Draft** (Prayer Warriors group and Prayer Chain template preset, optional
    suggested send time stored on the Draft) and can list waiting Drafts. It never creates a
    scheduled message, which would go out on its own. Every Draft tool returns a link that opens it
    in Central Flock (`/messages/compose?draftId=<id>`), where Tyler reviews and presses Send. The
    "no tool sends texts or messages" rule stands.

22. **Switches happen on the Special Music Schedule** (decided 2026-12-10). The Bot names a
    schedule (e.g. "1st Quarter - 2027") and its cells, never loose specials; each cell is still its
    `special_music` row (ADR 0006), so weekly alerts and every other reader stay right. Two writes:
    - **Switch:** two cells trade everything (kind, people, guest names, song); dates and
      AM/PM stay put. Works across AM and PM.
    - **Replace:** one cell gets new content.
      A resulting **Double Booking** is returned as a warning, never a refusal.

23. **A Bot edits a Final Special Music Schedule in place** (decided 2026-12-10). It stays Final; no
    reopen. The tool's reply lists whose dates changed and links the schedule
    (`/special-music/<id>`) so Tyler re-sends their **Recipient Copies** himself.

24. **Bots create and update Events on Calendar Print only** (decided 2026-12-10). Each Bot edit is
    one **Change** in History, worded with the Bot's name, so it can be undone; new Events get their
    **Repeat Rule** guessed as usual. The synced Apple calendars stay read-only for Bots.

25. **A Bot keeps a personal calendar in step with Calendar Print by stamp** (decided 2026-12-10).
    Central Flock never writes to Apple or any outside calendar; the Bot does, through its own
    calendar connector, to the church calendar or whichever one Tyler names.
    - The read tool returns Calendar Print **Events** for a date range: id, date, title, any time
      parsed out of the title (all-day otherwise), and a link. **Unconfirmed Events** are left out
      unless asked for.
    - Each copy carries a stamp in its notes: `Central Flock event <id> · <link>`, where the link opens
      the Event's month (`/calendar/print?month=YYYY-MM`). On "update my
      calendar" the Bot compares by stamp: add Events with no copy, update copies whose Event's date
      or title changed, delete copies whose Event is gone. It only ever deletes stamped events.
    - A lookup tool takes stamped ids and answers each with the Event's current date and title, or
      "removed", so an Event moved out of the range isn't mistaken for deleted.
    - Rejected: matching by date and title against the hourly Apple sync — it can't follow a move
      and lags by up to an hour. Event ids survive edits, undo and restore; only **Year Copy**
      replaces them, which the stamp compare handles as remove-and-add.

26. **Prayer chain Drafts are scoped to the Prayer Request group and template** (decided
    2026-12-10). Both come from the Prayer Request settings (`prayerRequest.groupId`,
    `prayerRequest.templateId`). Two Areas:
    - **Prayer chains — read:** waiting Drafts addressed to that group (text, suggested send time,
      link), including ones Tyler started.
    - **Prayer chains — write drafts:** create a Draft with that group and template, or edit a
      waiting one. Never delete a Draft, never touch a Draft for any other group or person.
    - A prayer chain Draft is one addressed to that group alone: a Draft that also goes to another
      group or to picked people is neither listed nor editable. The suggested send time is the
      Draft's `scheduledAt`, Eastern `YYYY-MM-DDTHH:mm` as compose's picker saves it.

27. **The Bot fills the template's blanks** (decided 2026-12-10). The create tool reads the Prayer
    Request template's custom variables at call time, asks for exactly those, and saves the Draft's
    template state the way compose does, so the link opens like a Prayer Request started by hand.
    The template's fixed wording is never rewritten. Only when the template has no blanks does the
    tool take the message text itself. Blanks the Bot can't fill stay empty for Tyler (the reply lists
    them as `unfilled`); `get_prayer_chain_template` tells the Bot which blanks to ask for.

28. **On Calendar Print a Bot touches Events only** (decided 2026-12-10): create, update (move,
    retitle, bold, confirm by dropping `* `) and delete, each one undoable **Change**; a move
    re-guesses the **Repeat Rule** as the form does. Page details, **Day Overrides** and **Year
    Copy** are out of reach.

29. **Each Bot has an activity list** (decided 2026-12-10) on the Shepherd's Assistant settings
    page: every change it made (time, plain-words description, link); reads are not listed. Drafts
    a Bot created or edited carry a "from <Bot>" badge in the Drafts list.
30. **Everything a Bot can change gets a History like Calendar Print's** (decided 2026-12-10):
    plain-words **Changes**, undo, redo and Restore to here. The History slide-over becomes one
    shared component that loads more as you scroll (or pages) instead of rendering every Change, and
    Calendar Print moves onto it.

31. **Special Music has one History for all Specials** (decided 2026-12-10), like Calendar Print's
    one timeline, opened from both the schedule page and the Specials pages. Every Special write is
    recorded, from the app or a Bot, so undo never rolls back an edit History didn't see. Unlike
    Calendar Print, a Change stores before-and-after rows of only the Specials it touched (the
    table goes back years); Restore to here reverses later Changes newest first. The nightly
    will-perform → needs-review roll-over is never recorded, and status is re-derived from the date
    (`deriveStatusFromDate`) after an undo or restore. Not per schedule: schedules can overlap the
    same Specials.

32. **No History for message Drafts** (decided 2026-12-10), an exception to decision 30: Tyler
    reviews every Bot Draft before pressing Send, and the activity list and "from <Bot>" badge show
    what a Bot did.

33. **No History for the Passage Pool** (decided 2026-12-10). Grok only adds Passages; each carries
    its `source` and warnings, appears in Grok's activity list, and a bad one is simply deleted.

34. **New Areas** (decided 2026-12-10), each read separate from change:
    `calendar:read` (Events for a range, stamp lookup), `calendar:write` (create, update, delete
    Events), `prayer:read` (waiting prayer chain Drafts), `prayer:write` (create and edit them),
    `special-music:read` (a schedule's Specials), `special-music:write` (switch, replace), and
    release 2's Passage-adding Area.
35. **Six PRs into `staging`, one release** (decided 2026-12-10), each checked with `pnpm mcp:check`
    on its PR environment, then released together so Grok reconnects once:
    1. Foundation: Bot activity list, the calling Bot passed to tools, the shared paged History
       slide-over with Calendar Print moved onto it.
    2. Calendar: `calendar:read` and `calendar:write` tools.
    3. Prayer chains: `prayer:read` and `prayer:write` tools and the "from <Bot>" Draft badge.
    4. Special Music History (decision 31), no Bot tools yet.
    5. Special Music tools: read, switch, replace.
    6. Release 2: Grok adds Passages (decisions 7–11, 15).

36. **Bots review draft devotion schedules and set Passage subcodes** (decided 2026-12-29). The
    Devotions Area reads the drafts saved on the Scan page (`list_devotion_schedule_drafts`,
    `get_devotion_schedule_draft`, with the Scan page's date and numbering issues); reading only, Tyler
    imports. The add-Passages Area takes a `subcode` on `add_passages` and gets
    `set_passage_subcodes` (no History, decision 33).
37. **Bots edit devotions, with a full Devotion History** (decided 2026-12-29): undo, redo and
    Restore to here for every devotion write, from the app or a Bot, like Special Music's (decision
    31). Bots change only subcode, Scripture, title, talking points and notes, in a new
    `devotions:edit` Area (`update_devotions`); `get_devotions` reads them under `devotions:read`.
    A second PR.

## Open

Nothing open for the expansion.
